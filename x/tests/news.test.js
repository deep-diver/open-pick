// node x/tests/news.test.js
// News heatmap wall (NB-596): traction weights, squarified treemap, phone bento, heat tiers, filters, search, compact numbers.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const N = require("../news.js");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };

const P = (id, likes, bookmarks, o) => Object.assign({ id: String(id), metrics: { likes, bookmarks, reposts: 1 }, theme: "모델·제품 발표", author_handle: "acct" + id, title_ko: "제목 " + id, title_en: "Title " + id, posted_at: new Date(Date.UTC(2026, 11, 1 + (id % 12))).toISOString() }, o || {});
// the real cleaned feed shape: one mega-hit down to a few hundred likes
const FEED = [P(1, 88357, 21871), P(2, 26879, 8976, { theme: "업계 동향" }), P(3, 9679, 6357), P(4, 6368, 1760, { theme: "연구·벤치마크" }), P(5, 6087, 2118, { theme: "연구자 의견·논쟁", author_handle: "AndrewYNg" }),
  P(6, 4428, 2461, { theme: "업계 동향" }), P(7, 4410, 1795, { theme: "연구·벤치마크" }), P(8, 3762, 1217), P(9, 2192, 624), P(10, 1738, 677), P(11, 568, 178, { theme: "연구자 의견·논쟁", author_handle: "simonw", title_en: "Agents should show their work" }),
  P(12, 518, 142, { theme: "연구·벤치마크" }), P(13, 163, 89, { theme: "연구·벤치마크", author_handle: "hardmaru" })];
const area = (r) => r.w * r.h;
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

t("compact numbers follow NB-595", () => {
  for (const [v, s] of [[0, "0"], [999, "999"], [1000, "1K"], [88357, "88.4K"], [999950, "1M"], [1250000, "1.3M"], [999950000, "1B"], [null, "0"], ["abc", "0"]]) assert.strictEqual(N.fmtCompact(v), s, String(v));
  assert.strictEqual(N.exactTitle(88357), ' title="88,357"');
  assert.strictEqual(N.exactTitle(518), "");
});
t("compact formatter matches app.js on a sweep", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  const a = src.indexOf("  const exact ="), b = src.indexOf("  const hf =");
  const F = new Function(src.slice(a, b) + "; return { fmtCompact };")();
  for (let v = 0; v < 2e9; v = v * 1.37 + 7) assert.strictEqual(N.fmtCompact(Math.round(v)), F.fmtCompact(Math.round(v)), String(Math.round(v)));
});
t("traction = likes + 2 x bookmarks, at least 1", () => {
  assert.strictEqual(N.traction(P(1, 100, 50)), 200);
  assert.strictEqual(N.traction({ id: "x" }), 1);
});
t("splitSizes: 1-4 per slide, never a 4+1 orphan", () => {
  const want = { 1: [1], 2: [2], 3: [3], 4: [4], 5: [3, 2], 6: [3, 3], 7: [4, 3], 8: [4, 4], 9: [3, 3, 3], 10: [4, 3, 3], 13: [4, 3, 3, 3] };
  for (const k of Object.keys(want)) assert.deepStrictEqual(N.splitSizes(+k), want[k], "n=" + k);
  for (let n = 2; n <= 60; n++) { const z = N.splitSizes(n); assert.strictEqual(z.reduce((x, y) => x + y, 0), n); assert.ok(z.every((v) => v >= 2 && v <= 4), "n=" + n + " " + z); }
  assert.deepStrictEqual(N.splitSizes(0), []);
});
const FT = (id) => ({ ...FEED[id - 1] });
t("megaLine: >= 45% of the biggest traction and >= 3x the median; nothing is a mega-hit in a feed of fewer than 3", () => {
  assert.ok(Math.abs(N.megaLine(FEED) - N.traction(FEED[0]) * 0.45) < 1e-6);
  const flat = [P(1, 300, 0), P(2, 290, 0), P(3, 280, 0), P(4, 270, 0)]; assert.ok(N.megaLine(flat) >= 3 * 280, "a flat feed has no mega-hit");
  assert.strictEqual(N.megaLine(FEED.slice(0, 2)), Infinity);
});
t("packSlides: GPT-6.3 Astra is a solo hero slide", () => {
  const S = N.packSlides(FEED, { sort: "heat" });
  const hero = S.find((s) => s.mega); assert.strictEqual(hero.layout, "solo"); // NB-627: blocks are ordered by newest post, so the hero leads its own block
  assert.deepStrictEqual(hero.posts.map((p) => p.id), ["1"]);
  assert.strictEqual(S.filter((s) => s.mega).length, 1, "only the blockbuster is a mega-hit");
});
// real-feed shape: 5 launches (incl. the blockbuster), 2 industry, 4 research, 2 takes; (+ 13 posts in total)
const LIVE = [P(1, 88357, 21871), P(2, 26879, 8976, { theme: "업계 동향" }), P(3, 9679, 6357), P(4, 6368, 1760, { theme: "연구·벤치마크" }), P(5, 6087, 2118, { theme: "연구자 의견·논쟁" }),
  P(6, 4428, 2461, { theme: "업계 동향" }), P(7, 4410, 1795, { theme: "연구·벤치마크" }), P(8, 3762, 1217), P(9, 2192, 624), P(10, 1738, 677), P(11, 568, 178, { theme: "연구자 의견·논쟁" }),
  P(12, 518, 142, { theme: "연구·벤치마크" }), P(13, 163, 89, { theme: "연구·벤치마크" })];
t("packSlides: the 13 live-shaped posts become 5 cohesive slides in category blocks ordered by each category's newest post", () => {
  const S = N.packSlides(LIVE, { sort: "heat" });
  assert.deepStrictEqual(S.map((s) => s.posts.length), [2, 1, 4, 4, 2]);
  assert.deepStrictEqual(S.map((s) => s.layout), ["split", "solo", "metro4", "metro4", "split"]);
  assert.deepStrictEqual(S.map((s) => s.theme), ["연구자 의견·논쟁", "모델·제품 발표", "모델·제품 발표", "연구·벤치마크", "업계 동향"]);
  S.forEach((s) => assert.ok(s.posts.every((p) => p.theme === s.theme), "slide is one theme"));
  assert.strictEqual(S.reduce((n, s) => n + s.posts.length, 0), 13);
  const ids = S.flatMap((s) => s.posts.map((p) => p.id)); assert.strictEqual(new Set(ids).size, 13, "every post once");
  S.forEach((s) => { const t = s.posts.map(N.traction); assert.deepStrictEqual(t.slice().sort((a, b) => b - a), t, "tiles by traction inside a slide"); });
});
t("packSlides: 5 left in a theme -> 3 + 2, 6 -> 3 + 3, never 4 + 1", () => {
  const mk = (n) => Array.from({ length: n }, (_, i) => P(100 + i, 300 - i * 10, 10, { theme: "연구·벤치마크" }));
  assert.deepStrictEqual(N.packSlides(mk(5), {}).map((s) => s.posts.length), [3, 2]);
  assert.deepStrictEqual(N.packSlides(mk(6), {}).map((s) => s.posts.length), [3, 3]);
  assert.deepStrictEqual(N.packSlides(mk(7), {}).map((s) => s.posts.length), [4, 3]);
  assert.deepStrictEqual(N.packSlides(mk(3), {}).map((s) => s.layout), ["metro3"]);
  assert.deepStrictEqual(N.packSlides(mk(2), {}).map((s) => s.layout), ["split"]);
});
t("packSlides: a single post is one slide; empty is none; lone posts of different themes stay in their own category blocks (NB-627)", () => {
  assert.deepStrictEqual(N.packSlides([], {}), []);
  const one = N.packSlides([P(1, 500, 5)], {}); assert.strictEqual(one.length, 1); assert.strictEqual(one[0].layout, "solo"); assert.ok(!one[0].mega);
  const two = N.packSlides([P(1, 500, 5), P(2, 400, 5, { theme: "업계 동향" })], {});
  assert.strictEqual(two.length, 2); assert.deepStrictEqual(two.map((s) => s.layout), ["solo", "solo"]); assert.ok(two.every((s) => !s.mixed && s.theme));
  const same = N.packSlides([P(1, 500, 5), P(2, 400, 5)], {}); assert.ok(!same[0].mixed && same[0].theme === "모델·제품 발표");
});
t("packSlides: a filtered list keeps the global mega-hit line (ref), so a lone theme is not forced into a solo slide", () => {
  const ind = LIVE.filter((p) => p.theme === "업계 동향");
  assert.deepStrictEqual(N.packSlides(ind, { ref: LIVE }).map((s) => s.layout), ["split"]);
  assert.deepStrictEqual(N.packSlides(LIVE.filter((p) => p.theme === "모델·제품 발표"), { ref: LIVE }).map((s) => s.layout), ["solo", "metro4"]);
});
t("NB-627: newest sort plays category blocks contiguously, blocks by newest post, slides newest -> oldest inside a block", () => {
  const S = N.packSlides(LIVE, { sort: "new", ref: LIVE });
  const ts = [].concat(...S.map((s) => s.posts.map((p) => Date.parse(p.posted_at))));
  const seen = [];
  S.forEach((s) => { if (seen[seen.length - 1] !== s.theme) { assert.ok(!seen.includes(s.theme), "a category is one contiguous block"); seen.push(s.theme); } });
  for (let b = 0; b < seen.length; b++) {
    const bs = S.filter((s) => s.theme === seen[b]), bt = [].concat(...bs.map((s) => s.posts.map((p) => Date.parse(p.posted_at))));
    for (let i = 1; i < bt.length; i++) assert.ok(bt[i - 1] >= bt[i], "newest -> oldest inside a block");
    if (b) { const prev = [].concat(...S.filter((s) => s.theme === seen[b - 1]).map((s) => s.posts.map((p) => Date.parse(p.posted_at)))); assert.ok(Math.max(...prev) >= Math.max(...bt), "blocks ordered by newest post"); }
  }
  assert.ok(S.every((s) => !s.mega), "no mega slides in newest mode");
  assert.ok(S[0].posts.some((p) => Date.parse(p.posted_at) === Math.max(...LIVE.map((p) => Date.parse(p.posted_at)))), "slide 1 opens on the newest post");
});
t("packSlides: newest sort orders groups and tiles by time", () => {
  const S = N.packSlides(LIVE, { sort: "new", ref: LIVE });
  S.forEach((s) => { const ts = s.posts.map((p) => Date.parse(p.posted_at)); if (!s.mega) assert.deepStrictEqual(ts.slice().sort((a, b) => b - a), ts); });
  const top = S.map((s) => Math.max(...s.posts.map((p) => Date.parse(p.posted_at))));
  // groups ordered by their newest post
  const seen = []; S.forEach((s, i) => { if (!seen.includes(s.theme)) seen.push(s.theme); });
  const newest = (th) => Math.max(...LIVE.filter((p) => p.theme === th).map((p) => Date.parse(p.posted_at)));
  for (let i = 1; i < seen.length; i++) assert.ok(newest(seen[i - 1]) >= newest(seen[i]), "group order");
  assert.strictEqual(S.reduce((n, s) => n + s.posts.length, 0), 13);
});
const areaSum = (R) => R.reduce((s, r) => s + r.w * r.h, 0);
const ov = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
t("slideRects: 1, 2, 3 and 4 tiles tile the stage exactly, wide and stacked", () => {
  for (const wide of [true, false]) for (const ts of [[100], [900, 100], [500, 400], [900, 300, 200], [900, 100, 80, 60], [500, 450, 400, 380]]) {
    const R = N.slideRects(ts, wide);
    assert.strictEqual(R.length, ts.length);
    assert.ok(Math.abs(areaSum(R) - 1) < 1e-9, "fills " + ts + " " + wide);
    for (let i = 0; i < R.length; i++) { assert.ok(R[i].x >= 0 && R[i].y >= 0 && R[i].x + R[i].w <= 1 + 1e-9 && R[i].y + R[i].h <= 1 + 1e-9); for (let j = i + 1; j < R.length; j++) assert.ok(ov(R[i], R[j]) < 1e-9, "overlap"); }
  }
});
t("slideRects: 2-split is 50/50 to 62/38 by traction, 3 is 58/42 asymmetric, strong 4 spans wider", () => {
  const eq = N.slideRects([400, 400], true); assert.ok(Math.abs(eq[0].w - 0.5) < 1e-9);
  const sk = N.slideRects([9000, 100], true); assert.ok(Math.abs(sk[0].w - 0.62) < 1e-9);
  const st2 = N.slideRects([9000, 100], false); assert.ok(st2[0].w === 1 && Math.abs(st2[0].h - 0.62) < 1e-9);
  const m3 = N.slideRects([900, 300, 200], true); assert.ok(Math.abs(m3[0].w - 0.58) < 1e-9 && m3[0].h === 1 && m3[1].h === 0.5 && m3[2].x === m3[1].x);
  const m3s = N.slideRects([900, 300, 200], false); assert.ok(m3s[0].w === 1 && m3s[1].w === 0.5);
  const even = N.slideRects([500, 450, 400, 380], true), strong = N.slideRects([900, 300, 200, 100], true);
  assert.ok(even[0].w === 0.5 && even[0].h === 0.5); assert.ok(strong[0].w > 0.5 && strong[0].h > 0.5);
});
t("heat tiers: top 20% hot, next 40% mid, the rest quiet; heat 1..0", () => {
  const H = N.heatTiers(FEED);
  const c = { hot: 0, mid: 0, quiet: 0 };
  Object.values(H).forEach((h) => c[h.tier]++);
  assert.deepStrictEqual(c, { hot: 3, mid: 5, quiet: 5 });
  assert.strictEqual(H["1"].rank, 1); assert.strictEqual(H["1"].heat, 1); assert.strictEqual(H["13"].heat, 0);
  assert.strictEqual(N.heatTiers([P(1, 5, 5)])["1"].tier, "hot");
});
t("size classes", () => {
  assert.strictEqual(N.sizeClass(900, 600), "hero"); assert.strictEqual(N.sizeClass(600, 400), "xl"); assert.strictEqual(N.sizeClass(320, 220), "l");
  assert.strictEqual(N.sizeClass(230, 160), "m"); assert.strictEqual(N.sizeClass(180, 130), "s");
});
t("filters: theme, marks, hidden left out by default", () => {
  const S = { liked: { 1: 1 }, saved: { 2: 1 }, hidden: { 3: 1 } };
  assert.strictEqual(N.filterPosts(FEED, {}, S).length, 12);
  assert.deepStrictEqual(N.filterPosts(FEED, { mark: "hidden" }, S).map((p) => p.id), ["3"]);
  assert.deepStrictEqual(N.filterPosts(FEED, { mark: "liked" }, S).map((p) => p.id), ["1"]);
  assert.deepStrictEqual(N.filterPosts(FEED, { mark: "saved" }, S).map((p) => p.id), ["2"]);
  assert.strictEqual(N.filterPosts(FEED, { mark: "unseen" }, S).length, 10);
  assert.deepStrictEqual(N.filterPosts(FEED, { theme: "연구자 의견·논쟁" }, S).map((p) => p.id), ["5", "11"]);
  const c = N.themeCounts(FEED, S);
  assert.strictEqual(c[""], 12); assert.strictEqual(c["연구·벤치마크"], 4); assert.strictEqual(c["모델·제품 발표"], 4);
  assert.ok(!("툴·리소스 모음" in c), "retired theme has no pill");
  assert.deepStrictEqual(N.THEMES, ["모델·제품 발표", "연구·벤치마크", "연구자 의견·논쟁", "업계 동향"]);
});
t("sort: traction vs newest", () => {
  assert.strictEqual(N.sortPosts(FEED, "heat")[0].id, "1");
  const nw = N.sortPosts(FEED, "new");
  for (let i = 1; i < nw.length; i++) assert.ok(Date.parse(nw[i - 1].posted_at) >= Date.parse(nw[i].posted_at));
});
t("search: handles with or without @, titles in both languages, all tokens must match", () => {
  assert.deepStrictEqual(N.searchNews(FEED, "@simonw").map((p) => p.id), ["11"]);
  assert.deepStrictEqual(N.searchNews(FEED, "agents show").map((p) => p.id), ["11"]);
  assert.strictEqual(N.searchNews(FEED, "hardmaru 제목").length, 1);
  assert.strictEqual(N.searchNews(FEED, "").length, 0);
  assert.strictEqual(N.searchNews(FEED, "nomatchzzz").length, 0);
  assert.ok(N.searchNews(FEED, "industry").every((p) => p.theme === "업계 동향"));
});
t("news page wiring: preview-gated shell + carousel assets, make.js left out", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "news", "index.html"), "utf8");
  assert.ok(/data-feed="news"/.test(html));
  assert.ok(/\/news\.css\?v=\d+/.test(html) && /\/news\.js\?v=\d+/.test(html));
  assert.ok(html.indexOf("/news.js") < html.indexOf("/app.js"), "news.js loads before app.js");
  assert.ok(!/\/make\.js/.test(html));
  const app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  assert.ok(/const WALL = FEED\.id === "news"/.test(app));
  assert.ok(/if \(WALL\) return WALL\.render\(\)/.test(app));
  for (const f of ["index.html", "built/index.html", "papers/index.html"]) assert.ok(!/news\.(js|css)/.test(fs.readFileSync(path.join(__dirname, "..", f), "utf8")), f + " untouched by the wall");
});

// ---- NB-598: auto-advance + one-tap triage ----
t("slideDuration: 8 s for a solo slide, 12 s for 2-4 tiles", () => {
  assert.strictEqual(N.slideDuration(1), 8000); assert.strictEqual(N.slideDuration(0), 8000);
  for (const k of [2, 3, 4]) assert.strictEqual(N.slideDuration(k), 12000);
});
t("autoPauseReason: running only when nothing holds it; a single slide never auto-advances", () => {
  const base = { slides: 3 };
  assert.strictEqual(N.autoPauseReason(base), "");
  for (const k of ["user", "hover", "modal", "search", "blocked", "hidden"]) assert.strictEqual(N.autoPauseReason({ slides: 3, [k]: true }), k, k);
  assert.strictEqual(N.autoPauseReason({ slides: 1 }), "single");
  assert.strictEqual(N.autoPauseReason({ slides: 0 }), "single");
  assert.strictEqual(N.autoPauseReason({ slides: 1, user: true }), "single");
  assert.strictEqual(N.autoPauseReason({ slides: 3, user: true, hover: true }), "user");
});
t("autoTick: accumulates, clamps long gaps, advances at the duration and restarts", () => {
  let e = 0, adv = 0;
  for (let i = 0; i < 100; i++) { const r = N.autoTick(e, 16.7, 8000); e = r.elapsed; if (r.advance) adv++; }
  assert.strictEqual(adv, 0); assert.ok(Math.abs(e - 1670) < 1e-6);
  assert.strictEqual(N.autoTick(0, 60000, 8000).elapsed, 250, "a throttled tab cannot skip slides");
  assert.deepStrictEqual(N.autoTick(7900, 200, 8000), { elapsed: 0, advance: true });
  assert.deepStrictEqual(N.autoTick(0, -5, 8000), { elapsed: 0, advance: false });
  let ticks = 0, el = 0; for (; ticks < 5000; ticks++) { const r = N.autoTick(el, 250, 12000); el = r.elapsed; if (r.advance) break; }
  assert.strictEqual((ticks + 1) * 250, 12000);
});
t("toggleMark: like / save / hide flip independently and undo restores", () => {
  const S = { liked: {}, saved: {}, hidden: {}, seen: {} };
  assert.strictEqual(N.toggleMark(S, "liked", "a", 5), true); assert.strictEqual(S.liked.a, 5);
  assert.strictEqual(N.toggleMark(S, "saved", "a", 6), true);
  assert.deepStrictEqual(N.markOf(S, { id: "a" }), { liked: true, saved: true, hidden: false });
  assert.strictEqual(N.toggleMark(S, "liked", "a"), false); assert.ok(!("a" in S.liked) && S.saved.a);
  assert.strictEqual(N.toggleMark(S, "hidden", "a", 7), true); assert.strictEqual(N.toggleMark(S, "hidden", "a"), false); assert.deepStrictEqual(S.hidden, {});
  const bare = {}; assert.strictEqual(N.toggleMark(bare, "saved", "z"), true); assert.ok(bare.saved.z);
});
t("hide / undo: the tile leaves the default view and the counts move, then come back", () => {
  const S = { liked: {}, saved: {}, hidden: {} }, f = { theme: "", mark: "" };
  const c0 = N.markCounts(FEED, S); assert.deepStrictEqual(c0, { all: 13, unseen: 13, liked: 0, saved: 0, hidden: 0 });
  assert.ok(N.stillMatches(FEED[0], f, S));
  N.toggleMark(S, "liked", FEED[0].id); N.toggleMark(S, "saved", FEED[0].id); N.toggleMark(S, "saved", FEED[1].id);
  const c1 = N.markCounts(FEED, S); assert.strictEqual(c1.liked, 1); assert.strictEqual(c1.saved, 2); assert.strictEqual(c1.unseen, 11); assert.strictEqual(c1.all, 13);
  assert.ok(N.stillMatches(FEED[0], f, S) && !N.stillMatches(FEED[0], { theme: "", mark: "unseen" }, S), "liked leaves the unseen view");
  N.toggleMark(S, "hidden", FEED[2].id);
  const c2 = N.markCounts(FEED, S); assert.strictEqual(c2.hidden, 1); assert.strictEqual(c2.all, 12);
  assert.ok(!N.stillMatches(FEED[2], f, S), "hidden leaves the default view");
  assert.ok(N.stillMatches(FEED[2], { theme: "", mark: "hidden" }, S));
  assert.strictEqual(N.filterPosts(FEED, f, S).length, 12);
  N.toggleMark(S, "hidden", FEED[2].id); // undo
  assert.deepStrictEqual(N.markCounts(FEED, S).hidden, 0); assert.strictEqual(N.filterPosts(FEED, f, S).length, 13);
});
t("a hidden tile does not rank: packing after a hide drops exactly that post", () => {
  const S = { hidden: { [FEED[0].id]: 1 } };
  const left = N.filterPosts(FEED, { theme: "", mark: "" }, S); const slides = N.packSlides(left, { sort: "hot" });
  assert.strictEqual(slides.reduce((a, s) => a + s.posts.length, 0), 12);
  assert.ok(!slides.some((s) => s.posts.some((p) => p.id === FEED[0].id)));
});
t("news page wiring: assets are v7, news code carries the triage + auto-advance hooks", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "news", "index.html"), "utf8");
  assert.ok(/news\.css\?v=21/.test(html) && /news\.js\?v=35/.test(html));
  const js = fs.readFileSync(path.join(__dirname, "..", "news.js"), "utf8");
  for (const k of ["data-nw-act", "data-nw-play", "nwProg", "nwToast", "4000"]) assert.ok(js.includes(k), k);
  assert.ok(!/<button type="button" class="nw-tile/.test(js), "tiles are not buttons: no nested buttons");
});
t("NB-597: every tile with media shows its picture (no size / tier gate), no top strip, floating dock + topic/sort popover + dock search", () => {
  const js = fs.readFileSync(path.join(__dirname, "..", "news.js"), "utf8"), css = fs.readFileSync(path.join(__dirname, "..", "news.css"), "utf8");
  assert.ok(!/showBg/.test(js) && /hasBg\(bg\) \? '<span class="nw-bg"/.test(js), "the background is not gated on tile size or heat tier any more");
  assert.ok(!/<img alt="" loading="lazy" decoding="async" src="' \+ esc\(bg\.src\)/.test(js), "tile pictures load eagerly (off-screen slides are ready when they slide in)");
  assert.ok(!/function controlsHTML|id="nwBar"|nwCtl|function paintFind|nw-findpill/.test(js), "no control strip / search row above the tiles");
  for (const k of ['id = "nwDock"', 'id="nwDockMarks"', 'id="nwDockFlt"', 'id="nwFind"', 'id = "nwPop"', "data-nw-dmark", "data-nw-ptheme", "data-nw-psort", "data-nw-pclose"]) assert.ok(js.includes(k), k);
  assert.ok(js.includes('"(min-width: 1180px) and (not (any-pointer: coarse))"') && fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8").includes('"(min-width: 1180px) and (not (any-pointer: coarse))"'), "same rail breakpoint as / (app.js)");
  assert.ok(!/body\.nw-page \.hero-main \{ position: absolute/.test(css), "NB-608: the gradient hero is visible on News like on Built (no more screen-reader-only hero)");
  assert.ok(/body\.nw-page \.hero > \.nu-row \{ display: none; \}/.test(css), "no countdown / search row under the header");
  assert.ok(/@media \(max-width: 899px\) \{[\s\S]*?\.nw-dots \{ display: flex;/.test(css), "NB-628: category chips stay visible below 900px in a compact scrollable row");
  assert.ok(/@media \(min-width: 1180px\) and \(not \(any-pointer: coarse\)\) \{\s*\.nw-dock \{ left: var\(--nw-rail-left/.test(css), "desktop rail");
  assert.ok(/body\.nw-dockb \.gd-bar:not\(\.top\)/.test(css), "guide buttons ride above the bottom dock");
  for (const l of ["ko", "en"]) { const I = N.I18N; if (I) { assert.ok(I[l].fltBtn && I[l].guide.tools && I[l].guide.dockAll, l); } }
});
t("dock icon hints: long-press (touch) / hover (mouse) tooltip on every /news/ dock icon, like the X page's dock", () => {
  const js = fs.readFileSync(path.join(__dirname, "..", "news.js"), "utf8"), css = fs.readFileSync(path.join(__dirname, "..", "news.css"), "utf8"), html = fs.readFileSync(path.join(__dirname, "..", "news", "index.html"), "utf8");
  for (const k of ["bindDockTips(dk.el)", "}, 450);", "> 10)", "performance.now() + 60000", "performance.now() + 500", "setTimeout(() => hideDockTip(), 2400)", '"contextmenu"', 'e.pointerType === "mouse"', "setTimeout(() => showDockTip(b), 320)", "stopImmediatePropagation", 'role", "tooltip"']) assert.ok(js.includes(k), k);
  assert.ok(/data-nw-dmark="' \+ k \+ '" aria-pressed="false" data-tip="' \+ esc\(t\.markTip\[k\]\)/.test(js), "status filters carry a tip");
  assert.ok(/data-nw-pop data-tip=/.test(js) && /data-nw-find data-tip=/.test(js) && /data-nw-dreset hidden data-tip=/.test(js), "topic/sort, search and reset carry a tip");
  assert.ok(/body\.nw-page \.dock-tip#nwDockTip \{ display: block !important;/.test(css) && /#nwDock \.dk \{ -webkit-touch-callout: none;/.test(css));
  assert.ok(/news\.css\?v=21/.test(html) && /news\.js\?v=35/.test(html));
  for (const l of ["ko", "en"]) if (N.I18N) assert.ok(N.I18N[l].markTip.unseen && N.I18N[l].fltTitle, l);
});
t("detail modal: ultra-skinny swipe-panorama slices (e.g. @OpenAI 2130769873542205743, 15 strips of 120x1600) are dropped from the image list; portrait images and all-skinny sets are kept", () => {
  const lead = { type: "image", width: 600, height: 1600 }, strip = { type: "image", width: 120, height: 1600 };
  const openai = [lead].concat(Array.from({ length: 15 }, () => ({ ...strip })));
  const kept = N.dropSkinnySlices(openai);
  assert.strictEqual(kept.length, 1); assert.strictEqual(kept[0], lead);
  const multi = [lead, { type: "image", width: 1200, height: 675 }, { type: "image", width: 1080, height: 1920 }, strip];
  assert.strictEqual(N.dropSkinnySlices(multi).length, 3, "normal landscape + portrait kept, strip dropped");
  assert.strictEqual(N.dropSkinnySlices([strip, strip, strip]).length, 3, "all skinny: keep them (first one shows)");
  assert.strictEqual(N.dropSkinnySlices([{ type: "image" }, strip]).length, 2, "unknown lead size: leave as is");
  assert.ok(!N.isSkinnySlice({ width: 1080, height: 2400 }) && N.isSkinnySlice(strip));
  const js = fs.readFileSync(path.join(__dirname, "..", "news.js"), "utf8");
  assert.ok(/var imgs = dropSkinnySlices\(ms\.filter/.test(js), "mediaHTML filters the image list");
});
t("NB-598 tile front density: time + summary + 'why it matters' on every tile size; compact time on phone tiles; tags and reposts on bigger ones", () => {
  assert.strictEqual(N.agoText(0, 1e12, "ko", false), "", "no time, no label");
  const now = Date.parse("2026-12-13T12:00:00Z"), at = (h) => now - h * 3600e3;
  assert.strictEqual(N.agoText(at(0.2), now, "ko", false), "방금"); assert.strictEqual(N.agoText(at(5), now, "ko", false), "5시간 전"); assert.strictEqual(N.agoText(at(72), now, "ko", false), "3일 전");
  assert.strictEqual(N.agoText(at(72), now, "ko", true), "3일"); assert.strictEqual(N.agoText(at(5), now, "ko", true), "5시간");
  assert.strictEqual(N.agoText(at(72), now, "en", false), "3d ago"); assert.strictEqual(N.agoText(at(72), now, "en", true), "3d"); assert.strictEqual(N.agoText(at(5), now, "en", true), "5h"); assert.strictEqual(N.agoText(at(0), now, "en", true), "now");
  const D = (sz, narrow, short) => N.densityPlan(sz, narrow, short);
  assert.strictEqual(D("s", true).compactAgo, true); assert.strictEqual(D("s", true).rankInTopic, true, "phone tile: the #rank badge moves to the topic row so it never collides with handle + time");
  assert.strictEqual(D("hero", false).compactAgo, false); assert.strictEqual(D("hero", false).tags, 4); assert.strictEqual(D("m", false).reposts, false); assert.strictEqual(D("l", false).reposts, true); assert.strictEqual(D("l", true).reposts, false);
  assert.strictEqual(D("l", false, true).pillInline, true, "short wide tiles put the topic pill beside the handle"); assert.strictEqual(D("l", true, true).pillInline, false);
  const post = P(1, 5000, 1000, { posted_at: new Date(Date.now() - 72 * 3600e3).toISOString(), gist_ko: "요약 한 줄", why_ko: "이게 중요한 이유", stack: ["GPT-6.3 Astra", "ChatGPT", "gpt-6.3 astra", "x".repeat(40)], open_models: ["Qwen3"] });
  assert.deepStrictEqual(N.tagsOf(post, 4), ["GPT-6.3 Astra", "ChatGPT", "Qwen3"], "deduped, sentence-long values dropped"); assert.deepStrictEqual(N.tagsOf(post, 0), []); assert.deepStrictEqual(N.tagsOf({}, 3), []);
  const js = fs.readFileSync(path.join(__dirname, "..", "news.js"), "utf8"), css = fs.readFileSync(path.join(__dirname, "..", "news.css"), "utf8");
  const ti = js.slice(js.indexOf("function tileInner("), js.indexOf("// the one-tap pill on every tile"));
  assert.ok(/class="nw-ago">' \+ esc\(ago\(p, pl\.compactAgo\)\)/.test(ti) && /postedMs\(p\) \?/.test(ti), "time on every tile (compact on phone tiles), none without a timestamp");
  assert.ok(/\(gist \? '<span class="nw-g">'/.test(ti), "summary on every tile size, none when missing");
  assert.ok(/\(why \? '<span class="nw-wy"><span class="nw-wyl">' \+ esc\(t\.why\) \+ '<\/span><span class="nw-wyt">' \+ esc\(why\)/.test(ti), "'why it matters' callout (label + text) on every tile, none when missing");
  assert.ok(/pl\.rankInTopic \? rank : ""/.test(ti) && /pl\.rankInTopic \? "" : rank/.test(ti), "phone tiles: #rank rides in the topic row, away from handle + time");
  assert.ok(/pl\.pillInline \? topic : ""/.test(ti) && /pl\.pillInline \? "" : topic/.test(ti), "short wide tiles: topic pill beside the handle");
  assert.ok(/tags\.length \? '<span class="nw-tags">'/.test(ti) && /pl\.reposts \? metricHTML\(IC\.rp/.test(ti), "tags + reposts come from the density plan");
  assert.ok(!/sz !== "s" \? '<span class="nw-ago"/.test(js) && !/gist = big \|\|/.test(js), "no size gate on time / summary any more");
  assert.ok(/\.nw-wy \{ display: flex;[^}]*border-left: 3px solid var\(--tacc\)/.test(css) && /\.nw-tile\.sz-s \.nw-g \{[^}]*-webkit-line-clamp: 3/.test(css), "takeaway callout + 3-line phone summary styles");
  assert.ok(/clamp\(wt, 2, 2\)/.test(js) && /tg0\.getBoundingClientRect\(\)\.right/.test(js), "fitTiles sheds tags / lines before it clips");
});
t("NB-598 doodle guide: slide-bar / tile-pill notes are placed before the crowded header notes; sync + language share one note on the rail; no wall note on a one-story slide; targets must be on screen", () => {
  const js = fs.readFileSync(path.join(__dirname, "..", "news.js"), "utf8");
  assert.ok(/var order = rail \? \["controls", "themes", "sync", "auto", "triage", "wall"\]/.test(js), "rail order");
  assert.ok(/G\.syncLang, \{ sides: \["left", "below"\]/.test(js) && /one\("#langToggle"\)/.test(js), "shared header note");
  assert.ok(/if \(slideTiles\.length < 2\) delete s\.wall;/.test(js) && /inView\(one\("#syncBtn"\)\)/.test(js) && /r\.bottom <= dockTop - 6/.test(js), "only visible targets, pill clear of the dock");
  for (const l of ["ko", "en"]) assert.ok(N.I18N ? N.I18N[l].guide.syncLang : true, l);
});
t("NB-598 papers carousel flank arrows sit inside the main card area at ~30% opacity and come to full on hover / focus", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.css"), "utf8");
  assert.ok(/\.ps-side\.prev \{ left: calc\(var\(--ps-gut\) \+ 10px\); \}\s*\.ps-side\.next \{ right: calc\(var\(--ps-gut\) \+ 10px\); \}/.test(css), "pulled inward");
  assert.ok(/\.ps-side \{ opacity: \.3;/.test(css) && /\.ps-side:hover:not\(:disabled\), \.ps-side:focus-visible, \.ps-side:active:not\(:disabled\) \{ opacity: 1; \}/.test(css), "70% transparent at rest, full on hover / focus / press");
});
t("NB-599 news: an empty status / topic filter shows Built's filter empty-state card with a working 'back to default' reset", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "news.js"), "utf8"), css = fs.readFileSync(path.join(__dirname, "..", "news.css"), "utf8");
  const fn = src.slice(src.indexOf("function emptyHTML"), src.indexOf("function render()"));
  assert.ok(fn.includes('<div class="flt-empty glass nw-flt-empty"><div class="es-ico">') && fn.includes('data-nw-reset'), "Built card markup + classes, reset button");
  assert.ok(src.includes(": emptyHTML());") && !src.includes("nw-empty") && !css.includes(".nw-empty"), "the old plain empty box is gone");
  assert.ok(/data-nw-reset[\s\S]*st\.theme = ""; st\.marks = \[\];/.test(src), "reset clears topic + status");
  for (const s of ['emptyH: "고른 조건에 맞는 소식이 없어"', 'emptyReset: "기본 보기로"', 'emptyH: "No stories match this filter"', 'emptyReset: "Back to default"']) assert.ok(src.includes(s), s);
});
// NB-602: detail modal insights (facts chips, numbered insights, caveats) with KO/EN + graceful fallback
const INS = { id: "2131466959531442389", title_ko: "제목", title_en: "Title", gist_ko: "요약", gist_en: "Gist", why_ko: "이유", why_en: "Why",
  facts_ko: [{ label: "Terminal-Bench 4.1", value: "67.3% · 과제당 $4.40" }, { label: "ChatGPT 사용량", value: "3배" }],
  facts_en: [{ label: "Terminal-Bench 4.1", value: "67.3% · $4.40/task" }, { label: "ChatGPT usage", value: "3x" }],
  insights_ko: [{ head: "1/10 비용", body: "Fable보다 싸 <b>." }, { head: "전 종목 압승은 아님", body: "AA 지수는 Fable이 앞서." }, { head: "소리·영상", body: "토큰으로 바로 처리해." }],
  insights_en: [{ head: "1/10 the cost", body: "Cheaper than Fable." }, { head: "Not a sweep", body: "Fable leads AA." }, { head: "Native audio", body: "Sound as tokens." }],
  caveats_ko: ["OpenAI 자체 수치야."], caveats_en: ["OpenAI's own table."] };
t("NB-602 insightHTML renders facts chips, numbered insights and caveats in KO and EN (escaped)", () => {
  const ko = N.insightHTML(INS, "ko"), en = N.insightHTML(INS, "en");
  assert.ok(/<section class="nw-facts n2" aria-label="핵심 수치"><ul><li class="nw-fact"><span>Terminal-Bench 4\.1<\/span><b>67\.3% · 과제당 \$4\.40<\/b><\/li>/.test(ko), "KO fact chip: label above value");
  assert.ok(ko.includes("<h3>핵심 인사이트</h3><ol>") && (ko.match(/<span class="nw-in" aria-hidden="true">\d<\/span>/g) || []).length === 3, "3 numbered insights");
  assert.ok(ko.includes("<b>1/10 비용</b><p>Fable보다 싸 &lt;b&gt;.</p>"), "head + body, html escaped");
  assert.ok(ko.includes("체크할 점</h3><ul><li>OpenAI 자체 수치야.</li></ul>"), "KO caveat callout");
  assert.ok(en.includes('aria-label="Key facts"') && en.includes("<b>67.3% · $4.40/task</b>") && en.includes("<h3>Key insights</h3>") && en.includes("Worth noting</h3>") && en.includes("<li>OpenAI's own table.</li>".replace("'", "&#39;")), "EN labels + content");
  assert.ok(!en.includes("과제당") && !ko.includes("Cheaper"), "each language uses its own fields");
});
t("NB-602 insights fall back across languages, drop malformed items, cap counts, and render nothing without the fields", () => {
  const onlyKo = { id: "1", facts_ko: INS.facts_ko, insights_ko: INS.insights_ko };
  assert.ok(N.insightHTML(onlyKo, "en").includes("과제당"), "EN falls back to KO data");
  assert.ok(N.insightHTML(onlyKo, "en").includes("Key facts"), "but EN labels");
  assert.strictEqual(N.insightHTML({ id: "2", title_ko: "x", gist_ko: "y", why_ko: "z" }, "ko"), "", "legacy row: no empty boxes");
  assert.strictEqual(N.insightHTML({ id: "3", facts_ko: [], insights_ko: [], caveats_ko: [] }, "ko"), "", "empty arrays: nothing");
  const bad = N.insightsOf({ facts_ko: [{ label: "a", value: "" }, { label: "b", value: "1" }, null], insights_ko: [{ head: "h" }, { head: "h2", body: "b2" }], caveats_ko: ["", "c", "d", "e"] }, "ko");
  assert.deepStrictEqual(bad.facts, [{ label: "b", value: "1" }]); assert.deepStrictEqual(bad.insights, [{ head: "h2", body: "b2" }]); assert.deepStrictEqual(bad.caveats, ["c", "d"]);
  const many = N.insightsOf({ facts_en: Array.from({ length: 6 }, (_, i) => ({ label: "l" + i, value: "v" })), insights_en: Array.from({ length: 7 }, (_, i) => ({ head: "h" + i, body: "b" })) }, "en");
  assert.strictEqual(many.facts.length, 4); assert.strictEqual(many.insights.length, 5);
  assert.ok(N.hasInsights(INS) && !N.hasInsights({ id: "9" }));
});
t("NB-602 / Built magazine: News detail is a full-page magazine with insights, why, sources and the adapted post", () => {
  const js = fs.readFileSync(path.join(__dirname, "..", "news.js"), "utf8"), css = fs.readFileSync(path.join(__dirname, "..", "news.css"), "utf8");
  const fn = js.slice(js.indexOf("  function magDetailHTML(p, o)"), js.indexOf("  function detailHTML(p)"));
  const order = ['class="dnav glass"', 'data-nw-close', 'class="mag nw-mag', 'class="mag-head"', 'id="nwTitle"', 'class="mag-lede"', 'class="mag-media', 'class="mag-main"', "ins +", 'class="pull"', 'class="nw-links"', 'class="orig"', "t.viewOnX", 'class="mag-side"', "t.reactions", "data-nw-mark"];
  let at = -1; for (const k of order) { const i = fn.indexOf(k); assert.ok(i > at, "order: " + k); at = i; }
  assert.ok(fn.includes("insightHTML(p, lang)") && fn.includes("t.orig") && fn.includes("t.why") && fn.includes("t.srcs"), "insights, why, sources and adapted-post framing stay in the magazine");
  assert.ok(fn.includes("nw-lkx") && fn.includes("t.xPost"), "an 'original X post' source pill");
  for (const k of ["like", "save", "hide", "share", "back", "viewOnX"]) assert.ok(fn.includes("t." + k), "magazine keeps " + k);
  assert.ok(/i <= 0 \? " disabled"/.test(fn) && /i >= n - 1 \? " disabled"/.test(fn), "prev / next stop at the ends, like Built");
  assert.ok(/document\.body\.classList\.add\("is-detail"\)/.test(js) && /function renderDetailPage/.test(js) && !/id = "nwModal"/.test(js), "detail is a page, not a modal");
  assert.ok(/body\.nw-page\.is-detail \.nw-dock/.test(css), "News dock hides on the magazine page");
  assert.ok(/\.dnav \.nw-ic,/.test(css), "dnav Share / Prev / Next icons have a size (the bar sits outside .nw-mag)");
  assert.ok(/\.nw-fact \{[^}]*backdrop-filter: blur\(10px\)/.test(css) && /\.nw-cav \{[^}]*rgba\(255, 189, 74/.test(css), "glass fact chips, warm caveat callout");
  assert.ok(/\.mag-body \{ max-width: 1200px/.test(fs.readFileSync(path.join(__dirname, "..", "app.css"), "utf8")), "Built magazine grid is the shared layout");
  for (const l of ["ko", "en"]) for (const k of ["srcs", "xPost", "tShare", "orig", "orig0", "back", "viewOnX"]) assert.ok(N.I18N ? N.I18N[l][k] : true, l + " " + k);
});
t("NB-602 share: modal + roomy tiles open app.js's share sheet (same as Built); permalinks /news/[?lang=en]#p=<id> open the story", () => {
  const js = fs.readFileSync(path.join(__dirname, "..", "news.js"), "utf8"), app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8"), css = fs.readFileSync(path.join(__dirname, "..", "news.css"), "utf8");
  assert.strictEqual(N.shareUrlOf("2131466959531442389", "ko", "https://openpick.dev"), "https://openpick.dev/news/#p=2131466959531442389");
  assert.strictEqual(N.shareUrlOf("42", "en", "https://openpick.dev"), "https://openpick.dev/news/?lang=en#p=42");
  assert.strictEqual(N.shareUrlOf("42", "ko", "https://openpick.dev", { "42": { hash: "a" } }), "https://openpick.dev/news/p/42/");
  assert.strictEqual(N.shareUrlOf("42", "en", "https://openpick.dev", { "42": { hash: "a" } }), "https://openpick.dev/news/p/42/en/");
  assert.strictEqual(N.shareUrlOf("99", "ko", "https://openpick.dev", { "42": { hash: "a" } }), "https://openpick.dev/news/#p=99");
  assert.strictEqual(N.hashId("#p=2131466959531442389"), "2131466959531442389"); assert.strictEqual(N.hashId("#n=42"), "42"); assert.strictEqual(N.hashId("#paper=1"), ""); assert.strictEqual(N.hashId(""), "");
  assert.ok(/share: \(id\) => openShare\(id\)/.test(app), "app.js hands its share sheet to the wall");
  assert.ok(/shareBase\(\) \+ \(LANG === "en" \? "\?lang=en" : ""\) \+ "#p=" \+ id/.test(app) && /const shareBase = \(\) => location\.origin \+ FEED\.path/.test(app), "share sheet link = the same /news/#p=<id> permalink");
  assert.ok(/if \(api && api\.share\) return api\.share\(p\.id\);/.test(js) && /navigator\.clipboard\.writeText\(url\)/.test(js) && /document\.execCommand\("copy"\)/.test(js) && /api\.toast\(T\(\)\.copied\)/.test(js), "sheet first, Web Share / clipboard / execCommand fallback with toast");
  assert.ok(js.includes('data-nw-tshare="') && /var tsh = e\.target\.closest\("\[data-nw-tshare\]"\);/.test(js), "tile share button");
  assert.ok(/\.nw-ar \.nw-a\.sh \{ display: none; \}/.test(css) && /body\.nw-page \.sm \{ z-index: 96; \}/.test(css), "share only on roomy tiles; sheet above the modal");
  assert.ok(/var id = readHash\(\); if \(id\) st\.openId = id;/.test(js) && /if \(st\.openId\) \{\s*var openP = byId\(st\.openId\);/.test(js), "deep link opens the magazine on load; render() redraws it after a language switch");
  assert.strictEqual(N.I18N ? N.I18N.ko.copied : "링크를 복사했어", "링크를 복사했어"); assert.strictEqual(N.I18N ? N.I18N.en.copied : "Link copied", "Link copied");
});
t("NB-626: per-topic chips again, each chip showing at most 2 numbered squares (numbered inside the chip) in a sliding window with ellipses", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "news.js"), "utf8"), css = fs.readFileSync(path.join(__dirname, "..", "news.css"), "utf8");
  assert.ok(src.includes("function chipGroupsHTML") && !src.includes("pagerHTML"), "grouped chips are back");
  assert.ok(/if \(groups\[q\]\.name === name\)/.test(src) && !/g && g\.name === name/.test(src), "NB-627: one chip per label, non-consecutive slides merged");
  assert.ok(/\.nw-dots \{[^}]*flex-wrap: nowrap/.test(css), "NB-627: chip row stays on one line (sideways scroll instead of wrapping)");
  assert.ok(!/\.nw-dots \{ display: none !important; \}/.test(css), "NB-628: News category chips stay visible below 900px (Fold7 717px / mobile 390px)");
  assert.ok(/data-nw-go="' \+ i \+ '"/.test(src), "each square targets its slide");
  assert.ok(src.includes('class="nw-ell" data-nw-go='), "ellipsis buttons jump via data-nw-go");
  assert.ok(/syncChips\(!instant\)/.test(src) && src.includes("function syncChips"), "NB-628: chips are updated in place on every slide change");
  assert.ok(css.includes(".nw-grp.on") && css.includes(".nw-ell") && css.includes(".nw-dotb.nw-sq.on"), "chip styles");
  assert.ok(!css.includes(".nw-pager"), "single-pager styles removed");
  // window of 2 inside a chip: 1 2 … by default, … 2 3 … on the chip's 3rd slide, … 9 10 at the end of a 10-slide chip
  const a = src.indexOf("  var CHIP_WIN = 2"), b = src.indexOf("  function chipGroupsHTML()");
  const W = new Function(src.slice(a, b) + "; return chipWindow;")();
  const win = (p, n) => { const w = W(p, n); return [w.start, w.end]; };
  assert.deepStrictEqual(win(0, 10), [0, 1]); assert.deepStrictEqual(win(1, 10), [0, 1]);
  assert.deepStrictEqual(win(2, 10), [1, 2]); assert.deepStrictEqual(win(3, 10), [2, 3]);
  assert.deepStrictEqual(win(9, 10), [8, 9]);
  assert.deepStrictEqual(win(0, 1), [0, 0]); assert.deepStrictEqual(win(1, 2), [0, 1]);
});
t("NB-625: a mixed-topic slide is labelled with the theme of its newest post, never the mixed fallback", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "news.js"), "utf8");
  assert.ok(!/slideName\(sl\) \{ return sl\.mixed/.test(src), "no mixed fallback in slide labels");
  const a = src.indexOf("  function slideTheme(sl)"), b = src.indexOf("  function slideAcc(sl)");
  const ST = new Function(src.slice(a, b) + "; return slideTheme;")();
  assert.strictEqual(ST({ theme: "업계 동향", posts: [{ theme: "업계 동향" }] }), "업계 동향");
  assert.strictEqual(ST({ theme: "", mixed: true, posts: [{ theme: "연구·벤치마크" }, { theme: "업계 동향" }] }), "연구·벤치마크");
  assert.strictEqual(ST({ theme: "", mixed: true, posts: [{}, { theme: "업계 동향" }] }), "업계 동향");
});

// Round 5: the collector stores Korean link labels ("관련 X 글" ...); EN News detail must not show them in Korean.
t("Round 5: News detail link labels follow the language (EN 'Related X posts', KO '관련 X 글')", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "news.js"), "utf8");
  assert.ok(src.includes('relatedX: "Related X posts"'));
  assert.ok(src.includes('relatedX: "관련 X 글"'));
  const a = src.indexOf("  var LINK_LABEL_EN = ["), b = src.indexOf("  // ---------- detail ----------");
  assert.ok(a > 0 && b > a, "linkTitle helper present");
  const mk = (lang) => new Function("T", src.slice(a, b) + "\nreturn linkTitle;")(() => ({ relatedX: lang === "en" ? "Related X posts" : "관련 X 글" }));
  const en = mk("en"), ko = mk("ko");
  assert.strictEqual(en({ title: "관련 X 글" }, "en"), "Related X posts");
  assert.strictEqual(ko({ title: "관련 X 글" }, "ko"), "관련 X 글");
  const cases = {
    "Lex Fridman X 전체 영상": "Lex Fridman X full video",
    "OpenAI Daybreak for Cryptography 안내": "OpenAI Daybreak for Cryptography announcement",
    "Google 2026 연구 결산 스레드": "Google 2026 research recap thread",
    "인용된 원글": "Quoted original post",
    "arXiv:2609.39827 논문": "arXiv:2609.39827 paper",
    "Jeremy Howard 원문 포스트": "Jeremy Howard original post",
    "Kaggle Benchmark Fund 발표": "Kaggle Benchmark Fund announcement",
    "인용된 Gavin Weinberg 논평": "Quoted commentary by Gavin Weinberg",
    "GitHub Changelog 공식 공지": "GitHub Changelog official announcement",
    "a16z Charts of the Break 원문": "a16z Charts of the Break original",
    "Fireworks AI MiniMax M4 SII 심층 분석": "Fireworks AI MiniMax M4 SII deep dive",
    "Modal-Bench 공식 스레드": "Modal-Bench official thread",
  };
  for (const [k, v] of Object.entries(cases)) { assert.strictEqual(en({ title: k }, "en"), v, k); assert.strictEqual(ko({ title: k }, "ko"), k, "KO keeps " + k); }
  // a genuine Korean source headline is left as written; English titles are untouched
  const head = "첫발 뗀 '모두의 AI'…내년 프런티어급 '독자 AI' 개발에 4.6조 베팅";
  assert.strictEqual(en({ title: head }, "en"), head);
  assert.strictEqual(en({ title: "Meet Skydive | OpenAI" }, "en"), "Meet Skydive | OpenAI");
  assert.ok(/var lt = linkTitle\(l, lang\)/.test(src), "detail modal renders the localized link title");
  assert.ok(!/l\.title\.length > 46/.test(src), "detail modal no longer prints the raw stored title");
});

t("Built carousel pauses auto-advance while the mouse is over the card, and skips coarse pointers", () => {
  const app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  assert.ok(/hover: false/.test(app) && /!car\.hover/.test(app), "running() holds while hovered");
  assert.ok(/matchMedia\("\(pointer: coarse\)"\)/.test(app) && /closest\("#card, \.car-card"\)/.test(app), "hover pause is mouse-only and scoped to the carousel card");
  assert.ok(/car\.hover = true/.test(app) && /car\.hover = false/.test(app), "mouse leave resumes");
  assert.ok(/!car\.paused && !car\.holding && !car\.hover/.test(app), "explicit pause and press-hold still work");
});

console.log("news: " + n + " passed");
