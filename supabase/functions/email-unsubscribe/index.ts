// email-unsubscribe: one-click opt-out with the per-user token from the email (no login).
// POST ?t=<token>                         -> mail clients' List-Unsubscribe-Post one-click (RFC 8058)
// POST {"t": "<token>", "action": "unsubscribe" | "resubscribe"} -> the openpick.dev/unsubscribe/ page
// GET  ?t=<token>                         -> redirects to the page, which shows the result
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const SITE = "https://openpick.dev";
const cors = { "Access-Control-Allow-Origin": SITE, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type", "Vary": "Origin" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const TOKEN = /^[0-9a-f]{48}$/;

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method === "GET") {
    const t = url.searchParams.get("t") || "";
    return new Response(null, { status: 302, headers: { Location: `${SITE}/unsubscribe/?t=${encodeURIComponent(t)}` } });
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let t = url.searchParams.get("t") || "", action = "unsubscribe";
  const ct = req.headers.get("content-type") || "";
  if (ct.includes("application/json")) {
    try { const b = await req.json(); if (b && typeof b.t === "string") t = b.t; if (b && b.action === "resubscribe") action = "resubscribe"; } catch { /* ignore */ }
  }
  if (!TOKEN.test(t)) return json({ error: "token" }, 400);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const r = await admin.from("email_prefs").update({ opted_in: action === "resubscribe" }).eq("unsubscribe_token", t).select("lang, opted_in");
  if (r.error) { console.error("unsubscribe", r.error.message); return json({ error: "server" }, 500); }
  if (!r.data || !r.data.length) return json({ error: "not_found" }, 404);
  return json({ ok: true, opted_in: r.data[0].opted_in, lang: r.data[0].lang });
});
