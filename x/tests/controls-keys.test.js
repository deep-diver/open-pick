// node x/tests/controls-keys.test.js
// Controls Round 3: desktop one-key navigation and triage (j/k/l/s/x/o/Enter) on Built, News, Papers and All.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const S = require("../swipe.js");
let n = 0; const ok = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };
const rd = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
const ev = (key, o) => Object.assign({ key, tag: "BODY" }, o || {});
const on = { active: true };

ok("j / k move next / previous, lowercase only", () => {
  assert.strictEqual(S.keyAction(ev("j"), on), "next");
  assert.strictEqual(S.keyAction(ev("k"), on), "prev");
  assert.strictEqual(S.keyAction(ev("J", { shiftKey: true }), on), "");
  assert.strictEqual(S.keyAction(ev("K", { shiftKey: true }), on), "");
});
ok("l / s / x triage, o and Enter open", () => {
  assert.strictEqual(S.keyAction(ev("l"), on), "like");
  assert.strictEqual(S.keyAction(ev("s"), on), "save");
  assert.strictEqual(S.keyAction(ev("x"), on), "hide");
  assert.strictEqual(S.keyAction(ev("o"), on), "open");
  assert.strictEqual(S.keyAction(ev("Enter"), on), "open");
  assert.strictEqual(S.keyAction(ev("l", { repeat: true }), on), "", "holding l does not flip the mark repeatedly");
});
ok("Enter on a focused button or link keeps its native action", () => {
  assert.strictEqual(S.keyAction(ev("Enter", { tag: "BUTTON", onControl: true }), on), "");
  assert.strictEqual(S.keyAction(ev("Enter", { tag: "A", onControl: true }), on), "");
  assert.strictEqual(S.keyAction(ev("Enter", { shiftKey: true }), on), "");
  assert.strictEqual(S.keyAction(ev("o", { tag: "BUTTON", onControl: true }), on), "open");
});
ok("input focus guards", () => {
  for (const tag of ["INPUT", "TEXTAREA", "SELECT"]) assert.strictEqual(S.keyAction(ev("j", { tag }), on), "", tag);
  assert.strictEqual(S.keyAction(ev("x", { editable: true }), on), "");
  assert.strictEqual(S.keyAction(ev("l", { isComposing: true }), on), "");
});
ok("modifier guards: ctrl / meta / alt never trigger", () => {
  for (const m of ["ctrlKey", "metaKey", "altKey"]) for (const k of ["j", "k", "l", "s", "x", "o"]) assert.strictEqual(S.keyAction(ev(k, { [m]: true }), on), "", m + " " + k);
});
ok("inactive contexts (detail, modal, search, guide, board) ignore the keys", () => {
  for (const k of ["j", "l", "x", "o", "Enter"]) assert.strictEqual(S.keyAction(ev(k), { active: false }), "");
  assert.strictEqual(S.keyAction(ev("j"), null), "");
});
ok("News multi-story slides: j/k still move, l/s/x/o/Enter do nothing", () => {
  const multi = { active: true, multi: true };
  assert.strictEqual(S.keyAction(ev("j"), multi), "next");
  assert.strictEqual(S.keyAction(ev("k"), multi), "prev");
  for (const k of ["l", "s", "x", "o", "Enter"]) assert.strictEqual(S.keyAction(ev(k), multi), "", k);
});
ok("existing keys are not claimed", () => {
  for (const k of ["ArrowLeft", "ArrowRight", " ", "/", "Escape", "?", "p", "1", "Tab"]) assert.strictEqual(S.keyAction(ev(k), on), "", k);
});
ok("all four views bind the keys with their own guards", () => {
  const app = rd("app.js"), news = rd("news.js"), papers = rd("papers", "papers.js"), all = rd("all.js");
  assert.ok(app.includes("OPSwipe.bindKeys") && app.includes('ui.mode === "carousel"') && app.includes("toggleLike()"));
  assert.ok(news.includes("OPSwipe.bindKeys") && news.includes("multi: !!(sl && sl.posts.length > 1)") && news.includes("sl.posts.length !== 1"));
  assert.ok(papers.includes("OPSwipe.bindKeys") && papers.includes('if (a === "open") return;') && papers.includes("markPaper(id, a"));
  assert.ok(all.includes("OPSwipe.bindKeys") && all.includes('multi: !!(sl && sl.kind === "news" && sl.items.length > 1)') && all.includes("mark(key, a, null)"));
  for (const f of ["index.html", "built/index.html", "news/index.html", "papers/index.html", "all/index.html"]) assert.ok(/swipe\.js\?v=7/.test(rd(f)), f);
});
ok("banned Korean word stays absent", () => {
  for (const f of ["swipe.js", "app.js", "news.js", "all.js", "papers/papers.js"]) assert.ok(!rd(f).includes("\uC228\uAE30\uAE30"), f);
});
ok("z / u trigger undo only when canUndo is true (even when carousel is empty or multi-story)", () => {
  assert.strictEqual(S.keyAction(ev("z"), { active: true, canUndo: false }), "");
  assert.strictEqual(S.keyAction(ev("u"), { active: true }), "");
  assert.strictEqual(S.keyAction(ev("z"), { active: true, canUndo: true }), "undo");
  assert.strictEqual(S.keyAction(ev("u"), { active: true, canUndo: true }), "undo");
  assert.strictEqual(S.keyAction(ev("z"), { active: false, canUndo: true }), "undo", "works after hiding the last item or hide-all-unseen");
  assert.strictEqual(S.keyAction(ev("u"), { active: true, multi: true, canUndo: true }), "undo");
  assert.strictEqual(S.keyAction(ev("z", { repeat: true }), { active: true, canUndo: true }), "");
  assert.strictEqual(S.keyAction(ev("z", { ctrlKey: true }), { active: true, canUndo: true }), "");
  assert.strictEqual(S.keyAction(ev("z", { tag: "INPUT" }), { active: true, canUndo: true }), "");
  assert.strictEqual(S.keyAction(ev("u", { isComposing: true }), { active: true, canUndo: true }), "");
});
ok("Built detail closes synchronously on single Escape and all 4 views wire z/u undo", () => {
  const app = rd("app.js");
  const closeBody = app.slice(app.indexOf("function closeDetail"), app.indexOf("function closeDetail") + 750);
  assert.ok(closeBody.includes('ui.openId = "";') && !closeBody.includes("if (ui.pushed) { ui.pushed = false; Back.back(); return; }"), "closeDetail must not return early before clearing ui.openId");
  assert.ok(app.includes('if (e.key === "Escape") { e.preventDefault(); closeDetail(); }'), "Escape prevents default and closes detail");
  for (const f of ["app.js", "news.js", "papers/papers.js", "all.js"]) {
    const s = rd(f);
    assert.ok(s.includes("canUndo:") && s.includes('a === "undo"'), f + " wires z/u undo");
  }
});
ok("detail context: j/k/l/s/x work inside open detail, o/Enter stay ignored, multi flag does not block detail triage", () => {
  const det = { active: false, detail: true, multi: true };
  assert.strictEqual(S.keyAction(ev("j"), det), "next");
  assert.strictEqual(S.keyAction(ev("k"), det), "prev");
  assert.strictEqual(S.keyAction(ev("l"), det), "like");
  assert.strictEqual(S.keyAction(ev("s"), det), "save");
  assert.strictEqual(S.keyAction(ev("x"), det), "hide");
  assert.strictEqual(S.keyAction(ev("o"), det), "");
  assert.strictEqual(S.keyAction(ev("Enter"), det), "");
  assert.strictEqual(S.keyAction(ev("l", { repeat: true }), det), "");
  assert.strictEqual(S.keyAction(ev("j", { metaKey: true }), det), "");
  assert.strictEqual(S.keyAction(ev("x", { tag: "INPUT" }), det), "");
});
ok("Built, News, and All wire detail keyboard navigation + triage + hide undo", () => {
  const app = rd("app.js"), news = rd("news.js"), all = rd("all.js");
  assert.ok(app.includes("detail: free && !!ui.openId") && app.includes('car.lastGone = ui.openId'), "Built detail keys + hide undo");
  assert.ok(news.includes("detail: free && !!st.openId") && news.includes('if (kind === "hidden" && on) showUndo(p.id)'), "News detail keys + hide undo");
  assert.ok(all.includes("detail: free && !!st.openKey") && all.includes("stepDetail(1)"), "All detail keys");
});
ok("? help overlays mention desktop keyboard shortcuts in KO/EN while keeping mobile copy touch-focused", () => {
  const app = rd("app.js"), news = rd("news.js"), papers = rd("papers", "papers.js"), all = rd("all.js");
  for (const [name, s] of [["app.js", app], ["news.js", news], ["papers.js", papers], ["all.js", all]]) {
    assert.ok(s.includes("j/k") && s.includes("l/s/x") && s.includes("z 되돌리기") && s.includes("z undo"), name + " has KO+EN desktop shortcut hints");
    assert.ok(!s.includes("숨기기"), name + " has no banned Korean word");
  }
  assert.ok(app.includes("mobile ? G.media : G.mediaD"), "Built keeps mobile media copy clean");
  assert.ok(news.includes("o.mobile ? G.autoM : G.auto") && news.split("\n").filter((l) => l.includes("autoM:")).every((l) => !l.includes("l/s/x")), "News keeps autoM touch-focused");
  assert.ok(papers.includes("mobile ? G.acts : G.actsD"), "Papers keeps mobile acts copy clean");
  assert.ok(all.includes("mobile ? G.car : G.carD"), "All keeps mobile car copy clean");
});
console.log("controls-keys: " + n + " checks ok");
