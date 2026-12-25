// node x/tests/news-chip-active.test.js
// Round 18: News category chips keep the active slide number visible inside the at-most-2-numbers + "…" budget.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const X = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(X, "news.js"), "utf8");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };

const a = src.indexOf("  var CHIP_WIN = 2"), b = src.indexOf("  function chipGroupsHTML()");
assert.ok(a > 0 && b > a, "chipWindow present");
const W = new Function(src.slice(a, b) + "; return chipWindow;")();

function render(p, m) {
  const w = W(p, m);
  const cells = [];
  if (w.start > 0) cells.push("…");
  for (let k = w.start; k <= w.end; k++) cells.push(String(k + 1));
  if (w.end < m - 1) cells.push("…");
  return { w, cells, nums: cells.filter((c) => c !== "…") };
}

for (const m of [1, 2, 3, 4, 5, 6]) {
  t("block of " + m + ": active slide number is always visible, at most 2 numbers, one chip line", () => {
    for (let p = 0; p < m; p++) {
      const r = render(p, m);
      assert.ok(r.nums.length <= 2, "more than 2 numbers: " + r.cells.join(" "));
      assert.ok(r.nums.length >= 1);
      assert.ok(p >= r.w.start && p <= r.w.end, "active " + (p + 1) + " hidden in [" + r.cells.join(" ") + "] of " + m);
      assert.ok(r.cells.includes(String(p + 1)), "active number missing");
      // ellipsis only on a side that actually hides slides
      if (r.cells[0] === "…") assert.ok(r.w.start > 0);
      if (r.cells[r.cells.length - 1] === "…") assert.ok(r.w.end < m - 1);
    }
  });
}

t("5-slide block reads 1 2 … on slides 1-2, … 2 3 … on 3, … 3 4 … on 4, … 4 5 on 5", () => {
  const show = (p) => render(p, 5).cells.join(" ");
  assert.strictEqual(show(0), "1 2 …");
  assert.strictEqual(show(1), "1 2 …");
  assert.strictEqual(show(2), "… 2 3 …");
  assert.strictEqual(show(3), "… 3 4 …");
  assert.strictEqual(show(4), "… 4 5");
});

t("both chip renderers use chipWindow, one chip per category, no mixed-topic label", () => {
  assert.strictEqual((src.match(/w = chipWindow\(p, m\)/g) || []).length, 2, "chipGroupsHTML and chipModel");
  assert.ok(!src.includes("숨기기"));
});

console.log("news-chip-active: " + n + " tests passed");
