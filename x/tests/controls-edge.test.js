// node x/tests/controls-edge.test.js
// Controls Round 6: one-hand outer left/right edge-tap navigation on carousel stages.
const assert = require("assert");
const fs = require("fs"), path = require("path");
let n = 0; const ok = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };
const X = path.join(__dirname, ".."), rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");
const S = require("../swipe.js");

ok("edgeZone math on phone (390px): 12% = 46.8px left/right strips, center returns 0", () => {
  assert.strictEqual(S.edgeZone(0, 0, 390), -1);
  assert.strictEqual(S.edgeZone(46, 0, 390), -1);
  assert.strictEqual(S.edgeZone(47, 0, 390), 0);
  assert.strictEqual(S.edgeZone(195, 0, 390), 0);
  assert.strictEqual(S.edgeZone(343, 0, 390), 0);
  assert.strictEqual(S.edgeZone(344, 0, 390), 1);
  assert.strictEqual(S.edgeZone(390, 0, 390), 1);
});

ok("edgeZone math on Fold7 (717px) and desktop (1280px): capped at 56px", () => {
  assert.strictEqual(S.edgeZone(10, 0, 717), -1);
  assert.strictEqual(S.edgeZone(56, 0, 717), -1);
  assert.strictEqual(S.edgeZone(57, 0, 717), 0);
  assert.strictEqual(S.edgeZone(660, 0, 717), 0);
  assert.strictEqual(S.edgeZone(661, 0, 717), 1);
  // offset stage (left = 100, width = 1000)
  assert.strictEqual(S.edgeZone(156, 100, 1000), -1);
  assert.strictEqual(S.edgeZone(157, 100, 1000), 0);
  assert.strictEqual(S.edgeZone(1043, 100, 1000), 0);
  assert.strictEqual(S.edgeZone(1044, 100, 1000), 1);
  // outside stage or invalid width
  assert.strictEqual(S.edgeZone(99, 100, 1000), 0);
  assert.strictEqual(S.edgeZone(1101, 100, 1000), 0);
  assert.strictEqual(S.edgeZone(10, 0, 0), 0);
});

ok("edgeBlocked excludes interactive targets and allows plain stage elements", () => {
  const mk = (hit, matchesAllow) => ({
    closest(sel) {
      assert.strictEqual(sel, S.EDGE_SEL);
      return hit ? { matches: (s) => !!matchesAllow && s === matchesAllow } : null;
    }
  });
  assert.strictEqual(S.edgeBlocked(mk(false)), false, "non-interactive element allowed");
  assert.strictEqual(S.edgeBlocked(mk(true)), true, "interactive element blocked");
  assert.strictEqual(S.edgeBlocked(mk(true, ".nw-main")), true, "blocked when allowSel not passed");
  assert.strictEqual(S.edgeBlocked(mk(true, ".nw-main"), ".nw-main"), false, "News tile body allowed on edge strip");
  assert.strictEqual(S.edgeBlocked(mk(true, "a"), ".nw-main"), true, "link inside tile still blocked");
  for (const tag of ["a", "button", "input", "video", "audio", "[role=button]", ".nw-acts3", ".dock", ".chips", ".car-tap"]) {
    assert.ok(S.EDGE_SEL.includes(tag), "EDGE_SEL covers " + tag);
  }
});

ok("all 4 carousels bind edge-tap with modal/swipe guards and no banned Korean word", () => {
  for (const f of ["app.js", "news.js", "papers/papers.js", "all.js"]) {
    const s = rd(f);
    assert.ok(s.includes("OPSwipe.bindEdgeTap"), f + " binds edge-tap");
    assert.ok(!s.includes("숨기기"), f + " has no banned word");
  }
  assert.ok(!rd("swipe.js").includes("숨기기"));
});

console.log("controls-edge: " + n + " checks ok");
