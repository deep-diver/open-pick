// NB-614: two-stage pull-down (x/pulldown.js): thresholds, stage logic with hysteresis, lock, chip pick, release action, and the wiring on the five pages
const assert = require("assert"), fs = require("fs"), path = require("path");
const P = require("../pulldown.js");
const rd = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };

t("thresholds: shallow ~70px, deep clearly further (at least 80px apart), hysteresis small", () => {
  assert.strictEqual(P.S1, 70); assert.ok(P.S2 - P.S1 >= 80 && P.S2 <= 200); assert.ok(P.HYST > 0 && P.HYST < 20);
});
t("lockOf: downward vertical pulls, horizontal / upward / diagonal-sideways are left alone, small moves undecided", () => {
  assert.strictEqual(P.lockOf(0, 3), ""); assert.strictEqual(P.lockOf(5, 5), "");
  assert.strictEqual(P.lockOf(2, 12), "pull"); assert.strictEqual(P.lockOf(-6, 14), "pull");
  assert.strictEqual(P.lockOf(14, 3), "none"); assert.strictEqual(P.lockOf(-20, 2), "none");
  assert.strictEqual(P.lockOf(0, -12), "none"); assert.strictEqual(P.lockOf(9, 9), "none");
});
t("pulled: finger travel minus the lock distance, never negative", () => {
  assert.strictEqual(P.pulled(0), 0); assert.strictEqual(P.pulled(P.LOCK), 0); assert.strictEqual(P.pulled(P.LOCK + 50), 50);
});
t("stageOf: nothing below stage 1, view change in between, refresh past stage 2", () => {
  assert.strictEqual(P.stageOf(0, 0), 0); assert.strictEqual(P.stageOf(P.S1 - 1, 0), 0);
  assert.strictEqual(P.stageOf(P.S1, 0), 1); assert.strictEqual(P.stageOf(P.S2 - 1, 0), 1);
  assert.strictEqual(P.stageOf(P.S2, 0), 2); assert.strictEqual(P.stageOf(P.S2 + 300, 1), 2);
});
t("stageOf: a reached stage is held for HYST px, then pulling back cancels it", () => {
  assert.strictEqual(P.stageOf(P.S1 - 3, 1), 1); assert.strictEqual(P.stageOf(P.S1 - P.HYST, 1), 1); assert.strictEqual(P.stageOf(P.S1 - P.HYST - 1, 1), 0);
  assert.strictEqual(P.stageOf(P.S2 - 3, 2), 2); assert.strictEqual(P.stageOf(P.S2 - P.HYST - 1, 2), 1);
  assert.strictEqual(P.stageOf(P.S1 - P.HYST - 1, 2), 0, "back up past both lines");
  // a slow wobble around a line crosses it once, not on every frame
  let st = 0, flips = 0; for (const d of [66, 69, 71, 69, 68, 70, 72, 67, 71, 66]) { const s = P.stageOf(d, st); if (s !== st) flips++; st = s; } assert.strictEqual(flips, 1);
});
t("offset: 1:1 with the finger until fully out, then resistance with a cap; monotonic", () => {
  assert.strictEqual(P.offset(0, 72), 0); assert.strictEqual(P.offset(-5, 72), 0);
  assert.ok(Math.abs(P.offset(35, 70) - 35) < 1e-9); assert.strictEqual(P.offset(P.S1, 72), 72);
  assert.ok(P.offset(P.S1 + 100, 72) - 72 <= P.CAP + 1e-9 && P.offset(P.S1 + 100, 72) < 72 + 100 * 0.5);
  assert.strictEqual(P.offset(5000, 72), 72 + P.CAP);
  let prev = -1; for (let d = 0; d < 400; d += 5) { const o = P.offset(d, 72); assert.ok(o >= prev); prev = o; }
});
t("depth: 0 at stage 1, 1 at stage 2, clamped", () => {
  assert.strictEqual(P.depth(0), 0); assert.strictEqual(P.depth(P.S1), 0); assert.strictEqual(P.depth(P.S2), 1); assert.strictEqual(P.depth(1000), 1);
  assert.ok(Math.abs(P.depth((P.S1 + P.S2) / 2) - 0.5) < 1e-9);
});
t("chipAt: the chip under (or nearest to) the finger", () => {
  const r = [{ left: 10, right: 90 }, { left: 96, right: 176 }, { left: 182, right: 262 }, { left: 268, right: 348 }];
  assert.strictEqual(P.chipAt(r, 50), 0); assert.strictEqual(P.chipAt(r, 100), 1); assert.strictEqual(P.chipAt(r, 300), 3);
  assert.strictEqual(P.chipAt(r, -40), 0); assert.strictEqual(P.chipAt(r, 900), 3); assert.strictEqual(P.chipAt(r, 93), 0); assert.strictEqual(P.chipAt([], 5), -1);
});
t("sideArmed: needs a deliberate sideways move before a chip is picked", () => {
  assert.ok(!P.sideArmed(100, 100 + P.SIDE - 1)); assert.ok(P.sideArmed(100, 100 + P.SIDE)); assert.ok(P.sideArmed(100, 100 - P.SIDE - 5));
});
t("releaseAction: below stage 1 nothing; stage 1 picks a chip / opens the picker / ignores the current view; stage 2 refreshes", () => {
  assert.deepStrictEqual(P.releaseAction(0, "", "built"), { type: "none" }); assert.deepStrictEqual(P.releaseAction(0, "news", "built"), { type: "none" });
  assert.deepStrictEqual(P.releaseAction(1, "", "built"), { type: "picker" });
  assert.deepStrictEqual(P.releaseAction(1, "news", "built"), { type: "go", id: "news" });
  assert.deepStrictEqual(P.releaseAction(1, "built", "built"), { type: "none" });
  assert.deepStrictEqual(P.releaseAction(2, "news", "built"), { type: "refresh" }); assert.deepStrictEqual(P.releaseAction(2, "", "papers"), { type: "refresh" });
});
t("labels: KO and EN for every stage, with the chip name slot", () => {
  for (const l of ["ko", "en"]) for (const k of ["s0", "s1", "side", "open", "here", "s2"]) assert.ok(P.T[l][k], l + "." + k);
  assert.ok(P.T.ko.open.includes("{x}") && P.T.en.open.includes("{x}")); assert.ok(P.T.ko.s1.includes("뷰 전환") && P.T.ko.s2.includes("새로고침"));
});
t("DOM part: touch only, one finger, top-of-page and overlay guards, reduced motion, haptics, reload, link click for navigation", () => {
  const s = rd("pulldown.js");
  assert.ok(/touchstart/.test(s) && /touchmove/.test(s) && !/mousedown|wheel|mousemove/.test(s), "touch events only (mouse / desktop unchanged)");
  assert.ok(/touches\.length !== 1/.test(s) && /OpenPickBack/.test(s) && /NavSwitch/.test(s) && /overflowY === "hidden"/.test(s) && /is-detail/.test(s), "guards");
  assert.ok(/scrollTop > 0/.test(s) && /pageYOffset/.test(s), "only from the very top");
  assert.ok(/prefers-reduced-motion/.test(s) && /navigator\.vibrate|\.vibrate\(/.test(s) && /location\.reload\(\)/.test(s) && /a\.click\(\)/.test(s) && /NavSwitch\.open\(false\)/.test(s));
  assert.ok(/menuWasOpen/.test(s), "a touch that only dismissed the switcher menu does not start a pull");
  assert.ok(/NavSwitch\.items\(/.test(s), "the chips are the switcher's own entries");
});
t("app.css switches the native pull-to-refresh off on touch screens; pulldown.js is loaded by all five pages after nav-switch.js, with a version", () => {
  assert.ok(/@media \(pointer: coarse\) \{ html, body \{ overscroll-behavior-y: contain; \} \}/.test(rd("app.css")));
  for (const [f, pre] of [["index.html", ""], ["built/index.html", "/"], ["papers/index.html", "/"], ["news/index.html", "/"], ["all/index.html", "/"]]) {
    const h = rd(f), a = h.indexOf(pre + "nav-switch.js?v="), b = h.indexOf(pre + "pulldown.js?v=4");
    assert.ok(a > 0 && b > a, f + ": pulldown.js after nav-switch.js"); assert.ok(h.indexOf('id="brandSw"') > 0, f + ": has the switcher");
  }
});
// ---- NB-615: the pull-down inside detail views ----
t("releaseAction in a detail: the chip of the current section leads back to its list, other chips navigate, no pick opens the picker", () => {
  assert.deepStrictEqual(P.releaseAction(1, "built", "built", true), { type: "go", id: "built" });
  assert.deepStrictEqual(P.releaseAction(1, "built", "built", false), { type: "none" });
  assert.deepStrictEqual(P.releaseAction(1, "news", "papers", true), { type: "go", id: "news" });
  assert.deepStrictEqual(P.releaseAction(1, "", "news", true), { type: "picker" });
  assert.deepStrictEqual(P.releaseAction(0, "news", "papers", true), { type: "none" });
  assert.deepStrictEqual(P.releaseAction(2, "", "all", true), { type: "refresh" });
});
t("labels: the list-return hint exists in KO and EN with the section slot; UP is below the lock distance", () => {
  for (const l of ["ko", "en"]) assert.ok(P.T[l].list && P.T[l].list.includes("{x}"), l);
  assert.ok(P.UP > 0 && P.UP < P.LOCK);
});
t("detail layers: Built page, News magazine, All modal / News magazine, Papers sheet are recognised; the detail alone may be open, other overlays still block", () => {
  const s = rd("pulldown.js");
  for (const k of ['"nwModal"', '"alMd"', '".pp-ovl.in"', '"is-detail"', 'kind: "news"', 'kind: "all"', 'kind: "papers"', 'kind: "built"', 'data-feed") === "news"', 'data-page") === "all"', 'data-page") === "recap"']) assert.ok(s.includes(k), k);
  assert.ok(/own: "detail"/.test(s) && /own: "ovl"/.test(s), "back-stack ids of the details that own an entry (All, Papers)");
  assert.ok(/B\.top\(\) !== L\.own/.test(s) && /depth > allowed/.test(s), "a sheet on top of the detail's own back entry blocks");
  assert.ok(/L\.el\.contains\(ds\[i\]\)/.test(s), "only the detail's own aria-modal dialog is ignored");
  assert.ok(/classList\.contains\("zoomed"\)/.test(s), "a zoomed Papers figure pans itself");
  assert.ok(/"lb-open"/.test(s) && /OPMake/.test(s), "viewer / Make still block");
});
t("detail scrolling: the layer's own scrollers must be at top (the page behind a fixed layer is ignored); Built's page scroll counts; reversal after an upward move ends the touch", () => {
  const s = rd("pulldown.js");
  assert.ok(/var stop = L && L\.el \? L\.el : null/.test(s) && /if \(el === stop\) return true/.test(s) && /return !stop/.test(s), "atTop stops at the layer");
  assert.ok(/if \(!stop\) \{[\s\S]*scrollTop[\s\S]*pageYOffset/.test(s), "page scroll checked when the page itself is the detail");
  assert.ok(/dy < -UP/.test(s), "upward-first / reversed touch is dropped for good");
  assert.ok(/g\.det/.test(s) && /L\.el !== g\.det\.el/.test(s), "the layer under the pull must stay the same");
});
t("detail pull: stage 2 reloads the current URL (no URL rewrite, so #p= / #n= stays); stage 1 navigates by a link click; nothing registers on the back stack", () => {
  const s = rd("pulldown.js");
  assert.ok(/root\.location\.reload\(\)/.test(s) && !/location\.(href|assign|replace)\s*=|pushState|replaceState/.test(s.replace(/\/\*[\s\S]*?\*\//, "")), "no URL / history writes");
  assert.ok(!/OpenPickBack\.(open|adopt|closed)/.test(s), "the pull never touches the back stack");
});
t("the detail layers sit under the pull panel (z-index) and the switcher menu floats above them", () => {
  const z = (f, re) => Number((rd(f).match(re) || [])[1]);
  const panel = Number((rd("pulldown.js").match(/\.pd-panel\{[^}]*z-index:(\d+)/) || [])[1]);
  assert.ok(panel >= 9000);
  assert.ok(z("news.css", /\.nw-modal, \.nw-search \{[^}]*z-index: (\d+)/) < panel && z("all.css", /\.al-md \{[^}]*z-index: (\d+)/) < panel && z("papers/papers.css", /\.pp-ovl \{[^}]*z-index: (\d+)/) < panel);
  const menu = z("app.css", /\.bs-menu \{[^}]*z-index: (\d+)/);
  for (const d of [z("news.css", /\.nw-modal, \.nw-search \{[^}]*z-index: (\d+)/), z("all.css", /\.al-md \{[^}]*z-index: (\d+)/), z("papers/papers.css", /\.pp-ovl \{[^}]*z-index: (\d+)/)]) assert.ok(menu > d);
});
t("backstack.top() and the switcher's fallback placement exist", () => {
  assert.ok(/top: function \(\)/.test(rd("backstack.js")) && /var gone = /.test(rd("nav-switch.js")));
});
console.log("pulldown: " + n + " passed");
