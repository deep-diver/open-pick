// push-subscribe: register / update / remove a Web Push subscription (the browser never writes the table directly).
// Public endpoint (verify_jwt off): a push endpoint URL is an unguessable per-browser capability, so knowing it is
// the proof of ownership. If an Authorization bearer from a signed-in session is sent, the row is tied to that user.
//   GET                                       -> { key }   VAPID public key
//   POST { action: "subscribe", subscription, lang, oldEndpoint? }
//   POST { action: "update", endpoint, lang }
//   POST { action: "unsubscribe", endpoint }
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const HOSTS = [".googleapis.com", ".mozilla.com", ".mozaws.net", ".apple.com", ".windows.com", ".push.services.mozilla.com"];
const MAX_ROWS = 50000;

function okEndpoint(e: unknown): e is string {
  if (typeof e !== "string" || e.length > 1000) return false;
  let u: URL; try { u = new URL(e); } catch { return false; }
  return u.protocol === "https:" && !u.username && !u.password && HOSTS.some((h) => u.hostname.endsWith(h));
}
const b64u = (s: unknown) => typeof s === "string" && /^[A-Za-z0-9_-]{16,200}={0,2}$/.test(s);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  if (req.method === "GET") {
    const v = await admin.rpc("push_vapid_get");
    const pub = v.data && (v.data as { pub?: string }).pub;
    if (!pub) return json({ error: "not_ready" }, 503);
    return json({ key: pub });
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);

  let b: Record<string, any>;
  try { b = await req.json(); } catch { return json({ error: "json" }, 400); }
  const action = String(b.action || "");
  const lang = b.lang === "en" ? "en" : "ko";

  if (action === "unsubscribe") {
    if (!okEndpoint(b.endpoint)) return json({ error: "endpoint" }, 400);
    await admin.from("push_subscriptions").delete().eq("endpoint", b.endpoint);
    return json({ ok: true });
  }
  if (action === "update") {
    if (!okEndpoint(b.endpoint)) return json({ error: "endpoint" }, 400);
    const r = await admin.from("push_subscriptions").update({ lang, updated_at: new Date().toISOString() }).eq("endpoint", b.endpoint).select("id");
    return json({ ok: true, found: !!(r.data && r.data.length) });
  }
  if (action === "subscribe") {
    const s = b.subscription || {};
    const p256dh = s.keys && s.keys.p256dh, auth = s.keys && s.keys.auth;
    if (!okEndpoint(s.endpoint) || !b64u(p256dh) || !b64u(auth)) return json({ error: "subscription" }, 400);

    let userId: string | null = null;
    const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") || "");
    if (m && m[1].split(".").length === 3) {
      const u = await admin.auth.getUser(m[1]); // an anon/publishable key is not a user JWT: this just fails and the row stays anonymous
      if (u.data && u.data.user) userId = u.data.user.id;
    }
    let keepLang = lang, keepUser = userId;
    if (okEndpoint(b.oldEndpoint) && b.oldEndpoint !== s.endpoint) { // the browser rotated its subscription
      const old = await admin.from("push_subscriptions").select("lang, user_id").eq("endpoint", b.oldEndpoint).maybeSingle();
      if (old.data) { keepLang = b.lang ? lang : old.data.lang; keepUser = userId || old.data.user_id; }
      await admin.from("push_subscriptions").delete().eq("endpoint", b.oldEndpoint);
    }
    const count = await admin.from("push_subscriptions").select("id", { count: "exact", head: true });
    if ((count.count || 0) >= MAX_ROWS) return json({ error: "full" }, 503);
    const ua = String(req.headers.get("user-agent") || "").slice(0, 200);
    const now = new Date().toISOString();
    const row: Record<string, unknown> = { endpoint: s.endpoint, p256dh, auth, lang: keepLang, user_agent: ua, updated_at: now, fail_count: 0 };
    if (keepUser) row.user_id = keepUser;
    const r = await admin.from("push_subscriptions").upsert(row, { onConflict: "endpoint" });
    if (r.error) { console.error("upsert", r.error.message); return json({ error: "db" }, 500); }
    return json({ ok: true, signedIn: !!keepUser });
  }
  return json({ error: "action" }, 400);
});
