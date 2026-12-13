// node x/tests/sync-ui.test.js
const assert = require("assert");
const S = require("../sync-ui.js");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };
const fl = (admin, master, flags) => ({ isAdmin: () => admin, master: () => master, list: () => flags || [], on: () => false, flagOn: () => true });
const user = { id: "u1", email: "a@b.c", user_metadata: { user_name: "algo_diver", avatar_url: "https://avatars.example/x.png" } };

t("KO and EN copy: same keys and types", () => {
  assert.deepStrictEqual(Object.keys(S.STR.ko).sort(), Object.keys(S.STR.en).sort());
  for (const k of Object.keys(S.STR.ko)) assert.strictEqual(typeof S.STR.ko[k], typeof S.STR.en[k], k);
  assert.strictEqual(S.STR.ko.syncLabel, "동기화"); assert.strictEqual(S.STR.en.syncLabel, "Sync");
});
t("status text: signed out, syncing, offline, error, synced (KST time)", () => {
  assert.strictEqual(S.statusText({ lang: "ko", user: null }), S.STR.ko.syLocal);
  assert.strictEqual(S.statusText({ lang: "en", user, status: "syncing" }), "Syncing…");
  assert.strictEqual(S.statusText({ lang: "en", user, status: "offline" }), S.STR.en.syOffline);
  assert.strictEqual(S.statusText({ lang: "en", user, status: "error" }), S.STR.en.syError);
  assert.strictEqual(S.statusText({ lang: "en", user, status: "synced", lastSync: Date.parse("2026-12-13T03:05:00Z") }), "Synced · 12:05 PM KST");
  assert.strictEqual(S.statusText({ lang: "ko", user, status: "synced" }), "동기화됨");
});
t("button: cloud icon + label signed out; avatar + status dot signed in; the P pip only for a signed-in admin with preview on", () => {
  let b = S.button({ lang: "ko", user: null, status: "local" }, fl(true, true));
  assert.strictEqual(b.className, "sync-btn"); assert.ok(b.html.startsWith('<svg class="ic"') && b.html.includes('<span class="sb-t">동기화</span>') && !b.html.includes("sdot") && !b.html.includes("pv-pip"));
  assert.strictEqual(b.label, "동기화: " + S.STR.ko.syLocal);
  b = S.button({ lang: "en", user, status: "synced" }, fl(false, true));
  assert.strictEqual(b.className, "sync-btn in"); assert.ok(b.html.includes('<img class="sb-av"') && b.html.includes('<i class="sdot sd-synced"') && !b.html.includes("pv-pip"));
  b = S.button({ lang: "en", user, status: "local" }, fl(true, false)); assert.ok(!b.pv && b.html.includes("sd-ok"), "local = ok dot, no pip with the master switch off");
  b = S.button({ lang: "en", user, status: "synced" }, fl(true, true));
  assert.ok(b.pv && b.className === "sync-btn in pv-on" && b.html.endsWith('<span class="pv-pip" aria-hidden="true">P</span>'));
  b = S.button({ lang: "en", user: { id: "u", user_metadata: { avatar_url: "http://insecure/x.png" } }, status: "synced" }, null); assert.ok(!b.html.includes("<img"), "only https avatars");
});
t("dialog signed out: title, lead, 3 rows, GitHub + Google logins, privacy note, hidden status line", () => {
  const h = S.modalHTML({ lang: "ko", user: null, status: "local" }, {}, {}, fl(true, true));
  for (const s of ['<div class="sm-back"></div>', 'role="dialog" aria-modal="true" aria-labelledby="smTitle"', 'data-sy="close"', S.STR.ko.syTitle, S.STR.ko.syLead, '<ul class="sm-list">', 'data-sy="login"', 'data-sy="login-google"', S.STR.ko.syPrivacy, 'class="sm-msg " role="status" hidden']) assert.ok(h.includes(s), s);
  assert.strictEqual((h.match(/<li>/g) || []).length, 3);
  assert.ok(!h.includes("pv-panel") && !h.includes("data-sy=\"now\""), "no account / preview parts while signed out");
  const w = S.modalHTML({ lang: "en", user: null }, { busy: true, provider: "google" }, {}, null);
  assert.ok(w.includes("One moment…") && w.includes('data-sy="login" disabled'));
});
t("dialog signed in: account row, Sync now / Sign out, preview panel only for admins, update-email switch when a row exists", () => {
  const c = { lang: "en", user, status: "synced" };
  let h = S.modalHTML(c, {}, { row: { opted_in: true } }, fl(false, false));
  assert.ok(h.includes("algo_diver") && h.includes('data-sy="now"') && h.includes('data-sy="logout"') && h.includes('data-sy="ml-toggle"') && h.includes('aria-checked="true"') && !h.includes("pv-panel") && !h.includes("pv-admin"));
  h = S.modalHTML(c, {}, { row: undefined }, fl(true, true, [{ name: "demo", ko: "데모", en: "Demo", desc_ko: "d", desc_en: "Demo desc", enabled: true, active: true }]));
  assert.ok(h.includes('<em class="pv-admin">Admin</em>') && h.includes("pv-panel") && h.includes('data-sy="pv-master"') && h.includes('data-flag="demo"') && h.includes("Demo desc") && !h.includes("ml-toggle"));
  h = S.modalHTML(c, {}, {}, fl(true, false, [{ name: "demo", ko: "데모", en: "Demo", desc_ko: "d", desc_en: "e", enabled: true }])); assert.ok(/data-flag="demo" disabled/.test(h), "flag toggles are disabled while the master switch is off");
  h = S.modalHTML(c, {}, {}, fl(true, true, [])); assert.ok(h.includes(S.STR.en.pvNone));
  h = S.modalHTML({ lang: "en", user, status: "syncing" }, { msg: "x<y", msgKind: "warn" }, {}, null); assert.ok(h.includes('data-sy="now" disabled') && h.includes('class="sm-msg warn" role="status" >x&lt;y</p>'));
});
t("the one-time update-email question replaces the dialog while signed in", () => {
  const h = S.modalHTML({ lang: "ko", user, status: "synced" }, { mode: "mail" }, { check: true }, null);
  assert.ok(h.includes(S.STR.ko.mlTitle) && h.includes('data-sy="ml-check"') && h.includes('aria-checked="true"') && h.includes("받는 주소: a@b.c") && h.includes('data-sy="ml-ok"'));
  assert.ok(!S.modalHTML({ lang: "ko", user: null }, { mode: "mail" }, {}, null).includes("ml-check"), "never while signed out");
});
t("both pages wire it: / (app.js) and /papers (papers.js) render through the same functions", () => {
  const fs = require("fs"), path = require("path"), rd = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  for (const f of ["app.js", "papers/papers.js"]) { const s = rd(f); assert.ok(/SyncUI\.paintButton\(/.test(s) && /SyncUI\.modalHTML\(/.test(s) && /SyncUI\.applyFlags\(document/.test(s), f); }
  for (const f of ["index.html", "papers/index.html"]) assert.ok(/sync-ui\.js\?v=1/.test(rd(f)), f);
});
console.log("sync-ui: " + n + " tests passed");
