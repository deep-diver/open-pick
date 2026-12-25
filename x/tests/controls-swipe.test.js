// node x/tests/controls-swipe.test.js
// Controls Round 1: News (/news/) and All (/all/) share the Built / Papers finger-follow + quick-flick touch swipe (x/swipe.js).
const assert = require("assert");
const fs = require("fs"), path = require("path");
const S = require("../swipe.js");
let n = 0; const ok = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };
const rd = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");

ok("direction lock matches Built: vertical, horizontal, diagonal, undecided", () => {
  assert.strictEqual(S.lockOf(5, 4), "");
  assert.strictEqual(S.lockOf(3, 12), "v");
  assert.strictEqual(S.lockOf(12, 12), "v");
  assert.strictEqual(S.lockOf(-20, 6), "h");
  assert.strictEqual(S.lockOf(20, 6, true), "inner");
  assert.strictEqual(S.lockOf(14, 12), ""); // diagonal, still small: wait
  assert.strictEqual(S.lockOf(28, 25), "v"); // diagonal past 26px: leave it to the page
  assert.strictEqual(S.LOCK, 11); assert.strictEqual(S.DIST, 48); assert.strictEqual(S.FLICK, 32);
});
ok("the lock rule is the same text as Built and Papers", () => {
  for (const f of ["app.js", "papers/papers.js"]) assert.ok(rd(f).includes("ax > ay * 1.25"), f);
  assert.ok(rd("swipe.js").includes("ax > ay * RATIO") && rd("swipe.js").includes("RATIO = 1.25"));
});
ok("release: long drag flips, quick flick flips, slow short drag snaps back", () => {
  assert.deepStrictEqual(S.decide({ lock: "h", dx: -60, dy: 5, dt: 700 }), { go: true, dir: 1, lock: "h" });
  assert.deepStrictEqual(S.decide({ lock: "h", dx: 60, dy: 5, dt: 700 }), { go: true, dir: -1, lock: "h" });
  assert.strictEqual(S.decide({ lock: "h", dx: -36, dy: 3, dt: 110 }).go, true, "quick flick");
  assert.strictEqual(S.decide({ lock: "h", dx: -36, dy: 3, dt: 600 }).go, false, "slow short drag");
  assert.strictEqual(S.decide({ lock: "h", dx: -20, dy: 1, dt: 40 }).go, false, "too short even if fast");
  assert.strictEqual(S.decide({ lock: "h", dx: -70, dy: 60, dt: 300 }).go, false, "not horizontal enough on release");
});
ok("release: vertical, inner scroll and blocked states never flip", () => {
  assert.strictEqual(S.decide({ lock: "v", dx: -90, dy: 10, dt: 200 }).go, false);
  assert.strictEqual(S.decide({ lock: "inner", dx: -90, dy: 10, dt: 200 }).go, false);
  assert.strictEqual(S.decide({ lock: "h", dx: -90, dy: 10, dt: 200, blocked: true }).go, false);
  assert.strictEqual(S.decide({ lock: "", dx: -90, dy: 4, dt: 200, inner: true }).go, false, "inner scroller decided on release");
  assert.strictEqual(S.decide({ lock: "", dx: -4, dy: 2, dt: 50 }).go, false, "tap");
  assert.strictEqual(S.decide({ lock: "", dx: 8, dy: -80, dt: 300 }).go, false, "vertical scroll / pull-down");
});
ok("a fast horizontal flick decided only on release still locks horizontal", () => {
  const r = S.decide({ lock: "", dx: -40, dy: 5, dt: 90 });
  assert.strictEqual(r.lock, "h"); assert.strictEqual(r.go, true); assert.strictEqual(r.dir, 1);
});
ok("finger follow is damped and clamped like Built (0.32x, max 64px)", () => {
  assert.strictEqual(S.follow(100), 32);
  assert.strictEqual(S.follow(-1000), -64);
  assert.strictEqual(S.follow(1000), 64);
  assert.ok(rd("app.js").includes("Math.max(-64, Math.min(64, dx * 0.32))"));
  assert.ok(S.followOpacity(0) === 1 && S.followOpacity(5000) === 0.84);
});
ok("pull-down never claims a horizontal first move", () => {
  const P = require("../pulldown.js");
  for (const [dx, dy] of [[-30, 4], [30, -5], [20, 10], [-12, 11]]) assert.notStrictEqual(P.lockOf(dx, dy), "pull", dx + "," + dy);
  assert.strictEqual(P.lockOf(2, 20), "pull");
});
ok("News and All bind the shared swipe and load swipe.js before their code", () => {
  const news = rd("news.js"), all = rd("all.js");
  assert.ok(news.includes("SW.bind(view") && news.includes("root.OPSwipe"));
  assert.ok(all.includes("SW.bind(view") && all.includes("root.OPSwipe"));
  assert.ok(news.includes("bindSwipe(view);") && news.includes("if (!SW) { // fallback"), "News uses the shared swipe, old path only as fallback");
  assert.ok(all.includes('if (e.pointerType !== "pen") return; car.pid'), "All touch no longer double-steps through pointerup");
  const nh = rd("news", "index.html"), ah = rd("all", "index.html");
  assert.ok(/swipe\.js\?v=3[\s\S]*news\.js\?v=29/.test(nh));
  assert.ok(/swipe\.js\?v=3[\s\S]*all\.js\?v=26/.test(ah));
  assert.ok(rd("all.css").includes("touch-action: pan-y"));
});
ok("shared swipe keeps vertical touchmove unprevented and swallows the click after a real swipe", () => {
  const s = rd("swipe.js");
  assert.ok(s.includes('if (s.lock !== "h") return;\n      if (e.cancelable) e.preventDefault();'));
  assert.ok(s.includes("{ passive: false }"));
  assert.ok(s.includes('host.addEventListener("touchcancel", abort)'));
  assert.ok(s.includes("e.stopPropagation();"));
});
console.log("controls-swipe: " + n + " checks ok");
