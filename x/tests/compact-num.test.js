// node x/tests/compact-num.test.js
// Compact count formatting (NB-595): K / M / B with at most one decimal.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const X = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(X, "app.js"), "utf8");
const a = src.indexOf("  const exact ="), b = src.indexOf("  const hf =");
assert.ok(a > 0 && b > a, "formatter block found in app.js");
const F = new Function(src.slice(a, b) + "; return { fmtCompact, exact, exactTitle, num };")();
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };

const cases = [
  [0, "0"], [18, "18"], [450, "450"], [999, "999"],
  [1000, "1K"], [1050, "1.1K"], [8679, "8.7K"], [21871, "21.9K"], [88357, "88.4K"], [160742, "160.7K"], [55497, "55.5K"],
  [10000, "10K"], [999949, "999.9K"], [999950, "1M"], [999999, "1M"],
  [1000000, "1M"], [1250000, "1.3M"], [10000000, "10M"], [999949999, "999.9M"], [999950000, "1B"],
  [1000000000, "1B"], [1230000000, "1.2B"],
];
t("compact rules and edge cases", () => { for (const [v, want] of cases) assert.strictEqual(F.fmtCompact(v), want, String(v)); });
t("null / undefined / NaN / non-numeric -> 0", () => { for (const v of [null, undefined, NaN, "abc", ""]) assert.strictEqual(F.fmtCompact(v), "0", String(v)); });
t("numeric strings are formatted", () => { assert.strictEqual(F.fmtCompact("88357"), "88.4K"); });
t("negatives keep the sign", () => { assert.strictEqual(F.fmtCompact(-5), "-5"); assert.strictEqual(F.fmtCompact(-1500), "-1.5K"); });
t("never prints 1000K or 1000M", () => { for (let v = 999000; v <= 1001000; v += 7) assert.ok(!/^1000(\.\d)?K$/.test(F.fmtCompact(v)), String(v)); for (let v = 999000000; v <= 1001000000; v += 7001) assert.ok(!/^1000(\.\d)?M$/.test(F.fmtCompact(v)), String(v)); });
t("num() is the compact formatter", () => { assert.strictEqual(F.num(88357), "88.4K"); });
t("exact title only when the compact form differs", () => {
  assert.strictEqual(F.exactTitle(88357), ' title="88,357"');
  assert.strictEqual(F.exactTitle(18), "");
  assert.strictEqual(F.exact(160742), "160,742");
});
t("every count display goes through the compact formatter, with exact-count titles", () => {
  assert.ok(!/toLocaleString\("en-US"\)/.test(src.slice(b)), "no raw comma formatting left after the helpers");
  const uses = src.match(/\$\{num\(/g) || [];
  assert.ok(uses.length >= 10, "count displays: " + uses.length);
  assert.ok((src.match(/exactTitle\(/g) || []).length >= 10, "titles on compact metrics");
});
console.log("compact-num: " + n + " passed");
