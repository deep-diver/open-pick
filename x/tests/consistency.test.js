// node x/tests/consistency.test.js
// NB-601: the three views (Built /, Papers /papers/, News /news/) share one vocabulary, one empty-state rule, one toast length, one number format.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const X = path.join(__dirname, "..");
const rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");
const code = (s) => s.split("\n").filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l)).join("\n"); // drop comment-only lines
const APP = rd("app.js"), PAP = rd("papers", "papers.js"), NEWS = rd("news.js");
const N = require("../news.js"), SUI = require("../sync-ui.js");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };

// ---- News: several status buckets at once ----
const mk = (id, theme) => ({ id: String(id), theme: theme || "모델·제품 발표", metrics: { likes: 10, bookmarks: 1, reposts: 0 } });
const POSTS = [mk(1), mk(2), mk(3), mk(4), mk(5)];
const S = { liked: { 1: 1, 3: 1 }, saved: { 2: 1, 3: 1 }, hidden: { 5: 1 } }; // 1 liked, 2 saved, 3 liked+saved, 4 nothing, 5 hidden
const ids = (marks) => N.filterPosts(POSTS, { marks }, S).map((p) => p.id).join(",");
t("news multi-select: [] is the default view (hidden left out)", () => assert.strictEqual(ids([]), "1,2,3,4"));
t("news multi-select: liked + saved is the union, never the hidden post", () => { assert.strictEqual(ids(["liked", "saved"]), "1,2,3"); assert.strictEqual(ids(["liked"]), "1,3"); assert.strictEqual(ids(["saved"]), "2,3"); });
t("news multi-select: unseen + liked; hidden alone; hidden + unseen", () => { assert.strictEqual(ids(["unseen", "liked"]), "1,3,4"); assert.strictEqual(ids(["hidden"]), "5"); assert.strictEqual(ids(["unseen", "hidden"]), "4,5"); });
t("news multi-select: all four buckets show everything; the old single 'mark' string still works", () => { assert.strictEqual(ids(N.MARKS), "1,2,3,4,5"); assert.strictEqual(N.filterPosts(POSTS, { mark: "saved" }, S).map((p) => p.id).join(","), "2,3"); });
t("news multi-select: toggling adds / removes in canonical order, unknown keys are dropped", () => {
  assert.deepStrictEqual(N.toggleMarkSel([], "saved"), ["saved"]);
  assert.deepStrictEqual(N.toggleMarkSel(["saved"], "liked"), ["liked", "saved"]);
  assert.deepStrictEqual(N.toggleMarkSel(["liked", "saved"], "liked"), ["saved"]);
  assert.deepStrictEqual(N.parseMarks("liked,nope,hidden"), ["liked", "hidden"]);
  assert.deepStrictEqual(N.parseMarks(undefined), []);
});
t("news multi-select: the dock toggles a set, the reset x shows for any non-empty set, state is saved as marks", () => {
  assert.ok(NEWS.includes("st.marks = toggleMarkSel(st.marks, b.getAttribute(\"data-nw-dmark\"));") && NEWS.includes("rs.hidden = !st.marks.length;"));
  assert.ok(NEWS.includes("on = st.marks.indexOf(k) >= 0"));
  assert.ok(NEWS.includes("marks: st.marks.slice()") && NEWS.includes("parseMarks(u.marks !== undefined ? u.marks : u.mark)"), "persisted as a list, old single value migrates");
  assert.ok(!/\bst\.mark\b/.test(NEWS), "no single-value st.mark left");
});
t("news: hidden is neutral grey (like Built and Papers), not amber", () => {
  const css = rd("news.css");
  assert.ok(css.includes(".nw-a.h.on{color:var(--ink);background:rgba(160,166,186,.26)}") && !/\.nw-a\.h\.on\{[^}]*ffd27a/.test(css));
  assert.ok(/\.nw-act\.h\.on \{[^}]*#a0a6ba/.test(css));
});

// ---- Papers: the dock search tooltip reads real text ----
t("papers dock search tooltip: no undefined, 'Search (/)' / '검색 (/)'", () => {
  assert.ok(!PAP.includes('data-tip="${esc(t.findTitle + " · " + t.kbd)}"'), "the old key lookup (undefined in the dock) is gone");
  assert.ok(PAP.includes('data-tip="${esc(CH().fd.find + " (/)")}"'), "dock search reads CHROME_I18N.*.fd.find");
  assert.ok(/fd: \{\s*find: "검색"/.test(PAP) && /fd: \{\s*find: "Search"/.test(PAP), "fd.find exists in both languages");
  assert.ok(PAP.includes('db.title = t.find + " (/)"'), "native title matches");
});

// ---- one vocabulary ----
const KO_BAN = ["노관심", "공감", "담기", "버리기", "버린 논문", "담은 논문", "저장함", "건너뜀", "숨기기", "X ↔ Papers"];
const EN_BAN = ["Saved box", "Dismiss", '"Skip:', '"Skip"', "Remove save", "Back to default view", '"Clear filter"'];
t("terminology: no stale KO / EN action words in any of the three views", () => {
  for (const [name, src] of [["app.js", APP], ["papers.js", PAP], ["news.js", NEWS]]) {
    const c = code(src);
    for (const w of KO_BAN) assert.ok(!c.includes(w), name + " still has " + w);
    for (const w of EN_BAN) assert.ok(!c.includes(w), name + " still has " + w);
    assert.ok(!/saved: "저장"/.test(c) && !/chipSaved: "저장"/.test(c), name + ": the bookmark bucket is 북마크, not 저장");
  }
});
t("terminology KO: 안 본 것 / 관심 / 북마크 / 숨김 as dock labels, buttons and reset tip", () => {
  assert.ok(APP.includes('chipUnseen: "안 본 것", chipLiked: "관심", chipSaved: "북마크", chipHidden: "숨김"'));
  assert.ok(PAP.includes('fLbl: { unseen: "안 본 것", liked: "관심", saved: "북마크", hidden: "숨김" }'));
  assert.ok(NEWS.includes('marks: { "": "전체", unseen: "안 본 것", liked: "관심", saved: "북마크", hidden: "숨김" }'));
  assert.ok(APP.includes('like: "관심", bookmark: "북마크", nope: "숨김"') && APP.includes('saveBtn: "북마크", hideBtn: "숨김"') && APP.includes('triSave: "북마크", triSkip: "숨김"'));
  assert.ok(PAP.includes('like: "관심", save: "북마크", saveOn: "북마크됨", hide: "숨김"'));
  assert.ok(NEWS.includes('tLike: "관심", tSave: "북마크", tHide: "숨김"') && NEWS.includes('like: "관심", save: "북마크", hide: "숨김"'));
  assert.ok(NEWS.includes('reset: "기본 보기로"') && PAP.includes('fltReset: "기본 보기로"') && APP.includes('fltReset: "기본 보기로"'));
});
t("terminology EN: Unseen / Liked / Saved / Hidden buckets, Like / Save / Hide buttons, 'Back to default' reset tip", () => {
  assert.ok(APP.includes('chipUnseen: "Unseen", chipLiked: "Liked", chipSaved: "Saved", chipHidden: "Hidden"'));
  assert.ok(PAP.includes('fLbl: { unseen: "Unseen", liked: "Liked", saved: "Saved", hidden: "Hidden" }'));
  assert.ok(NEWS.includes('marks: { "": "All", unseen: "Unseen", liked: "Liked", saved: "Saved", hidden: "Hidden" }'));
  assert.ok(APP.includes('like: "Like", bookmark: "Save", nope: "Hide"') && APP.includes('triSave: "Save", triSkip: "Hide"'));
  assert.ok(PAP.includes('like: "Like", save: "Save", saveOn: "Saved", hide: "Hide", hideOn: "Unhide"'));
  assert.ok(NEWS.includes('tLike: "Like", tSave: "Save", tHide: "Hide"'));
  assert.ok(NEWS.includes('reset: "Back to default"') && PAP.includes('fltReset: "Back to default"') && APP.includes('fltReset: "Back to default"'));
});
t("terminology: dock tooltips and toasts share one phrasing in all three views", () => {
  assert.ok(APP.includes('liked: "관심: 관심 표시한 글만 보기", saved: "북마크: 북마크한 글만 보기", hidden: "숨김: 숨긴 글과, 도착 후 24시간이 지나 자동으로 보관된 안 본 글"'));
  assert.ok(PAP.includes('liked: "관심: 관심 표시한 논문만 보기", saved: "북마크: 북마크한 논문만 보기", hidden: "숨김: 숨긴 논문과, 도착 후 24시간이 지나 자동으로 보관된 안 본 논문"'));
  assert.ok(NEWS.includes('liked: "관심: 관심 표시한 소식만 보기", saved: "북마크: 북마크한 소식만 보기", hidden: "숨김: 숨긴 소식과, 도착 후 24시간이 지나 자동으로 보관된 안 본 소식"'));
  assert.ok(APP.includes('toastSaved: "북마크했어", toastHidden: "숨겼어"') && PAP.includes('toastSaved: "북마크했어"') && PAP.includes('toastHidden: "숨겼어"') && NEWS.includes('hideToast: "숨겼어"'));
  assert.ok(APP.includes('undo: "되돌리기"') && PAP.includes('undo: "되돌리기"') && NEWS.includes('undoT: "되돌리기"'));
});
t("stale guide copy: Built has no 'Saved box'; Papers names Built · Papers · News; News mobile note has no Space / hover", () => {
  assert.ok(!APP.includes("저장함") && !APP.includes("Saved box"));
  assert.ok(PAP.includes('sw: "Built · Papers · News 전환은 여기서"') && PAP.includes('sw: "Switch between Built, Papers and News here"'));
  assert.ok(NEWS.includes("o.mobile ? G.autoM : G.auto"));
  const m = NEWS.match(/autoM: "([^"]+)"/g); assert.strictEqual(m.length, 2);
  for (const s of m) assert.ok(!/Space|hover|마우스/.test(s), s);
  assert.ok(NEWS.includes("(여러 개 가능)") && NEWS.includes("(pick several)"), "News ? guide says several can be picked");
});

// ---- empty state: left filter on the desktop rail, filter below on the bottom dock ----
t("empty state: the desktop rail says 왼쪽 필터 / left filter, bottom-dock viewports keep 아래 필터 / filter below (all 3 views)", () => {
  const KO_R = "왼쪽 필터에서 다른 상태를 켜거나 꺼 봐. 아니면 기본 보기로 돌아갈 수도 있어.", KO_B = "아래 필터에서 다른 상태를 켜거나 꺼 봐. 아니면 기본 보기로 돌아갈 수도 있어.";
  const EN_R = "Toggle another status in the left filter, or jump back to the default view.", EN_B = "Turn other statuses on or off in the filter below, or go back to the default view.";
  for (const [name, src] of [["app.js", APP], ["papers.js", PAP], ["news.js", NEWS]]) for (const s of [KO_R, KO_B, EN_R, EN_B]) assert.ok(src.includes(s), name + ": " + s.slice(0, 20));
  assert.ok(APP.includes("railOn() ? L.fltEmptyPRail : L.fltEmptyP"));
  assert.ok(PAP.includes("railOn() ? t.fePRail : t.feP"));
  assert.ok(NEWS.includes("railOn() ? t.emptyPRail : t.emptyP"));
  for (const [name, src] of [["app.js", APP], ["papers.js", PAP], ["news.js", NEWS]]) assert.ok(src.includes("(min-width: 1180px) and (not (any-pointer: coarse))"), name + " rail rule is the 1180px mouse rule");
});

// ---- chrome parity ----
t("toasts: 4000 ms with Undo, 2400 ms without, in all three views", () => {
  assert.ok(APP.includes("toastTimer = setTimeout(hideToast, undo ? (ms || 4000) : 2400);"));
  assert.ok(PAP.includes("toastT = setTimeout(hideToast, undo ? 4000 : 2400);"));
  assert.ok(NEWS.includes("toastT = setTimeout(hideUndo, 4000);"), "News only toasts with Undo (hide); other marks use the host toast");
});
t("papers counts use uppercase K / M / B like Built and News", () => {
  const a = PAP.indexOf("const fmtN = "), b = PAP.indexOf("function fmtDate");
  assert.ok(a > 0 && b > a);
  const fmtN = new Function(PAP.slice(a, b) + "; return fmtN;")();
  const cases = [[0, "0"], [999, "999"], [1000, "1K"], [1050, "1.1K"], [8679, "8.7K"], [21871, "21.9K"], [999950, "1M"], [1250000, "1.3M"], [1230000000, "1.2B"]];
  for (const [v, w] of cases) assert.strictEqual(fmtN(v), w, String(v));
  for (const v of [12, 1500, 88357, 1e6, 5e9]) assert.strictEqual(fmtN(v), N.fmtCompact(v), "same as News fmtCompact for " + v);
});
t("sync dialog: says Built and Papers marks sync, News marks stay on this device (KO + EN, same keys)", () => {
  assert.ok(/이 기기에만/.test(SUI.STR.ko.syNews) && /Built/.test(SUI.STR.ko.syNews) && /Papers/.test(SUI.STR.ko.syNews) && /News/.test(SUI.STR.ko.syNews));
  assert.ok(/News marks stay on this device/.test(SUI.STR.en.syNews) && /Built and Papers marks sync/.test(SUI.STR.en.syNews));
  for (const [lang, user] of [["ko", null], ["en", null], ["ko", { id: "u" }], ["en", { id: "u" }]]) assert.ok(SUI.modalHTML({ lang, user, status: user ? "synced" : "local" }, {}, {}, null).includes(SUI.esc(SUI.STR[lang].syNews)), lang + (user ? " signed in" : " signed out"));
});
t("built phone: the countdown + search row is gone below 1150px and the dock carries the search button on phones", () => {
  const app = rd("app.css"), make = rd("make.css");
  assert.ok(/@media \(max-width: 1149px\) \{ \.nu-row \{ display: none; \} \}/.test(app));
  assert.ok(/@media \(max-width: 600px\) \{\s*\.dock-find \{ display: flex; padding: 3px; \}/.test(make) && !/@media \(max-width: 600px\) \{ \.dock-find \{ display: none; \} \}/.test(make));
});
t("papers footer: the same site-foot (coffee / privacy / terms) as Built and News, kept clear of the floating dock, KO + EN", () => {
  const html = rd("papers", "index.html"), css = rd("papers", "papers.css");
  assert.ok(/<\/main>\s*<footer class="site-foot" id="siteFoot">/.test(html) && html.includes('href="/privacy/"') && html.includes('href="/terms/"') && html.includes("buymeacoffee.com/chansung"));
  assert.ok(css.includes("body.pp-page.pp-sdb .site-foot { padding-bottom: calc(36px + var(--dock-h, 84px) + env(safe-area-inset-bottom, 0px)); }"));
  assert.ok(PAP.includes('bmcLead: "open-pick이 유용했다면"') && PAP.includes('bmcLead: "If open-pick helps you"') && PAP.includes(".site-foot .sf-lead"));
});
t("cache busting: every changed asset bumped on every page that loads it", () => {
  const want = { "app.css": 68, "app.js": 81, "make.css": 6, "sync-ui.js": 2, "papers.css": 51, "papers.js": 57, "news.css": 20, "news.js": 24, "flags.js": 10, "nav-switch.js": 8, "all.css": 11, "all.js": 21 };
  const pages = { "index.html": ["app.css", "app.js", "make.css", "sync-ui.js"], "built/index.html": ["app.css", "app.js", "make.css", "sync-ui.js"], "news/index.html": ["app.css", "app.js", "make.css", "sync-ui.js", "news.css", "news.js"], "papers/index.html": ["app.css", "make.css", "sync-ui.js", "papers.css", "papers.js", "flags.js", "nav-switch.js"], "all/index.html": ["app.css", "make.css", "sync-ui.js", "news.js", "flags.js", "nav-switch.js", "all.css", "all.js"] };
  for (const f of ["index.html", "built/index.html", "news/index.html"]) pages[f].push("flags.js", "nav-switch.js");
  for (const [f, list] of Object.entries(pages)) { const h = rd(f); for (const a of list) assert.ok(new RegExp(a.replace(".", "\\.") + "\\?v=" + want[a] + '"').test(h), f + " " + a + " v" + want[a]); }
});
t("unified view (/all/): the same vocabulary, empty state, toast lengths, number format, footer and dock tips as the three sections", () => {
  const A = require("../all.js"), ALL = rd("all.js"), html = rd("all", "index.html");
  assert.strictEqual(A.UNDO_MS, 4000); assert.strictEqual(A.TOAST_MS, 2400);
  for (const [k, ko, en] of [["like", "관심", "Like"], ["save", "북마크", "Save"], ["hide", "숨김", "Hide"], ["share", "공유", "Share"]]) assert.ok(A.I18N.ko[k] === ko && A.I18N.en[k] === en, k);
  const a = APP.indexOf("  const exact ="), b = APP.indexOf("  const hf ="), F = new Function(APP.slice(a, b) + "; return { fmtCompact };")();
  for (const v of [0, 999, 1000, 1050, 15300, 88357, 999950, 1250000, 999950000, 1230000000, null, "88357"]) assert.strictEqual(A.fmtCompact(v), F.fmtCompact(v), "same K/M/B as Built: " + v);
  assert.ok(ALL.includes('class="flt-empty glass') && /기본 보기로/.test(A.I18N.ko.reset) && A.I18N.en.reset === "Back to default");
  assert.ok(/<\/main>\s*<footer class="site-foot" id="siteFoot">/.test(html) && html.includes('href="/privacy/"') && html.includes('href="/terms/"') && html.includes("buymeacoffee.com/chansung"));
  assert.ok(ALL.includes('id="allDockTip"') || ALL.includes('"allDockTip"'));
  assert.ok((ALL.match(/data-tip="/g) || []).length >= 3, "dock buttons carry tooltips");
});
t("Built and All unhide button label: 숨김 해제 / Unhide when hidden, 숨김 / Hide when not, never banned word", () => {
  const A = require("../all.js"), ALL = rd("all.js"), NAT = rd("all-native.js");
  assert.strictEqual(A.I18N.ko.hide, "숨김");
  assert.strictEqual(A.I18N.ko.hideOn, "숨김 해제");
  assert.strictEqual(A.I18N.en.hide, "Hide");
  assert.strictEqual(A.I18N.en.hideOn, "Unhide");
  assert.ok(APP.includes("S.hidden[p.id] ? L.unhide : L.nope"), "Built carousel card uses L.unhide when hidden");
  assert.ok(NAT.includes("S.hidden[p.id] ? L.unhide : L.nope"), "All native Built card uses L.unhide when hidden");
  for (const [name, src] of [["app.js", APP], ["all.js", ALL], ["all-native.js", NAT], ["papers.js", PAP], ["news.js", NEWS]]) {
    assert.ok(!src.includes("숨기" + "기"), name + " must never contain banned word");
  }
});
t("Round 7: Hidden tooltip names the 24h auto-hide, and the Hidden filter shows a one-line note in all four views (KO/EN)", () => {
  const ALL = rd("all.js"), NAT = rd("all-native.js"), CSS = rd("app.css");
  const KO = "도착 후 24시간이 지난 안 본 글은 자동으로 여기 보관돼요. 관심·북마크한 글은 그대로 유지돼요.";
  const EN = "Unseen items older than 24h move here automatically. Liked and saved items stay.";
  for (const [name, src] of [["app.js", APP], ["news.js", NEWS], ["papers.js", PAP], ["all.js", ALL], ["all-native.js", NAT]]) {
    assert.ok(!/only (posts|stories|papers) you hid/.test(src), name + " no longer says only items you hid");
    assert.ok(!/숨긴 (글|소식|논문)만 보기/.test(src), name + " no longer says only items you hid (KO)");
    assert.ok((src.match(/자동으로 보관된 안 본/g) || []).length >= 1 && (src.match(/auto-hidden after 24h/g) || []).length >= 1, name + " Hidden tooltip mentions 24h auto-hide in KO and EN");
  }
  for (const [name, src] of [["app.js", APP], ["news.js", NEWS], ["all.js", ALL]]) {
    assert.ok(src.includes('hidNote: "' + KO + '"') && src.includes('hidNote: "' + EN + '"'), name + " note text");
    assert.ok(/syncHidNote\(/.test(src) && src.includes('el.className = "hid-note"'), name + " renders the note");
  }
  assert.ok(PAP.includes('hidNote: "' + KO + ' 최신 묶음 논문은 계속 보여요."') && PAP.includes('hidNote: "' + EN + ' The latest batch stays visible."'), "Papers note also says the latest batch stays visible");
  assert.ok(/syncHidNote\(view\)/.test(PAP) && PAP.includes('el.className = "hid-note"'), "papers renders the note");
  assert.ok(APP.includes('S.flt.includes("hidden")') && NEWS.includes('st.marks.indexOf("hidden") >= 0 &&') && PAP.includes('st.flt.includes("hidden")') && ALL.includes('ui.marks.indexOf("hidden") >= 0'), "note only while Hidden is selected");
  assert.ok(/\.hid-note \{[^}]*text-align: center/.test(CSS) && /@media \(max-width: 600px\) \{ \.hid-note/.test(CSS), "note styled, narrow-screen tweak");
  for (const src of [APP, NEWS, PAP, ALL, CSS]) assert.ok(!src.includes("숨기" + "기"), "never the banned word");
});
t("Round 8 search: labeled Clear pill inside the input, set apart from Close; Built tool grid omits 0-count tools", () => {
  const mk = rd("make.js"), pp = rd("papers", "papers.js"), al = rd("all.js"), mc = rd("make.css"), ac = rd("all.css");
  assert.ok(mk.includes('class="mk-clear" data-mk-clear hidden><span></span></button>'), "Built clear is a text pill, no x icon");
  assert.ok(mk.includes("clrB.firstElementChild.textContent = t.clear"), "Built clear label follows KO/EN");
  assert.ok(pp.includes('class="mk-clear" data-fd="clear" hidden><span></span></button>') && pp.includes("clr.firstElementChild.textContent = t.clear"), "Papers finder clear is the same text pill");
  assert.ok(al.includes('class="al-ib al-fclear"') && al.includes('"Clear" : "\uc9c0\uc6b0\uae30"'), "All search clear is a labeled pill");
  assert.ok(/\.mk-clear \{[^}]*border-radius: 999px/.test(mc) && /\.mk-head \{[^}]*gap: 18px/.test(mc), "pill style and wider gap to Close");
  assert.ok(/\.al-find \{[^}]*gap: 16px/.test(ac) && ac.includes(".al-find .al-fclear"), "All gap and pill style");
  assert.ok(mk.includes('.filter(([, c]) => c > 0).sort(') && mk.includes("const shownHits = hits.map") && mk.includes("groups.reduce((a, g) => a + g[1].length, 0)"), "0-count tools omitted from both tool grids");
  assert.ok(mk.includes('class="mk-hout"'), "hidden-posts-left-out note kept");
  assert.ok(mk.includes('clear: "\uc9c0\uc6b0\uae30"') && mk.includes('clear: "Clear"'));
});

console.log("consistency: " + n + " passed");

