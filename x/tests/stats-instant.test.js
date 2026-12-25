// node x/tests/stats-instant.test.js
// Round 11: Built detail reaction numbers match the card at once, and News header totals never show count-up partials.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const X = path.join(__dirname, "..");
const rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");
const src = rd("app.js");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };

t("Built detail draws its reaction numbers final, without a count-up from 0", () => {
  const d = src.slice(src.indexOf("  function renderDetail() {"), src.indexOf("  // ---------- events ----------"));
  assert.ok(d.includes('data-count="${val || 0}"'), "detail metrics still carry data-count");
  assert.ok(/countUp\(\$\("#view"\), true\);\s*fitSticky\(\);/.test(d), "detail count-up is forced still");
  assert.ok(!/countUp\(\$\("#view"\)\);/.test(d), "no animated count-up left in the detail");
});

t("News header totals are drawn final; Built header keeps its count-up", () => {
  const s = src.slice(src.indexOf("  function renderStats() {"), src.indexOf("  const title = (p) =>"));
  assert.ok(s.includes('countUp($("#stats"), FEED.id === "news" ? true : countStill);'));
});

t("countUp(root, true) shows the exact loaded value on the very first paint", () => {
  const a = src.indexOf("  const exact ="), b = src.indexOf("  const hf =");
  const c0 = src.indexOf("  const countRaf = new WeakMap();"), c1 = src.indexOf("  // blurred, colour-matched");
  const mk = (to) => ({ dataset: { count: String(to) }, textContent: "", isConnected: true, title: "", setAttribute() {}, removeAttribute() {} });
  let scheduled = 0;
  const env = new Function("requestAnimationFrame", "cancelAnimationFrame", "performance", "motionOK",
    src.slice(a, b) + "\n" + src.slice(c0, c1) + "\nreturn { countUp, num };");
  const api = env(() => { scheduled++; return scheduled; }, () => {}, { now: () => 0 }, () => true);
  // detail of the 18 / 47 post, and the News header totals (243 / 1,866,252 / 588,364 / 81)
  const detail = [mk(18), mk(47), mk(1)];
  api.countUp({ querySelectorAll: () => detail }, true);
  assert.deepStrictEqual(detail.map((e) => e.textContent), ["18", "47", "1"]);
  const head = [mk(243), mk(1866252), mk(588364), mk(81)];
  api.countUp({ querySelectorAll: () => head }, true);
  assert.deepStrictEqual(head.map((e) => e.textContent), ["243", "1.9M", "588.4K", "81"]);
  assert.strictEqual(scheduled, 0, "no animation frame scheduled");
});

t("app.js cache version bumped to 82 on Built and News", () => {
  for (const f of ["index.html", "built/index.html", "news/index.html"]) assert.ok(rd(f).includes("app.js?v=94"), f);
});
console.log("stats-instant: " + n + " passed");
