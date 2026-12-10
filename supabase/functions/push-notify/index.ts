// push-notify: after each collection run, send "new posts" Web Push to every subscription.
// Auth: no JWT; the caller sends x-cron-secret (checked against the vault value via digest_cron_ok()).
// Posts first collected after push_state.watermark are "new"; nothing is sent when there are none.
//   {"dry": true}                         counts only
//   {"action": "init"}                    creates the VAPID key pair in Vault if missing (private key never returned)
//   {"action": "test", "endpoint": "..."} sends one test push to one subscription, watermark untouched
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import webpush from "npm:web-push@3.6.7";

const HF_REPO = "https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/";
const SUBJECT = "https://openpick.dev";
const TTL = 6 * 3600;
const BATCH = 25;
const MAX_FAILS = 5;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

interface Post { id: string; first_seen_at?: string; score?: number; weak_signal?: boolean; title_ko?: string; title_en?: string; gist_ko?: string; gist_en?: string }
const titleOf = (p: Post, lang: string) => String((lang === "en" ? p.title_en || p.gist_en : "") || p.title_ko || p.gist_ko || p.title_en || "").slice(0, 120);

function message(fresh: Post[], lang: "ko" | "en") {
  const top = fresh.slice().sort((a, b) => (Number(!!a.weak_signal) - Number(!!b.weak_signal)) || (Number(b.score || 0) - Number(a.score || 0)))[0];
  const n = fresh.length;
  const title = lang === "en" ? `open-pick · ${n} new post${n === 1 ? "" : "s"}` : `open-pick · 새 사례 ${n}개`;
  return {
    title, body: titleOf(top, lang), lang, tag: "new-posts",
    url: n === 1 ? `/?source=push#p=${top.id}` : "/?source=push",
  };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const ok = await admin.rpc("digest_cron_ok", { secret: req.headers.get("x-cron-secret") || "" });
  if (ok.error || ok.data !== true) return json({ error: "unauthorized" }, 401);

  let body: Record<string, any> = {};
  try { body = (await req.json()) || {}; } catch { /* empty */ }

  if (body.action === "init") {
    const have = await admin.rpc("push_vapid_get");
    if (have.data && (have.data as any).priv) return json({ created: false, key: (have.data as any).pub });
    const k = webpush.generateVAPIDKeys();
    const r = await admin.rpc("push_vapid_init", { pub: k.publicKey, priv: k.privateKey });
    if (r.error) return json({ error: "init" }, 500);
    return json({ created: r.data === true, key: k.publicKey });
  }

  const vp = await admin.rpc("push_vapid_get");
  const vapid = vp.data as { pub?: string; priv?: string } | null;
  if (!vapid || !vapid.pub || !vapid.priv) return json({ error: "no vapid key; call action init" }, 503);
  webpush.setVapidDetails(SUBJECT, vapid.pub, vapid.priv);

  const send = async (sub: { endpoint: string; p256dh: string; auth: string }, payload: unknown) =>
    webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), { TTL, urgency: "normal", topic: "new-posts" });

  if (body.action === "test") {
    const e = String(body.endpoint || "");
    const s = await admin.from("push_subscriptions").select("endpoint, p256dh, auth, lang").eq("endpoint", e).maybeSingle();
    if (!s.data) return json({ error: "no such subscription" }, 404);
    const fake = [{ id: String(body.id || "0"), score: 1, title_ko: String(body.title_ko || "테스트 알림이야"), title_en: String(body.title_en || "This is a test notification") }];
    try { await send(s.data, message(fake as Post[], s.data.lang === "en" ? "en" : "ko")); return json({ sent: 1 }); }
    catch (err) { return json({ sent: 0, status: (err as any).statusCode || 0, detail: String((err as any).body || err).slice(0, 200) }, 200); }
  }

  const st = await admin.from("push_state").select("watermark").eq("id", 1).maybeSingle();
  if (!st.data) return json({ error: "no state" }, 500);
  const old = st.data.watermark as string;
  const oldMs = Date.parse(old), now = Date.now();

  const res = await fetch(HF_REPO + "posts.jsonl", { headers: { "Cache-Control": "no-cache" } });
  if (!res.ok) { console.error("posts fetch", res.status); return json({ error: "posts" }, 502); }
  const posts: Post[] = [];
  for (const line of (await res.text()).split("\n")) { const t = line.trim(); if (!t) continue; try { const p = JSON.parse(t); if (p && p.id) posts.push(p); } catch { /* skip */ } }
  const fresh = posts.filter((p) => { const t = Date.parse(p.first_seen_at || ""); return t > oldMs && t <= now; });
  await admin.from("push_state").update({ last_run_at: new Date().toISOString() }).eq("id", 1);
  if (!fresh.length) return json({ fresh: 0, sent: 0 });

  const subs = await admin.from("push_subscriptions").select("id, endpoint, p256dh, auth, lang, fail_count");
  if (subs.error) return json({ error: "subs" }, 500);
  const list = subs.data || [];
  const newMark = new Date(Math.max(...fresh.map((p) => Date.parse(p.first_seen_at!)))).toISOString();
  if (body.dry) return json({ dry: true, fresh: fresh.length, subscribers: list.length, sample: message(fresh, "ko") });

  // claim the run: a second overlapping call finds the watermark moved and stops
  const claim = await admin.from("push_state").update({ watermark: newMark, updated_at: new Date().toISOString() }).eq("id", 1).eq("watermark", old).select("id");
  if (!claim.data || !claim.data.length) return json({ skipped: "already announced" });

  const msgs = { ko: message(fresh, "ko"), en: message(fresh, "en") };
  let sent = 0, gone = 0, transient = 0;
  for (let i = 0; i < list.length; i += BATCH) {
    await Promise.all(list.slice(i, i + BATCH).map(async (s) => {
      try {
        await send(s, msgs[s.lang === "en" ? "en" : "ko"]);
        sent++;
        await admin.from("push_subscriptions").update({ last_success_at: new Date().toISOString(), fail_count: 0 }).eq("id", s.id);
      } catch (err) {
        const code = (err as any).statusCode || 0;
        if (code === 404 || code === 410) { gone++; await admin.from("push_subscriptions").delete().eq("id", s.id); }
        else {
          transient++;
          if ((s.fail_count || 0) + 1 >= MAX_FAILS) { gone++; await admin.from("push_subscriptions").delete().eq("id", s.id); }
          else await admin.from("push_subscriptions").update({ fail_count: (s.fail_count || 0) + 1 }).eq("id", s.id);
          console.error("push failed", code);
        }
      }
    }));
  }
  // every attempt failed for a temporary reason: keep these posts "new" so the next run tries again
  if (sent === 0 && transient > 0 && gone < list.length) await admin.from("push_state").update({ watermark: old }).eq("id", 1);
  else await admin.from("push_state").update({ last_sent: sent }).eq("id", 1);
  console.log(`push: ${fresh.length} new posts, sent ${sent}, expired ${gone}, transient ${transient}`);
  return json({ fresh: fresh.length, sent, expired: gone, transient });
});
