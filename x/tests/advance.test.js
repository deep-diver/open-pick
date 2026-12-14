// node x/tests/advance.test.js
// NB-607: one auto-advance pace for every view: presets, default, persistence, change events, and how each view applies it.
const assert = require("assert");
const fs = require("fs"), path = require("path");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };
const X = path.join(__dirname, ".."), rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");
const store = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, m }; };
const A = require("../advance.js");

t("presets 5/10/15/20 with 10 s as the default (what every view ran at before)", () => {
  assert.deepStrictEqual(A.PRESETS, [5, 10, 15, 20]); assert.strictEqual(A.DEFAULT, 10); assert.ok(A.PRESETS.includes(A.DEFAULT));
  assert.strictEqual(A.KEY, "openpick-x-adv");
});
t("norm only accepts a preset", () => {
  for (const v of [5, "10", 15.2, "20"]) assert.ok(A.norm(v) > 0, String(v));
  for (const v of [0, 7, 30, -5, "x", null, undefined, NaN]) assert.strictEqual(A.norm(v), 0, String(v));
});
t("get / set / scale / ms; a bad value is refused and nothing changes", () => {
  const before = A.get(); assert.strictEqual(A.set(7), false); assert.strictEqual(A.get(), before);
  assert.strictEqual(A.set(5), true); assert.strictEqual(A.get(), 5); assert.strictEqual(A.ms(), 5000); assert.strictEqual(A.scale(), 0.5);
  A.set(20); assert.strictEqual(A.scale(), 2); A.set("15"); assert.strictEqual(A.get(), 15); A.set(10); assert.strictEqual(A.scale(), 1);
});
t("on(): called with the new value on a change only; quiet sets and repeats stay silent; off() unsubscribes", () => {
  A.set(10); const seen = []; const off = A.on((v) => seen.push(v));
  A.set(5); A.set(5); A.set(20, { quiet: true }); A.set(15); A.set(99); off(); A.set(10);
  assert.deepStrictEqual(seen, [5, 15]);
});
t("persistence in localStorage: written on set, read back by a fresh load, unknown values fall back to 10", () => {
  const ls = store(); global.window = { localStorage: ls, document: undefined };
  delete require.cache[require.resolve("../advance.js")]; const B = (function () { const m = { exports: {} }; new Function("module", "window", "self", fs.readFileSync(path.join(X, "advance.js"), "utf8").replace(/\}\)\(typeof window !== "undefined" \? window : this,/, "})(window,"))(m, { localStorage: ls }, undefined); return m.exports; })();
  assert.strictEqual(B.get(), 10); assert.strictEqual(B.isSet(), false);
  B.set(15); assert.strictEqual(ls.m["openpick-x-adv"], "15"); assert.strictEqual(B.isSet(), true);
  ls.m["openpick-x-adv"] = "7"; assert.strictEqual(B.isSet(), false);
  ls.m["openpick-x-adv"] = "20"; assert.strictEqual(B.get(), 20);
  delete global.window;
});
t("control markup: chip + 4 presets (aria-pressed on the current), and the inline row variant; KO and EN copy", () => {
  A.set(15);
  const c = A.html({ lang: "en" });
  assert.ok(/data-adv-open/.test(c) && /aria-haspopup="true"/.test(c) && /<span class="adv-v">15s<\/span>/.test(c));
  assert.strictEqual((c.match(/data-adv-set="/g) || []).length, 4);
  assert.ok(/data-adv-set="15" aria-pressed="true"/.test(c) && /data-adv-set="10" aria-pressed="false"/.test(c));
  const k = A.html({ lang: "ko" }); assert.ok(k.includes("넘김 속도") && k.includes("15초") && !k.includes("15s"));
  const r = A.html({ variant: "row", lang: "en", cls: "ps-adv" });
  assert.ok(/class="adv adv-row ps-adv"/.test(r) && !/data-adv-open/.test(r) && (r.match(/data-adv-set="/g) || []).length === 4);
  assert.deepStrictEqual(Object.keys(A.T.ko).sort(), Object.keys(A.T.en).sort());
  A.set(10);
});
t("every auto-advancing page loads advance.js before its view scripts, at v=1", () => {
  for (const [f, before] of [["index.html", "app.js"], ["built/index.html", "app.js"], ["news/index.html", "news.js"], ["papers/index.html", "papers.js"], ["all/index.html", "all.js"]]) {
    const h = rd(f); assert.ok(/advance\.js\?v=1"/.test(h), f); assert.ok(h.indexOf("advance.js") < h.indexOf(before), f + ": advance.js before " + before);
  }
});
t("Home / Built: limit() follows the shared pace; presets include 20; a click sets the shared value; a synced speed feeds it", () => {
  const a = rd("app.js");
  assert.ok(a.includes('const SPEEDS = ["5", "10", "15", "20"]'));
  assert.ok(/const limit = \(\) => \(Adv \? Adv\.ms\(\) : Number\(S\.speed\) \* 1000\)/.test(a));
  assert.ok(/case "speed": if \(Adv\) Adv\.set\(el\.dataset\.v\)/.test(a));
  assert.ok(a.includes("Adv.on((n) => { S.speed = String(n);") && a.includes("car.elapsed = 0"));
  assert.ok(a.includes("if (Adv) Adv.set(v.speed, { quiet: true })"), "a speed arriving from sync updates the shared value");
  assert.ok(a.includes("if (!Adv.isSet() && S.spdAt) Adv.set(S.speed, { quiet: true })"), "an existing choice carries over once");
});
t("News: both slide lengths scale with the pace (8 s / 12 s at 10 s) and an open pop-up holds the timer", () => {
  const N = require("../news.js"); const nw = rd("news.js");
  assert.strictEqual(N.slideDuration(1), 8000); assert.strictEqual(N.slideDuration(3), 12000);
  for (const [pace, solo, multi] of [[5, 4000, 6000], [10, 8000, 12000], [15, 12000, 18000], [20, 16000, 24000]]) {
    global.window = { OpenPickAdvance: { scale: () => pace / 10, isOpen: () => false } };
    assert.strictEqual(N.slideDuration(1), solo, pace + " solo"); assert.strictEqual(N.slideDuration(4), multi, pace + " multi");
  }
  delete global.window;
  assert.ok(nw.includes("advOf().isOpen()") && nw.includes("au.elapsed = 0; paintPlay(); paintProg();"));
  assert.ok(nw.includes("advOf().html({ lang: LANG() })"));
});
t("Papers: the walk dwell and the top breather scale with the pace; 1 = as before; never under 1.2 s", () => {
  const P = require("../papers/papers.js");
  assert.strictEqual(P.walkDwell(60), 3140); assert.strictEqual(P.walkDwell(60, 1), 3140);
  assert.strictEqual(P.walkDwell(60, 2), 6280); assert.strictEqual(P.walkDwell(5000, 2), 10400); assert.strictEqual(P.walkDwell(60, 0.5), 1570);
  assert.strictEqual(P.walkDwell(0, 0.5), 1300); assert.ok(P.walkDwell(0, 0.1) >= 1200);
  const s = rd("papers", "papers.js");
  assert.ok(s.includes("walkDwell(walkTextLen(map[s][b]), advK())") && s.includes("walkTopMs(advK())"));
  assert.ok(s.includes('Adv.html({ variant: "row", lang: LANG, cls: "ps-adv" })'), "the presets sit in the section dock menu");
  assert.ok(s.includes("Adv.on(() => { psDockPop();"), "a new pace restarts the lit block");
  assert.ok(s.includes("createWakeLock(") && s.includes("function wakeSync()"), "wake lock untouched");
});
t("All: slide length, the paper's five-section walk and the hold while the pop-up is open all follow the pace; wake lock untouched", () => {
  const a = rd("all.js");
  assert.ok(a.includes("function advMs()") && a.includes("function paperStep()") && !/PAPER_STEP\)/.test(a.replace(/PAPER_STEP \* \(A/, "")), "no raw PAPER_STEP use left");
  assert.ok(a.includes("return paperStep() * PAPER_PHASES"));
  assert.ok(/function carBlocked\(\) \{ return car\.paused \|\| !!\(ADV\(\) && ADV\(\)\.isOpen\(\)\)/.test(a));
  assert.ok(a.includes("function advChanged()") && a.includes("car.left = car.dur;"));
  assert.ok(a.includes('ADV().html({ lang: LANG, cls: "al-adv" })'));
  assert.ok(a.includes("function wakeWanted()") && a.includes("createWakeLock("));
  const L = require("../all.js"); assert.strictEqual(L.AUTO_MS, 10000);
});
t("styles: chip, pop-up and row exist in app.css (loaded by every page that uses them), and the narrow-screen tweaks are in place", () => {
  const c = rd("app.css"); for (const s of [".adv-chip", ".adv-pop", ".adv-seg", ".adv-p.on", ".adv-row"]) assert.ok(c.includes(s), s);
  assert.ok(rd("all.css").includes(".al-auto-t { display: none; }") && rd("news.css").includes(".nw-arrows .adv-chip"));
  assert.ok(rd("papers", "papers.css").includes(".ps-dmenu .ps-adv"));
});
console.log("advance: " + n + " tests passed");
