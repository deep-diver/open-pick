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
  for (const f of ["index.html", "built/index.html", "news/index.html", "papers/index.html", "all/index.html"]) assert.ok(/swipe\.js\?v=3/.test(rd(f)), f);
});
ok("banned Korean word stays absent", () => {
  for (const f of ["swipe.js", "app.js", "news.js", "all.js", "papers/papers.js"]) assert.ok(!rd(f).includes("\uC228\uAE30\uAE30"), f);
});
console.log("controls-keys: " + n + " checks ok");
