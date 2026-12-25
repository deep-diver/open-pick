// node x/tests/controls-wheel.test.js
// Controls Round 2: horizontal two-finger trackpad swipe on the Built, News, Papers and All carousels (x/swipe.js wheelStep / bindWheel).
const assert = require("assert");
const fs = require("fs"), path = require("path");
const S = require("../swipe.js");
let n = 0; const ok = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };
const rd = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
const ev = (dx, dy, t, o) => Object.assign({ dx, dy, t }, o || {});

ok("one strong horizontal wheel event moves exactly one slide, direction follows the fingers", () => {
  const st = S.wheelState();
  assert.deepStrictEqual(S.wheelStep(st, ev(40, 2, 1000)), { fire: 1, prevent: true }); // fingers left -> next
  const st2 = S.wheelState();
  assert.deepStrictEqual(S.wheelStep(st2, ev(-40, 2, 1000)), { fire: -1, prevent: true });
});
ok("small horizontal deltas accumulate to 36 before moving", () => {
  const st = S.wheelState();
  assert.strictEqual(S.wheelStep(st, ev(12, 1, 1000)).fire, 0);
  assert.strictEqual(S.wheelStep(st, ev(12, 1, 1016)).fire, 0);
  assert.strictEqual(S.wheelStep(st, ev(13, 1, 1032)).fire, 1);
});
ok("momentum inertia never causes a second or third skip", () => {
  const st = S.wheelState();
  let fires = 0;
  // a trackpad flick: ramp up, then ~1.2 s of decaying momentum events every 16 ms
  let t = 1000, dx = 30;
  for (let i = 0; i < 80; i++) { const r = S.wheelStep(st, ev(dx, 1, t)); if (r.fire) fires++; t += 16; dx = Math.max(2, dx * 0.95); }
  assert.strictEqual(fires, 1);
  // even a momentum tail that stays strong past 450 ms is ignored while events keep coming
  const st2 = S.wheelState(); fires = 0;
  for (let i = 0; i < 60; i++) { const r = S.wheelStep(st2, ev(50, 0, 1000 + i * 16)); if (r.fire) fires++; }
  assert.strictEqual(fires, 1);
});
ok("a new flick after the stream goes quiet (and 450 ms) moves again", () => {
  const st = S.wheelState();
  assert.strictEqual(S.wheelStep(st, ev(40, 0, 1000)).fire, 1);
  assert.strictEqual(S.wheelStep(st, ev(40, 0, 1300)).fire, 0, "still inside the lock window");
  assert.strictEqual(S.wheelStep(st, ev(40, 0, 1500)).fire, 1, "quiet gap and past 450 ms");
});
ok("a short quiet gap before 450 ms does not unlock", () => {
  const st = S.wheelState();
  assert.strictEqual(S.wheelStep(st, ev(40, 0, 1000)).fire, 1);
  assert.strictEqual(S.wheelStep(st, ev(40, 0, 1200)).fire, 0);
});
ok("vertical scrolling passes through untouched (Papers poster scroll)", () => {
  const st = S.wheelState();
  for (const [dx, dy] of [[0, 40], [3, 60], [20, 20], [-10, -50], [30, 25]]) {
    const r = S.wheelStep(st, ev(dx, dy, 1000));
    assert.deepStrictEqual(r, { fire: 0, prevent: false }, dx + "," + dy);
  }
  // horizontal intent needs |dx| > |dy| * 1.35
  assert.strictEqual(S.wheelStep(S.wheelState(), ev(40, 30, 1000)).fire, 0);
  assert.strictEqual(S.wheelStep(S.wheelState(), ev(40, 29, 1000)).fire, 1);
});
ok("pinch zoom (ctrlKey) passes through", () => {
  const st = S.wheelState();
  assert.deepStrictEqual(S.wheelStep(st, ev(60, 0, 1000, { ctrl: true })), { fire: 0, prevent: false });
  assert.ok(rd("swipe.js").includes("e.ctrlKey || e.metaKey"));
});
ok("inner horizontal scroll passthrough and blocked overlays do nothing", () => {
  assert.deepStrictEqual(S.wheelStep(S.wheelState(), ev(60, 0, 1000, { inner: true })), { fire: 0, prevent: false });
  assert.deepStrictEqual(S.wheelStep(S.wheelState(), ev(60, 0, 1000, { blocked: true })), { fire: 0, prevent: false });
});
ok("all four carousels bind the wheel handler with their own guards", () => {
  const app = rd("app.js"), news = rd("news.js"), papers = rd("papers", "papers.js"), all = rd("all.js");
  assert.ok(app.includes("OPSwipe.bindWheel") && app.includes('ui.mode !== "carousel"'), "Built skips Board mode");
  assert.ok(news.includes("OPSwipe.bindWheel") && news.includes("!!st.openId || sr.open"));
  assert.ok(papers.includes("OPSwipe.bindWheel") && papers.includes('st.view !== "car"') && papers.includes("fd.open"));
  assert.ok(all.includes("OPSwipe.bindWheel") && all.includes("!!st.openKey || sh.open || fd.open"));
  for (const f of ["index.html", "built/index.html", "news/index.html", "papers/index.html", "all/index.html"]) assert.ok(/swipe\.js\?v=3/.test(rd(f)), f);
  assert.ok(rd("swipe.js").includes("{ passive: false }"));
});
console.log("controls-wheel: " + n + " checks ok");
