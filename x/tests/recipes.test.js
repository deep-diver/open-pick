// node x/tests/recipes.test.js
const assert = require("assert");
const R = require("../recipes/recipes.js");
const doc = require("../recipes/recipes.json");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };

const list = R.normDoc(doc);
t("every curated recipe in recipes.json passes normRecipe", () => { assert.strictEqual(list.length, doc.recipes.length); assert.ok(list.length >= 8 && list.length <= 9); });
t("ids are unique kebab slugs, categories are known", () => {
  const ids = new Set(list.map((r) => r.id)); assert.strictEqual(ids.size, list.length);
  for (const r of list) { assert.match(r.id, /^[a-z0-9][a-z0-9-]*$/); assert.ok(R.CATS.includes(r.cat)); }
});
t("every recipe carries KO + EN copy for every field, 3-4 knobs, verify kinds", () => {
  for (const r of doc.recipes) {
    for (const k of ["title", "oneLiner", "heroStat", "when", "delta", "caveat", "brief"]) { assert.ok(r[k].ko && r[k].en, r.id + " " + k); }
    assert.ok(r.knobs.ko.length >= 3 && r.knobs.ko.length <= 4 && r.knobs.ko.length === r.knobs.en.length, r.id + " knobs");
    assert.ok(r.verify.length >= 3 && r.verify.every((v) => v.ko && v.en && (v.kind === "src" || v.kind === "derived")), r.id + " verify");
  }
});
t("links are https only; the unverified HF hill-climb repo and docs/ipo.md are not linked; the vendor co-marketing card is dropped", () => {
  const s = JSON.stringify(doc);
  for (const r of doc.recipes) { assert.match(r.url, /^https:\/\//); assert.ok(r.codeUrl === "" || /^https:\/\//.test(r.codeUrl)); }
  assert.ok(!/NielsRogge\/inkling-2-mini-hillclimb/.test(s)); assert.ok(!/docs\/ipo\.md/.test(s)); assert.ok(!/Vera Rubin/.test(s));
});
t("briefs are paste-ready specs: goal, pinned knobs, verification criteria, source URL (KO + EN)", () => {
  for (const r of list) {
    const ko = R.briefOf(r, "ko"), en = R.briefOf(r, "en");
    assert.ok(/## 목표/.test(ko) && /## 못 박을 노브/.test(ko) && /## 완료 기준/.test(ko) && ko.includes(r.url), r.id + " ko brief");
    assert.ok(/## Goal/.test(en) && /## Pinned knobs/.test(en) && /## Verification criteria/.test(en) && en.includes(r.url), r.id + " en brief");
    for (const k of r.knobs.en) assert.ok(en.includes(k), r.id + " brief has knob");
  }
  assert.strictEqual(R.briefOf(null, "ko"), "");
});
t("normRecipe rejects broken entries", () => {
  const ok = doc.recipes[0];
  assert.strictEqual(R.normRecipe(null), null);
  assert.strictEqual(R.normRecipe({ ...ok, id: "Bad Id" }), null);
  assert.strictEqual(R.normRecipe({ ...ok, cat: "nope" }), null);
  assert.strictEqual(R.normRecipe({ ...ok, url: "http://insecure.example" }), null);
  assert.strictEqual(R.normRecipe({ ...ok, url: "javascript:alert(1)" }), null);
  assert.strictEqual(R.normRecipe({ ...ok, title: { ko: "x" } }), null);
  assert.strictEqual(R.normRecipe({ ...ok, knobs: { ko: ["a"], en: [] } }), null);
  assert.strictEqual(R.normRecipe({ ...ok, verify: [] }), null);
  assert.strictEqual(R.normRecipe({ ...ok, codeUrl: "ftp://x" }).codeUrl, "");
  assert.strictEqual(R.normDoc({ recipes: [ok, ok] }).length, 1);
  assert.deepStrictEqual(R.normDoc(null), []);
});
t("marks: toggleSave / normMarks", () => {
  let m = R.normMarks(null); assert.deepStrictEqual(m, { saved: {} });
  m = R.toggleSave(m, "a-b"); assert.deepStrictEqual(m.saved, { "a-b": true });
  m = R.toggleSave(m, "a-b"); assert.deepStrictEqual(m.saved, {});
  assert.deepStrictEqual(R.toggleSave({}, "Bad Id").saved, {});
  assert.deepStrictEqual(R.normMarks({ saved: { ok: true, "Bad Id": true, no: 0 } }).saved, { ok: true });
});
t("filterRecipes / catCounts / savedCount", () => {
  const marks = { saved: { [list[0].id]: true, [list[list.length - 1].id]: true } };
  assert.strictEqual(R.filterRecipes(list, "", marks, false).length, list.length);
  assert.ok(R.filterRecipes(list, "inference", marks, false).every((r) => r.cat === "inference"));
  assert.strictEqual(R.filterRecipes(list, "", marks, true).length, 2);
  const c = R.catCounts(list, marks, false); assert.strictEqual(c.all, list.length); assert.strictEqual(R.CATS.reduce((s, k) => s + c[k], 0), list.length);
  assert.strictEqual(R.catCounts(list, marks, true).all, 2);
  assert.strictEqual(R.savedCount(list, marks), 2);
  for (const k of R.CATS) assert.ok(c[k] >= 1, "every category has a recipe: " + k);
});
t("deep link #car=<id>", () => {
  assert.strictEqual(R.carIdOf("#car=sglang-paged-experts"), "sglang-paged-experts");
  assert.strictEqual(R.carIdOf("#car=<script>"), ""); assert.strictEqual(R.carIdOf("#list=a"), ""); assert.strictEqual(R.carIdOf(""), "");
  assert.strictEqual(R.carUrl("x-y"), "https://openpick.dev/recipes/#car=x-y");
  assert.strictEqual(R.safeReturnHash("#car=x-y"), "#car=x-y"); assert.strictEqual(R.safeReturnHash("#evil=1"), "");
});
t("carousel step wraps", () => { assert.strictEqual(R.step(0, 9, -1), 8); assert.strictEqual(R.step(8, 9, 1), 0); assert.strictEqual(R.step(3, 0, 1), 0); });
t("gate: wait until checked, then open only when the flag is on", () => {
  assert.strictEqual(R.gateOf(false, true), "wait"); assert.strictEqual(R.gateOf(true, false), "soon"); assert.strictEqual(R.gateOf(true, true), "open");
});
t("gate + Flags: anonymous never opens; admin + master + recipes flag opens", () => {
  const Flags = require("../flags.js"); Flags._reset(); Flags.init("");
  assert.strictEqual(R.gateOf(true, Flags.on("recipes")), "soon");
  Flags.setMaster(true); assert.strictEqual(R.gateOf(true, Flags.on("recipes")), "soon");
  Flags.setAdmin(true, "u1"); assert.strictEqual(R.gateOf(true, Flags.on("recipes")), "open");
  Flags.setFlag("recipes", false); assert.strictEqual(R.gateOf(true, Flags.on("recipes")), "soon");
  Flags._reset();
});
t("oauth redirect comes back to /recipes/", () => {
  assert.strictEqual(R.oauthRedirectTo({ origin: "https://openpick.dev", pathname: "/recipes/" }), "https://openpick.dev/recipes/");
  assert.strictEqual(R.oauthRedirectTo({ origin: "https://openpick.dev", pathname: "/recipes" }), "https://openpick.dev/recipes/");
});
t("fmtDate", () => { assert.strictEqual(R.fmtDate("2026-12-07", "ko"), "2026.12.07"); assert.strictEqual(R.fmtDate("2026-12-07", "en"), "Dec 7, 2026"); assert.strictEqual(R.fmtDate("x", "en"), ""); });
console.log("recipes tests ok (" + n + ")");
