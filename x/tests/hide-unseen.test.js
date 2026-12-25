// "hide all unseen" (NB-629): one sweep button per view, reusing each section's own hidden mark.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const rd = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };

const APP = rd("app.js"), NEWS = rd("news.js"), PAP = rd("papers", "papers.js"), ALL = rd("all.js");

t("every view has the sweep button with KO / EN labels", () => {
  for (const [name, src] of [["app.js", APP], ["news.js", NEWS], ["papers.js", PAP], ["all.js", ALL]]) {
    assert.ok(src.includes('huBtn: "안 본 것 모두 숨김"'), name + " KO label");
    assert.ok(src.includes('huBtn: "Hide all unseen"'), name + " EN label");
    assert.ok(src.includes('class="dk hu-btn'), name + " button");
    assert.ok(src.includes("function hideAllUnseen()"), name + " action");
  }
  assert.ok(APP.includes("huBtnHTML() + (fActive()"), "Built: button sits in the status pill");
  assert.ok(NEWS.includes("data-nw-hu") && NEWS.includes('b.hasAttribute("data-nw-hu")'), "News wiring");
  assert.ok(PAP.includes('data-sd="hu"') && PAP.includes('b.dataset.sd === "hu"'), "Papers wiring");
  assert.ok(ALL.includes('data-al="hu"') && ALL.includes('k === "hu"'), "All wiring");
});

t("unseen = no reaction yet (not liked, saved or hidden) in every view", () => {
  assert.ok(APP.includes("const huUnseen = (p) => !S.hidden[p.id] && !S.liked[p.id] && !S.saved[p.id];"));
  assert.ok(NEWS.includes("function huUnseen(p) { var m = markOf(S(), p); return !m.hidden && !m.liked && !m.saved; }"));
  assert.ok(PAP.includes("!mk.hidden[r.id] && !mk.liked[r.id] && !mk.saved[r.id]"));
  assert.ok(ALL.includes("if (!m.hidden && !m.liked && !m.saved) list.push"));
});

t("the sweep writes the existing hidden mark and persists through the existing store", () => {
  assert.ok(APP.includes("ids.forEach((id) => { S.hidden[id] = true; });\n    persist();"));
  assert.ok(NEWS.includes("ids.forEach(function (id) { s.hidden[id] = now; });\n    api.persist();"));
  assert.ok(PAP.includes("ids.forEach((id) => { mk.hidden[id] = true; });\n    marksStore();"));
  assert.ok(ALL.includes("writeMarks(store, x.src, x.id, { liked: !!M.liked[x.id], saved: !!M.saved[x.id], hidden: true }, now, Core)"));
});

t("Undo lasts about 6s and only brings back what the sweep hid", () => {
  assert.ok(APP.includes("toast(L.huDone(ids.length), true, 6000);") && APP.includes("if (huUndo) undoHideAllUnseen(); else undoGone();"));
  assert.ok(NEWS.includes("setTimeout(hideUndo, undo ? 6000 : 2400)") && NEWS.includes("if (huUndo) undoHideAllUnseen(); else undoHide("));
  assert.ok(PAP.includes("toastT = setTimeout(hideToast, 6000);"));
  assert.ok(ALL.includes("toastT = setTimeout(hideToast, 6000);"));
  assert.ok(APP.includes("huUndo.forEach((id) => { delete S.hidden[id]; });"));
});

t("empty state after a full sweep is plain and points to the Hidden filter", () => {
  assert.ok(APP.includes('doneH: "지금은 볼 게 없어"') && APP.includes("새 글이 오면 여기 뜰 거야"));
  assert.ok(NEWS.includes("huEmptyH") && NEWS.includes("cleared"));
  assert.ok(ALL.includes("huEmptyH") && ALL.includes("st.items.every(function (it) { return markOf(st.M, it).hidden; })"));
  assert.ok(PAP.includes('emAllHiddenT: "지금은 볼 논문이 없어"'));
});

t("public: not gated by flags", () => {
  for (const src of [APP, NEWS, PAP, ALL]) assert.ok(!/hu[A-Za-z]*[^\n]*Flags\.on/.test(src));
});

t("assets bumped", () => {
  for (const f of ["index.html", "built/index.html", "news/index.html"]) assert.ok(rd(f).includes("app.js?v=95") && rd(f).includes("app.css?v=70"), f);
  assert.ok(rd("news/index.html").includes("/news.js?v=34") && rd("news/index.html").includes("/news.css?v=20"));
  assert.ok(rd("papers/index.html").includes("papers.js?v=64") && rd("papers/index.html").includes("papers.css?v=51"));
  assert.ok(rd("all/index.html").includes("/all.js?v=31") && rd("all/index.html").includes("/all.css?v=12"));
});

console.log("hide-unseen: " + n + " tests passed");
