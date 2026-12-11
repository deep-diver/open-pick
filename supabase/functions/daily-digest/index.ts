// daily-digest: once a day (pg_cron at 23:00 UTC = 08:00 KST) email opted-in users the posts added in the last 24h.
// Auth: no JWT; the caller must send x-cron-secret, which is checked against the vault value via digest_cron_ok().
// Body {"dry": true} computes everything and returns counts only, without sending.
// Until the RESEND_API_KEY secret exists, a real run logs "no key" and sends nothing.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { buildEmail, freshPosts, parsePosts, HF_REPO, SITE, type Lang } from "./render.ts";

const FROM = "open-pick <updates@openpick.dev>"; // sender; openpick.dev must be verified in Resend
const REPLY_TO = ""; // optional reply-to address
const FN_URL = `${Deno.env.get("SUPABASE_URL")}/functions/v1/email-unsubscribe`;
const RESEND_DELAY_MS = 600; // stay under Resend's per-second rate limit
const MIN_GAP_MS = 20 * 3600 * 1000; // never send the same user two digests within 20h

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const secret = req.headers.get("x-cron-secret") || "";
  const ok = await admin.rpc("digest_cron_ok", { secret });
  if (ok.error || ok.data !== true) return json({ error: "unauthorized" }, 401);

  let dry = false;
  try { const b = await req.json(); dry = !!(b && b.dry); } catch { /* empty body */ }
  const now = Date.now();

  const [postsRes, manRes] = await Promise.all([
    fetch(HF_REPO + "posts.jsonl", { headers: { "Cache-Control": "no-cache" } }),
    fetch(`${SITE}/p/manifest.json`, { headers: { "Cache-Control": "no-cache" } }),
  ]);
  if (!postsRes.ok) { console.error("posts fetch failed", postsRes.status); return json({ error: "posts" }, 502); }
  const posts = parsePosts(await postsRes.text());
  let manifest: Record<string, unknown> = {};
  try { if (manRes.ok) manifest = ((await manRes.json()) || {}).posts || {}; } catch { /* no share pages: plain links */ }
  const fresh = freshPosts(posts, now);
  if (!fresh.length) { console.log("no new posts in the last 24h; nothing sent"); return json({ fresh: 0, sent: 0 }); }

  const prefs = await admin.from("email_prefs").select("user_id, lang, unsubscribe_token, last_sent_at").eq("opted_in", true);
  if (prefs.error) { console.error("email_prefs", prefs.error.message); return json({ error: "prefs" }, 500); }
  const due = (prefs.data || []).filter((r) => !r.last_sent_at || now - Date.parse(r.last_sent_at) >= MIN_GAP_MS);

  // the site's language choice (synced pref) wins over the language saved with the consent
  const ids = due.map((r) => r.user_id);
  const langOf: Record<string, Lang> = {};
  if (ids.length) {
    const st = await admin.from("user_state").select("user_id, state").in("user_id", ids);
    for (const r of st.data || []) { const l = r.state?.prefs?.lang; if (l === "ko" || l === "en") langOf[r.user_id] = l; }
  }
  const plan = due.map((r) => ({ ...r, lang: (langOf[r.user_id] || (r.lang === "en" ? "en" : "ko")) as Lang }));

  if (dry) {
    const sample = buildEmail(fresh, "ko", manifest, "0".repeat(48));
    return json({ dry: true, fresh: fresh.length, opted_in: (prefs.data || []).length, due: plan.length,
      by_lang: plan.reduce((a: Record<string, number>, r) => ((a[r.lang] = (a[r.lang] || 0) + 1), a), {}),
      sample_subject_ko: sample.subject, has_key: !!Deno.env.get("RESEND_API_KEY") });
  }
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) { console.log("no key"); return json({ skipped: "no key", fresh: fresh.length, due: plan.length }); }

  let sent = 0, failed = 0;
  const kstDate = new Date(now + 9 * 3600 * 1000).toISOString().slice(0, 10);
  for (const r of plan) {
    const u = await admin.auth.admin.getUserById(r.user_id);
    const to = u.data?.user?.email;
    if (!to) { failed++; continue; }
    const mail = buildEmail(fresh, r.lang, manifest, r.unsubscribe_token);
    const oneClick = `${FN_URL}?t=${encodeURIComponent(r.unsubscribe_token)}`;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `digest-${r.user_id}-${kstDate}` },
      body: JSON.stringify({
        from: FROM, to: [to], subject: mail.subject, html: mail.html, text: mail.text,
        ...(REPLY_TO ? { reply_to: REPLY_TO } : {}),
        headers: { "List-Unsubscribe": `<${oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      }),
    });
    if (res.ok) {
      sent++;
      await admin.from("email_prefs").update({ last_sent_at: new Date().toISOString() }).eq("user_id", r.user_id);
    } else { failed++; console.error("resend", res.status, (await res.text()).slice(0, 300)); }
    await sleep(RESEND_DELAY_MS);
  }
  console.log(`digest: ${fresh.length} posts, sent ${sent}, failed ${failed}`);
  return json({ fresh: fresh.length, sent, failed });
});
