// node x/tests/lastview.test.js
// NB-610: signed-in visitors get their last view first when they land on bare "/".
const assert = require("assert");
const fs = require("fs"), path = require("path");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };
const X = path.join(__dirname, ".."), rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");
const LV = require("../lastview.js");
const base = { path: "/", search: "", hash: "", signedIn: true, stay: false, navType: "navigate", saved: "papers", previewOk: () => true };

t("views from paths", () => {
  assert.strictEqual(LV.viewOf("/"), "home"); assert.strictEqual(LV.viewOf("/en/"), "home");
  assert.strictEqual(LV.viewOf("/built/"), "built"); assert.strictEqual(LV.viewOf("/papers/"), "papers");
  assert.strictEqual(LV.viewOf("/news/"), "news"); assert.strictEqual(LV.viewOf("/all/"), "all");
  assert.strictEqual(LV.viewOf("/privacy/"), null); assert.strictEqual(LV.viewOf("/p/123"), null);
});
t("bare / while signed in goes to the saved view", () => {
  assert.strictEqual(LV.target(base), "/papers/");
  assert.strictEqual(LV.target({ ...base, saved: "built" }), "/built/");
  assert.strictEqual(LV.target({ ...base, path: "/en/", saved: "news" }), "/news/");
  assert.strictEqual(LV.target({ ...base, search: "?source=pwa", saved: "all" }), "/all/");
});
t("Home as the last view stays on Home; nothing saved stays on Home", () => {
  assert.strictEqual(LV.target({ ...base, saved: "home" }), null);
  assert.strictEqual(LV.target({ ...base, saved: null }), null);
  assert.strictEqual(LV.target({ ...base, saved: "bogus" }), null);
});
t("signed out, deep links, auth returns, in-site clicks to Home, Back/Forward and explicit view paths never redirect", () => {
  assert.strictEqual(LV.target({ ...base, signedIn: false }), null);
  assert.strictEqual(LV.target({ ...base, hash: "#p=123" }), null);
  assert.strictEqual(LV.target({ ...base, search: "?code=abc" }), null);
  assert.strictEqual(LV.target({ ...base, search: "?error=access_denied" }), null);
  assert.strictEqual(LV.target({ ...base, stay: true }), null);
  assert.strictEqual(LV.target({ ...base, navType: "back_forward" }), null);
  for (const p of ["/built/", "/papers/", "/news/", "/all/", "/privacy/"]) assert.strictEqual(LV.target({ ...base, path: p }), null, p);
});
t("preview views need preview access, otherwise Home", () => {
  assert.strictEqual(LV.target({ ...base, saved: "news", previewOk: () => false }), null);
  assert.strictEqual(LV.target({ ...base, saved: "all", previewOk: () => false }), null);
  assert.strictEqual(LV.target({ ...base, saved: "news", previewOk: (v) => v === "news" }), "/news/");
  assert.strictEqual(LV.target({ ...base, saved: "papers", previewOk: () => false }), "/papers/", "public views are not gated");
});
t("saved view: newer of local copy and synced value", () => {
  assert.strictEqual(LV.pick({ view: "papers", at: 5 }, { view: "news", at: 9 }), "news");
  assert.strictEqual(LV.pick({ view: "papers", at: 9 }, { view: "news", at: 5 }), "papers");
  assert.strictEqual(LV.pick(null, { view: "all", at: 1 }), "all");
  assert.strictEqual(LV.pick({ view: "built", at: 1 }, null), "built");
  assert.deepStrictEqual(LV.syncedOf({ prefs: { lastView: "news", fts: { lastView: 7 } } }), { view: "news", at: 7 });
  assert.strictEqual(LV.syncedOf({ prefs: {} }), null);
});
t("putDoc writes only lastView, keeps the rest, never overwrites a newer value", () => {
  const d = { version: 1, items: { a: 1 }, prefs: { speed: "10", ts: 3, fts: { speed: 3 } } };
  assert.strictEqual(LV.putDoc(d, "papers", 10), true);
  assert.deepStrictEqual(d, { version: 1, items: { a: 1 }, prefs: { speed: "10", ts: 10, fts: { speed: 3, lastView: 10 }, lastView: "papers" } });
  assert.strictEqual(LV.putDoc(d, "news", 4), false); assert.strictEqual(d.prefs.lastView, "papers");
  assert.strictEqual(LV.putDoc(d, "news", 11), true); assert.strictEqual(d.prefs.lastView, "news");
});
t("sync-core keeps lastView through normalize / merge / applyLocal (last write wins)", () => {
  const C = require("../sync-core.js");
  assert.ok(C.PREF_FIELDS.includes("lastView"));
  const a = { version: 1, items: {}, prefs: { lastView: "papers", ts: 5, fts: { lastView: 5 } } };
  const b = { version: 1, items: {}, prefs: { lastView: "news", ts: 9, fts: { lastView: 9 } } };
  assert.strictEqual(C.merge(a, b).prefs.lastView, "news");
  assert.strictEqual(C.applyLocal(a, { liked: {}, speed: "15" }, 20).doc.prefs.lastView, "papers");
});
t("every view page loads lastview.js in <head>, before first paint", () => {
  for (const f of ["index.html", "built/index.html", "news/index.html", "papers/index.html", "all/index.html"]) {
    const h = rd(f); const i = h.search(/lastview\.js\?v=\d+/); assert.ok(i > 0 && i < h.indexOf("<body"), f);
  }
  const src = rd("lastview.js"); assert.ok(src.includes("L.replace(") && !src.includes("L.assign("), "redirect uses replace, so Back does not bounce");
});
console.log("lastview: " + n + " tests passed");
