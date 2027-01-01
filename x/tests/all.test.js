// node x/tests/all.test.js
// NB-603: the preview-gated Unified View (/all/) — News, Built and Papers in one stream, marks shared with each section.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const X = path.join(__dirname, "..");
const rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");
const A = require("../all.js"), Core = require("../sync-core.js"), Flags = require("../flags.js"), N = require("../nav-switch.js");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };
const mem = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; }, _m: m }; };
const J = (s, k) => JSON.parse(s.getItem(k));
const NOW = Date.parse("2026-12-13T00:00:00Z"), D = 864e5;
const iso = (daysAgo) => new Date(NOW - daysAgo * D).toISOString();
const xRow = (id, o) => Object.assign({ id, posted_at: iso(1), title_ko: "제목 " + id, title_en: "Title " + id, gist_ko: "요약", gist_en: "gist", why_ko: "왜", why_en: "why", author_name: "Author " + id, author_handle: "h" + id, url: "https://x.com/h/status/" + id, score: 10, media: [] }, o);
const pRow = (id, o) => Object.assign({ id, title: "Paper " + id, hf_daily_date: iso(1).slice(0, 10), traction: 5, authors: ["Kim", "Lee"], axes: ["eval-methodology"], summary: { ko: "논문 요약", en: "paper summary" }, poster: { oneliner: { ko: "한 줄", en: "one line" } }, links: { arxiv: "https://arxiv.org/abs/" + id } }, o);
const DATA = {
  news: [xRow("n1", { score: 900, title_en: "OpenAI launches GPT model" }), xRow("n2", { score: 50 })],
  built: [xRow("b1", { score: 90000, title_en: "Nano Banana pixel game" }), xRow("b2", { score: 20000 }), xRow("b3", { score: 5000, posted_at: iso(9) })],
  papers: [pRow("2612.00001", { traction: 40 }), pRow("2612.00002", { traction: 2, title: "Recursive self improvement agents" })]
};
const items = A.normalizeAll(DATA);

t("NB-611: /all/ is public: open for every visitor; All in KO and EN", () => {
  const f = Flags.REGISTRY.unifiedFeed; assert.ok(f && f.stage === "public" && f.ko === "All" && f.en === "All" && f.desc_ko && f.desc_en);
  assert.strictEqual(A.FLAG, "unifiedFeed");
  Flags._reset(); Flags.init(""); assert.strictEqual(A.allowed(Flags), true, "visitor");
  Flags.setMaster(true); assert.strictEqual(A.allowed(Flags), true, "master only");
  Flags.setAdmin(true, "u1"); assert.strictEqual(A.allowed(Flags), true, "admin + master");
  Flags.setFlag("unifiedFeed", false); assert.strictEqual(A.allowed(Flags), true, "public: the per-flag switch does not hide it");
  Flags._reset(); assert.strictEqual(A.allowed(null), false); assert.strictEqual(A.allowed({ on() { throw new Error("x"); } }), false);
});
t("NB-611: switcher: All appears on every section for everyone, links /all/, no Preview tag", () => {
  for (const sec of ["x", "built", "papers", "news", "all"]) {
    const l = N.items(sec, "ko", () => true), a = l.find((i) => i.id === "all");
    assert.ok(a && a.href === "/all/" && a.label === "All" && !a.preview && a.previewLabel === "");
    assert.strictEqual(N.items(sec, "en", () => true).find((i) => i.id === "all").label, "All");
    assert.ok(N.items(sec, "ko", (n) => n !== "unifiedFeed").some((i) => i.id === "all"), "listed even when the flag is off");
  }
  assert.strictEqual(N.items("all", "ko", () => true).find((i) => i.active).id, "all");
});
t("data: the same three dataset URLs the sections load", () => {
  assert.strictEqual(A.REPO, "https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/");
  assert.deepStrictEqual(A.DATA, { built: A.REPO + "posts.jsonl", news: A.REPO + "news/posts.jsonl", papers: A.REPO + "papers/papers.jsonl" });
  assert.deepStrictEqual(A.SOURCES, ["news", "built", "papers"]);
  assert.ok(rd("feed.js").includes('"news/posts.jsonl"') && rd("papers", "papers.js").includes("papers/papers.jsonl"));
});
t("normalize: one card model for all three sources (key, ts, engagement, bilingual text, search haystack)", () => {
  assert.strictEqual(items.length, 7);
  for (const it of items) { assert.ok(it.key === it.src + ":" + it.id && it.ts > 0 && typeof it.eng === "number" && it.title.ko && it.title.en && typeof it.hay === "string", it.key); }
  const p = items.find((i) => i.key === "papers:2612.00001");
  assert.strictEqual(p.ts, Date.parse(DATA.papers[0].hf_daily_date), "papers date = the HF daily date it surfaced");
  assert.strictEqual(p.eng, 40); assert.strictEqual(p.author, "Kim +1"); assert.deepStrictEqual(p.axes, ["eval-methodology"]);
  assert.strictEqual(p.why.en, "one line");
  const b = items.find((i) => i.key === "built:b1"); assert.strictEqual(b.eng, 90000); assert.strictEqual(b.author, "Author b1");
  assert.deepStrictEqual(A.parseJSONL('{"id":"a"}\n\nnot json\n{"id":"b"}\n').map((r) => r.id), ["a", "b"]);
});
t("trending: engagement is ranked inside each source, so 90K-like X posts can't bury a top paper", () => {
  const P = A.percentiles(items);
  assert.strictEqual(P["built:b1"], 1); assert.strictEqual(P["papers:2612.00001"], 1); assert.strictEqual(P["news:n1"], 1);
  assert.strictEqual(P["papers:2612.00002"], 0); assert.strictEqual(P["built:b2"], 0.5);
  const tie = A.percentiles([{ key: "a", src: "s", eng: 1 }, { key: "b", src: "s", eng: 1 }, { key: "c", src: "s", eng: 3 }]); assert.deepStrictEqual(tie, { a: 0.25, b: 0.25, c: 1 });
  const top = A.sortItems(items, "trend", NOW).slice(0, 3).map((i) => i.key).sort();
  assert.deepStrictEqual(top, ["built:b1", "news:n1", "papers:2612.00001"], "the top of each source leads together");
  assert.ok(A.trendScore({ ts: NOW }, 0.5, NOW) > A.trendScore({ ts: NOW - 20 * D }, 0.5, NOW), "fresher wins at equal rank");
  assert.ok(A.trendScore({ ts: NOW, weak: true }, 0.5, NOW) < A.trendScore({ ts: NOW }, 0.5, NOW), "weak signals sink");
  const latest = A.sortItems(items, "new", NOW); for (let i = 1; i < latest.length; i++) assert.ok(latest[i - 1].ts >= latest[i].ts);
  assert.strictEqual(latest[latest.length - 1].key, "built:b3");
});
t("All carousel takes turns: Built -> Paper -> News wall, each source keeps its own order, an exhausted source drops out", () => {
  const mk = (src, n) => Array.from({ length: n }, (_, i) => ({ key: src + ":" + i, src, rank: i }));
  const list = [].concat(mk("news", 5), mk("built", 9), mk("papers", 3));
  const out = A.rotate(list);
  assert.strictEqual(out.length, 17); assert.strictEqual(new Set(out.map((x) => x.key)).size, 17);
  assert.deepStrictEqual(out.slice(0, 6).map((x) => x.src), ["built", "papers", "news", "built", "papers", "news"]);
  for (const s of ["built", "papers", "news"]) { const r = out.filter((x) => x.src === s).map((x) => x.rank); assert.deepStrictEqual(r, r.slice().sort((a, b) => a - b), s + " keeps its order"); }
  assert.ok(out.slice(9).every((x) => x.src !== "papers"), "papers ran out and dropped from the turn");
  assert.deepStrictEqual(A.rotate([]), []);
  assert.strictEqual(A.AUTO_MS, 10000);
});
t("native slide renderers: all-native.js draws the real Built card, Papers mini-poster and News tile markup", () => {
  const vm = require("vm"), src = rd("all-native.js");
  assert.ok(/GENERATED: do not edit by hand/.test(src), "generated header");
  const win = { matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }) };
  const ctx = { window: win, document: { body: { dataset: {} } }, navigator: {}, localStorage: mem(), console };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  const NV = win.OpenPickAllNative; assert.ok(NV && NV.built && NV.news && NV.poster);
  for (const lang of ["ko", "en"]) {
    NV.built.set(lang, { liked: { b1: 1 }, saved: {}, hidden: {}, seen: {}, flt: [] });
    const card = NV.built.cardHTML(DATA.built[0], "");
    for (const c of ["car-card", "car-media", "car-title", "car-gist", "car-stats", "car-actions", 'data-a="like"', 'data-a="save"', 'data-a="hide"', 'data-a="share"', 'data-a="open"']) assert.ok(card.includes(c), lang + " built " + c);
    assert.ok(/class="act like on"/.test(card), "the shared like mark shows on the native card");
    const pp = NV.poster.render(DATA.papers[0], lang);
    assert.ok(pp.includes("ps-poster") && pp.includes("ps-sec"), lang + " poster");
    assert.strictEqual(NV.poster.steps(lang).length, 5);
    NV.news.set({ lang: () => lang, S: { liked: {}, saved: { n1: 1 }, hidden: {} }, visual: () => null });
    const tile = NV.news.tileInner(DATA.news[0], { rank: 1, tier: "hot", heat: 0.5, share: 1 }, "l", false, false) + NV.news.actsHTML(DATA.news[0]);
    for (const c of ["nw-h", "nw-ft", "nw-acts3", 'data-nw-act="liked"', 'data-nw-tshare="n1"']) assert.ok(tile.includes(c), lang + " news " + c);
    assert.ok(/nw-a s on/.test(tile), "the shared save mark shows on the native tile");
  }
});
t("carousel page: no source-filter bar, carousel controls, source badges link to the dedicated views", () => {
  const js = rd("all.js"), css = rd("all.css");
  assert.ok(!js.includes('data-al="src"'), "source pills are gone");
  for (const k of ['data-al="cprev"', 'data-al="cnext"', 'data-al="auto"', "aria-roledescription", "al-more"]) assert.ok(js.includes(k), k);
  assert.ok(js.includes('news: "/news/", built: "/built/", papers: "/papers/"'));
  assert.ok(/ArrowLeft|ArrowRight/.test(js) && js.includes('e.key === " "') && js.includes("pointerup"));
  assert.ok(css.includes(".al-nav") && /opacity: .3/.test(css) && css.includes(".al-car:hover .al-nav, .al-nav:focus-visible { opacity: 1; }"));
  assert.ok(A.I18N.ko.secs(10) === "10초" && A.I18N.en.secs(10) === "10s" && A.I18N.ko.more === "자세히" && A.I18N.en.more === "Details");
});
t("shared marks: each mark lands in its home section's own localStorage key + sync document", () => {
  assert.deepStrictEqual(A.HOME.built.state, "openpick-x-v1"); assert.deepStrictEqual(A.HOME.built.sync, "openpick-x-sync-v1");
  assert.deepStrictEqual(A.HOME.news.state, "openpick-news-v1"); assert.deepStrictEqual(A.HOME.news.sync, "openpick-news-sync-v1");
  assert.deepStrictEqual(A.HOME.papers.state, "openpick-papers-marks-v1"); assert.deepStrictEqual(A.HOME.papers.sync, "openpick-papers-sync-v1");
  const s = mem();
  s.setItem("openpick-x-v1", JSON.stringify({ liked: { old: true }, saved: {}, hidden: {}, seen: { b9: true }, speed: 2 }));
  assert.ok(A.applyMark(s, "built", "b1", "save", NOW, Core).on);
  assert.ok(A.applyMark(s, "news", "n1", "like", NOW, Core).on);
  assert.ok(A.applyMark(s, "papers", "2612.00001", "hide", NOW, Core).on);
  const b = J(s, "openpick-x-v1"); assert.strictEqual(b.saved.b1, true); assert.strictEqual(b.liked.old, true); assert.strictEqual(b.speed, 2, "other Built settings untouched"); assert.deepStrictEqual(b.seen, { b9: true });
  assert.strictEqual(J(s, "openpick-news-v1").liked.n1, NOW, "News keeps timestamps");
  assert.strictEqual(J(s, "openpick-papers-marks-v1").hidden["2612.00001"], true);
  for (const [k, field, id] of [["openpick-x-sync-v1", "saved", "b1"], ["openpick-news-sync-v1", "liked", "n1"], ["openpick-papers-sync-v1", "hidden", "2612.00001"]]) {
    const v = Core.project(J(s, k).doc); assert.ok(v[field][id], k + " doc carries the mark");
  }
  assert.ok(Core.project(J(s, "openpick-x-sync-v1").doc).liked.old, "a missing Built doc is seeded from the existing marks first");
  const M = A.readAllMarks(s); assert.ok(M.built.saved.b1 && M.news.liked.n1 && M.papers.hidden["2612.00001"]);
});
t("shared marks: save and hide exclude each other, toggling twice clears, and marks made in a section show here", () => {
  const s = mem();
  A.applyMark(s, "built", "b1", "save", NOW, Core);
  let r = A.applyMark(s, "built", "b1", "hide", NOW + 1, Core); assert.deepStrictEqual(r.marks, { liked: false, saved: false, hidden: true }); assert.deepStrictEqual(r.prev, { liked: false, saved: true, hidden: false });
  r = A.applyMark(s, "built", "b1", "save", NOW + 2, Core); assert.deepStrictEqual(r.marks, { liked: false, saved: true, hidden: false });
  r = A.applyMark(s, "built", "b1", "save", NOW + 3, Core); assert.strictEqual(r.on, false); assert.ok(!Core.project(J(s, "openpick-x-sync-v1").doc).saved.b1);
  s.setItem("openpick-papers-marks-v1", JSON.stringify({ liked: { "2612.00002": true }, saved: {}, hidden: {} }));
  assert.deepStrictEqual(A.markOf(A.readAllMarks(s), items.find((i) => i.id === "2612.00002")), { liked: true, saved: false, hidden: false });
  assert.strictEqual(A.applyMark(s, "built", "b1", "nope", NOW, Core), null);
});
t("filters: source pill + multi-select status (안 본 것 · 관심 · 북마크 · 숨김), hidden left out of the default view", () => {
  const s = mem(); A.applyMark(s, "news", "n1", "like", NOW, Core); A.applyMark(s, "built", "b2", "save", NOW, Core); A.applyMark(s, "papers", "2612.00002", "hide", NOW, Core);
  const M = A.readAllMarks(s), keys = (l) => l.map((i) => i.key).sort();
  assert.strictEqual(A.filterItems(items, {}, M).length, 6, "default hides hidden");
  assert.deepStrictEqual(keys(A.filterItems(items, { marks: ["liked"] }, M)), ["news:n1"]);
  assert.deepStrictEqual(keys(A.filterItems(items, { marks: "liked,saved" }, M)), ["built:b2", "news:n1"]);
  assert.deepStrictEqual(keys(A.filterItems(items, { marks: ["hidden"] }, M)), ["papers:2612.00002"]);
  assert.strictEqual(A.filterItems(items, { marks: ["unseen"] }, M).length, 4);
  assert.deepStrictEqual(keys(A.filterItems(items, { src: "papers" }, M)), ["papers:2612.00001"]);
  assert.deepStrictEqual(A.srcCounts(A.baseFilter(items, {}, M)), { all: 6, news: 2, built: 3, papers: 1 });
  assert.deepStrictEqual(A.markCounts(items, M), { unseen: 4, liked: 1, saved: 1, hidden: 1 });
  assert.deepStrictEqual(A.toggleFlt(["liked"], "saved"), ["liked", "saved"]); assert.deepStrictEqual(A.toggleFlt(["liked", "saved"], "liked"), ["saved"]);
  assert.deepStrictEqual(A.parseFlt("hidden,bogus,unseen"), ["unseen", "hidden"]); assert.deepStrictEqual(A.FKEYS, ["unseen", "liked", "saved", "hidden"]);
  assert.strictEqual(A.filterItems(items, { marks: ["liked"] }, M, { "built:b1": 1 }).length, 2, "a just-unmarked card stays put until the view changes");
});
t("search: across all three sources (titles, authors, paper axes), every word must match", () => {
  const M = A.readAllMarks(mem()), q = (s) => A.filterItems(items, { q: s }, M).map((i) => i.key);
  assert.deepStrictEqual(q("nano"), ["built:b1"]); assert.deepStrictEqual(q("openai gpt"), ["news:n1"]);
  assert.deepStrictEqual(q("recursive"), ["papers:2612.00002"]); assert.strictEqual(q("kim").length, 2); assert.strictEqual(q("nano openai").length, 0);
  assert.strictEqual(q("").length, 7);
});
t("deep links: /all/[?lang=en]#p=<source>:<id> round-trips", () => {
  const p = items.find((i) => i.src === "papers");
  assert.strictEqual(A.shareUrl(p, "ko", "https://openpick.dev"), "https://openpick.dev/all/#p=papers:2612.00001");
  assert.strictEqual(A.shareUrl(p, "en", ""), "/all/?lang=en#p=papers:2612.00001");
  assert.deepStrictEqual(A.parseHash("#p=papers:2612.00001"), { src: "papers", id: "2612.00001", key: "papers:2612.00001" });
  assert.strictEqual(A.parseHash("#p=built:123456789").key, "built:123456789");
  for (const bad of ["", "#p=foo:1", "#p=news:", "#x=news:1", "#p=news:a b"]) assert.strictEqual(A.parseHash(bad), null, bad);
});
t("polish parity: toast lengths, K/M/B numbers, KO/EN copy with the same keys, empty-state copy", () => {
  assert.strictEqual(A.UNDO_MS, 4000); assert.strictEqual(A.TOAST_MS, 2400);
  assert.strictEqual(A.fmtCompact(1234), "1.2K"); assert.strictEqual(A.fmtCompact(2500000), "2.5M"); assert.strictEqual(A.fmtCompact(999), "999");
  assert.deepStrictEqual(Object.keys(A.I18N.ko).sort(), Object.keys(A.I18N.en).sort());
  for (const l of ["ko", "en"]) for (const k of Object.keys(A.I18N[l])) assert.ok(A.I18N[l][k] !== "" && A.I18N[l][k] != null, l + "." + k);
  assert.ok(/왼쪽 필터/.test(A.I18N.ko.fltEmptyPRail) && /아래 필터/.test(A.I18N.ko.fltEmptyP));
  assert.ok(/기본 보기로/.test(A.I18N.ko.reset) && /Back to default/.test(A.I18N.en.reset));
  assert.ok(/트렌딩/.test(JSON.stringify(A.I18N.ko)) && /최신/.test(JSON.stringify(A.I18N.ko)) && /Trending/.test(JSON.stringify(A.I18N.en)) && /Latest/.test(JSON.stringify(A.I18N.en)));
});
t("guide geometry: the papers no-overlap placer — notes stay on screen and never overlap each other or their controls", () => {
  const measure = (text, maxW) => { const per = 15, lines = Math.ceil((text.length * per) / maxW); return { w: Math.min(maxW, text.length * per), h: lines * 26 + 20 }; };
  const box = (x, y, w, h) => ({ rect: { x, y, w, h }, pad: 6, col: "y" });
  const long = "가나다라마바사 아자차카타파하 가나다라마";
  const specs = [
    { key: "marks", boxes: [box(12, 60, 176, 160)], note: long, sides: ["right"], mw: 320 },
    { key: "tools", boxes: [box(12, 230, 176, 90)], note: long, sides: ["right"], mw: 320 },
    { key: "sw", boxes: [box(200, 14, 120, 36)], note: long, sides: ["below", "right"], mw: 330 },
    { key: "src", boxes: [box(214, 56, 420, 40)], note: long, sides: ["below"], mw: 360 },
    { key: "acts", boxes: [box(230, 430, 380, 40)], note: long, sides: ["below", "above"], mw: 360 },
  ];
  const { notes, holes } = A.gdPlace(specs, { W: 1440, H: 900, M: 10, measure, placed: [{ x: 600, y: 830, w: 200, h: 50 }] });
  assert.strictEqual(notes.length, specs.length);
  notes.forEach((a, i) => {
    assert.ok(a.nr.x >= 10 && a.nr.y >= 10 && a.nr.x + a.nr.w <= 1430 && a.nr.y + a.nr.h <= 890, a.sp.key + " on screen");
    a.own.forEach((o) => assert.strictEqual(A.gdOverlap(a.nr, o), 0, a.sp.key + " own control"));
    notes.slice(i + 1).forEach((b) => assert.strictEqual(A.gdOverlap(a.nr, b.nr, 6), 0, a.sp.key + "/" + b.sp.key));
  });
  assert.ok(holes.length >= 5);
});
t("page wiring: /all/ HTML loads its assets with versions, the gate, the switcher, footer and toast", () => {
  const h = rd("all", "index.html");
  assert.ok(h.includes('data-page="all"') && h.includes('data-gate="wait"') && h.includes('data-section="all"') && h.includes('<span class="bx-t">All</span>'));
  assert.ok(h.includes('<link rel="canonical" href="https://openpick.dev/all/"'));
  for (const a of ["/app.css?v=70", "/make.css?v=6", "/news.css?v=21", "/papers/papers.css?v=51", "/all.css?v=15", "/sync-core.js?v=25", "/card.js?v=19", "/news.js?v=35", "/sync-ui.js?v=2", "/flags.js?v=10", "/nav-switch.js?v=8", "/make.js?v=4", "/all-native.js?v=6", "/all.js?v=34"]) assert.ok(h.includes('"' + a + '"'), a);
  assert.ok(/flags\.js\?v=10[\s\S]*nav-switch\.js\?v=8[\s\S]*all-native\.js\?v=6[\s\S]*all\.js\?v=34/.test(h), "flags before the switcher before all.js");
  assert.ok(h.includes('<footer class="site-foot" id="siteFoot">') && h.includes('id="toast"') && h.includes('id="view"') && h.includes('id="guideBtn"'));
  assert.ok(!h.includes("app.js"), "the Built/News app shell is not loaded here");
  const js = rd("all.js"), css = rd("all.css");
  for (const id of ["allDock", "allDockMarks", "allDockTools", "allSort", "allFind", "alCar", "alStage", "alSlot", "alAuto", "alCount", "shareModal"]) assert.ok(js.includes('"' + id + '"') || js.includes("#" + id) || js.includes('id="' + id), id);
  assert.ok(js.includes("dock-tip") && js.includes("openpick-all-guide") && css.includes("(min-width: 1180px) and (not (any-pointer: coarse))"));
});
t("News items on /all/ open the same Built-style magazine as /news/, with insights kept", () => {
  const js = rd("all.js"), news = rd("news.js"), css = rd("all.css");
  assert.ok(news.includes("core.magDetailHTML = magDetailHTML"), "News exports the magazine renderer");
  assert.ok(js.includes("NewsCore.magDetailHTML") && js.includes('it.src === "news"') && js.includes('body.classList.add("is-detail")'), "All News detail uses the magazine page");
  assert.ok(js.includes("data-nw-close") && js.includes("data-nw-step") && js.includes("data-nw-mark"), "magazine chrome is wired on All");
  assert.ok(/cur\.src === "news"/.test(js) && /j < 0 \|\| j >= list\.length/.test(js), "News prev / next stay inside News and stop at the ends");
  assert.ok(css.includes("body.al-page.is-detail .al-dock"), "All dock hides on the News magazine");
  assert.ok(rd("news.css").includes("body.al-page.is-detail.al-rail { padding-left: 0; }"), "All News magazine drops the rail gutter");
});
// ---------- screen wake lock for the All carousel auto-advance (same helper as /papers/) ----------
const wlTick = () => new Promise((r) => setImmediate(r));
function fakeWL(opts) {
  opts = opts || {};
  const doc = { visibilityState: "visible" }, log = { req: 0, held: 0, rel: 0, locks: [] };
  const nav = { wakeLock: { request: async (type) => {
    log.req++; assert.strictEqual(type, "screen");
    if (opts.reject && log.req <= opts.reject) throw new Error("NotAllowedError");
    if (opts.delay) await new Promise((r) => setTimeout(r, opts.delay));
    let done = false, onRel = null;
    const l = { release: async () => { if (!done) { done = true; log.held--; log.rel++; } }, addEventListener: (e, f) => { if (e === "release") onRel = f; }, sysRelease: () => { if (!done) { done = true; log.held--; if (onRel) onRel(); } } };
    log.held++; log.locks.push(l); return l;
  } } };
  return { doc, nav, log };
}
t("wake lock: createWakeLock is exported from all.js, and an unsupported browser is a silent no-op", async () => {
  assert.strictEqual(typeof A.createWakeLock, "function");
  for (const nav of [null, {}, { wakeLock: {} }, { wakeLock: { request: 1 } }]) {
    const w = A.createWakeLock(nav, { visibilityState: "visible" });
    assert.strictEqual(w.supported, false);
    w.set(true); w.onVisibility(); w.onGesture(); w.set(false);
    assert.deepStrictEqual(w.state(), { want: false, held: false, rejected: false });
  }
});
const wlDone = (async () => {
  // acquired while auto-playing, released on pause, released when hidden and re-acquired on visibilitychange back to visible
  const f = fakeWL(), w = A.createWakeLock(f.nav, f.doc);
  assert.strictEqual(w.supported, true);
  w.set(true); await wlTick(); await wlTick();
  assert.strictEqual(f.log.req, 1); assert.strictEqual(f.log.held, 1, "acquired while the All carousel auto-plays"); assert.strictEqual(w.state().held, true);
  w.set(true); await wlTick(); assert.strictEqual(f.log.req, 1, "no second request while held");
  w.set(false); await wlTick(); assert.strictEqual(f.log.held, 0, "released when auto-play is paused"); assert.strictEqual(w.state().held, false);
  w.set(true); await wlTick(); await wlTick(); assert.strictEqual(f.log.held, 1, "re-acquired on resume");
  f.doc.visibilityState = "hidden"; w.onVisibility(); await wlTick(); assert.strictEqual(f.log.held, 0, "released when the tab is hidden");
  f.doc.visibilityState = "visible"; w.onVisibility(); await wlTick(); await wlTick(); assert.strictEqual(f.log.held, 1, "re-acquired when visible again and still playing");
  f.log.locks[f.log.locks.length - 1].sysRelease(); assert.strictEqual(w.state().held, false, "a system release clears our handle");
  f.doc.visibilityState = "hidden"; w.set(false); f.doc.visibilityState = "visible"; w.onVisibility(); await wlTick(); await wlTick();
  assert.strictEqual(f.log.held, 0, "visible again while paused does not re-acquire");
  // rejection (needs a gesture): swallowed, retried on the next gesture only
  const g = fakeWL({ reject: 1 }), gw = A.createWakeLock(g.nav, g.doc);
  gw.set(true); await wlTick(); await wlTick(); assert.deepStrictEqual(gw.state(), { want: true, held: false, rejected: true }); assert.strictEqual(g.log.req, 1, "no retry loop");
  gw.onGesture(); await wlTick(); await wlTick(); assert.strictEqual(g.log.held, 1, "a gesture retries after a rejection");
  // want flips off while the request is pending -> the late lock is dropped
  const d = fakeWL({ delay: 15 }), dw = A.createWakeLock(d.nav, d.doc);
  dw.set(true); await wlTick(); dw.set(false); await new Promise((r) => setTimeout(r, 40));
  assert.strictEqual(d.log.held, 0, "late lock released");
  // a throwing release never escapes
  const bad = A.createWakeLock({ wakeLock: { request: async () => ({ release: () => { throw new Error("x"); } }) } }, { visibilityState: "visible" });
  bad.set(true); await wlTick(); await wlTick(); bad.set(false); await wlTick();
  n++;
})().catch((e) => { console.error("FAIL wake lock lifecycle"); console.error(e); process.exit(1); });
t("wake lock: wired to the All auto-advance (playing, carousel shown, no modal / sheet / finder / guide / sync dialog, visible)", () => {
  const src = rd("all.js");
  const ww = src.slice(src.indexOf("function wakeWanted()"), src.indexOf("function wakeWanted()") + 400);
  assert.ok(/var wl = createWakeLock\(/.test(src), "helper instantiated on the page");
  for (const c of ["!car.paused", "st.slides.length >= 2", '!!$("#alCar")', "!st.openKey", "!sh.open", "!fd.open", "!gd.open", "!hd.open", 'doc.visibilityState === "visible"']) assert.ok(ww.includes(c), "wakeWanted checks " + c);
  assert.ok(/function paintCar\(\) \{\s*wakeSync\(\);/.test(src), "every carousel paint re-syncs the lock (before the early return)");
  assert.ok(/visibilitychange[\s\S]{0,120}wl\.onVisibility\(\)/.test(src), "visibility changes release / re-acquire");
  assert.ok(src.includes("wl.onGesture()"), "a gesture retries a rejected request");
  assert.ok(rd("all", "index.html").includes('"/all.js?v=34"'), "cache bump");
});
t("sort toggle: Latest <-> Trending restarts at slide 1 / N, and the sort hint stays on the dock and hides on click", () => {
  const js = rd("all.js"), css = rd("all.css");
  assert.ok(/function setSort\(s\) \{[\s\S]{0,400}car\.idx = 0; car\.key = ""; car\.anchor = "";/.test(js), "setSort resets the carousel to the first slide");
  assert.ok(/if \(btn\.id === "allSort"\)/.test(js) && /el\.classList\.add\("over"\)/.test(js), "sort hint uses the on-dock placement");
  assert.ok(/tip\.quiet = b; hideTip\(true\)/.test(js) && /tip\.quiet && tip\.quiet === btn/.test(js), "a click hides the hint and keeps it hidden until the pointer leaves");
  assert.ok(/#allDockTip\.over::after \{ display: none; \}/.test(css) && /#allDockTip\.over \{ max-width: 176px; \}/.test(css), "on-dock hint styling");
});
t("Round 6: /all/ pause button is icon-only (ring + pause/play icon), so the pace text lives only on the gear chip", () => {
  const js = rd("all.js"), css = rd("all.css");
  assert.ok(js.includes('id="alAuto"') && js.includes('class="al-ring"') && js.includes('class="al-auto-ic"'), "ring and icon stay");
  assert.ok(!js.includes("al-auto-t") && !css.includes(".al-auto-t"), "no countdown text span on the pause button");
  assert.ok(js.includes('b.setAttribute("aria-label", car.paused ? t.autoOff : t.autoOn); b.title = car.paused ? t.autoOff : t.autoOn;'), "aria-label and tooltip stay");
  assert.ok(js.includes('$(".al-auto-ic", b).innerHTML = car.paused ? IC.play : PAUSE_SVG;'), "pause/play icon toggle stays");
  assert.ok(/\.al-auto \{[^}]*border-radius: 50%/.test(css), "round icon-only button");
  assert.ok(js.includes('e.key === " " || e.code === "Space"'), "Space shortcut stays");
});
wlDone.then(() => console.log("all: " + n + " passed"));
