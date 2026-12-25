// node x/tests/lang-count.test.js
// Round 4: switching KO <-> EN must never show partial count-up numbers in the hero stats or card engagement.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const X = path.join(__dirname, "..");
const rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");
const src = rd("app.js");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };

t("countUp can draw final numbers without animating, and tracks one frame per element", () => {
  assert.ok(/function countUp\(root, still = countStill\)/.test(src));
  assert.ok(/if \(still \|\| !motionOK\(\) \|\| to < 10\) \{ el\.textContent = num\(to\); return; \}/.test(src));
  assert.ok(/function stopCount\(el\) \{ const id = countRaf\.get\(el\); if \(id\) cancelAnimationFrame\(id\); countRaf\.delete\(el\); \}/.test(src));
  const cu = src.slice(src.indexOf("function countUp(root"), src.indexOf("// blurred, colour-matched"));
  assert.ok(/forEach\(\(el\) => \{\s*stopCount\(el\);/.test(cu), "a new count-up cancels the previous one on the same element");
});

t("setLang settles running count-ups and re-draws final numbers", () => {
  const sl = src.slice(src.indexOf("  function setLang(lang) {"), src.indexOf("  function moveLangInd()"));
  assert.ok(sl.includes('document.querySelectorAll("[data-count]").forEach(stopCount);'));
  assert.ok(/countStill = true;\s*try \{\s*renderStats\(\);/.test(sl));
  assert.ok(/render\(\);\s*\} finally \{ countStill = false; \}/.test(sl));
});

t("countUp behaviour: language re-draw shows the exact final value immediately", () => {
  const a = src.indexOf("  const exact ="), b = src.indexOf("  const hf =");
  const c0 = src.indexOf("  const countRaf = new WeakMap();"), c1 = src.indexOf("  // blurred, colour-matched");
  assert.ok(a > 0 && b > a && c0 > 0 && c1 > c0);
  const frames = [];
  const mk = (to) => ({ dataset: { count: String(to) }, textContent: "", isConnected: true, title: "", setAttribute() {}, removeAttribute() {} });
  const els = [mk(405), mk(364101), mk(18)];
  const root = { querySelectorAll: () => els };
  const env = new Function("requestAnimationFrame", "cancelAnimationFrame", "performance", "motionOK",
    src.slice(a, b) + "\n" + src.slice(c0, c1) + "\nreturn { countUp, stopCount, setStill: (v) => { countStill = v; }, num };");
  let cancelled = 0;
  const api = env((fn) => { frames.push(fn); return frames.length; }, () => { cancelled++; }, { now: () => 0 }, () => true);
  api.countUp(root);
  assert.deepStrictEqual(els.map((e) => e.textContent), ["0", "0", "0"], "first load still animates from 0");
  api.setStill(true);
  api.countUp(root);
  api.setStill(false);
  assert.deepStrictEqual(els.map((e) => e.textContent), ["405", "364.1K", "18"]);
  assert.ok(cancelled >= 3, "in-flight frames cancelled");
  // a stale frame that still fires must not be scheduled again after cancel... simulate the old loop writing later is prevented by cancel;
  // re-running countUp on the same element cancels the earlier loop
  frames.length = 0;
  api.countUp(root);
  const before = cancelled;
  api.countUp(root, true);
  assert.ok(cancelled > before);
  assert.deepStrictEqual(els.map((e) => e.textContent), ["405", "364.1K", "18"]);
});

t("app.js cache version bumped to 78 on Built and News", () => {
  for (const f of ["index.html", "built/index.html", "news/index.html"]) assert.ok(rd(f).includes("app.js?v=88"), f);
});
console.log("lang-count: " + n + " passed");
