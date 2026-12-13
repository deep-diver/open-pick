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
t("weights are softened and clamped to maxRatio", () => {
  const w = N.tileWeights(FEED, { power: 0.55, maxRatio: 8 });
  const mx = Math.max(...w), mn = Math.min(...w);
  assert.ok(mx / mn <= 8 + 1e-9, "ratio " + mx / mn);
  assert.ok(w[0] > w[1] && w[1] > w[2], "order kept at the top");
  const raw = N.traction(FEED[0]) / N.traction(FEED[12]);
  assert.ok(mx / mn < raw, "softer than raw traction");
});
t("squarify fills the rectangle exactly with no overlaps", () => {
  const ws = N.tileWeights(FEED);
  const R = N.squarify(ws, { x: 0, y: 0, w: 1300, h: 800 });
  assert.strictEqual(R.length, FEED.length);
  const tot = R.reduce((s, r) => s + area(r), 0);
  assert.ok(Math.abs(tot - 1300 * 800) < 1, "area " + tot);
  for (let i = 0; i < R.length; i++) {
    const r = R[i];
    assert.ok(r.x >= -1e-6 && r.y >= -1e-6 && r.x + r.w <= 1300 + 1e-6 && r.y + r.h <= 800 + 1e-6, "inside " + i);
    for (let j = i + 1; j < R.length; j++) assert.ok(overlap(r, R[j]) < 1e-3, "overlap " + i + "/" + j);
  }
  const sum = ws.reduce((a, b) => a + b, 0);
  R.forEach((r, i) => assert.ok(Math.abs(area(r) / (1300 * 800) - ws[i] / sum) < 1e-6, "proportional " + i));
});
t("squarify edge cases", () => {
  assert.deepStrictEqual(N.squarify([], { x: 0, y: 0, w: 10, h: 10 }), []);
  const one = N.squarify([5], { x: 0, y: 0, w: 300, h: 200 });
  assert.deepStrictEqual(one, [{ x: 0, y: 0, w: 300, h: 200 }]);
});
t("desktop wall: every tile legible, biggest clearly bigger than smallest", () => {
  const L = N.layoutWall(FEED, 1320, { minW: 210, minH: 146, hMin: 660, hMax: 1848 });
  assert.ok(L.ok, "min tile reached");
  const as = L.rects.map(area);
  assert.ok(Math.max(...as) / Math.min(...as) >= 4, "proportional spread " + Math.max(...as) / Math.min(...as));
  assert.strictEqual(as.indexOf(Math.max(...as)), 0, "the #1 post gets the biggest tile");
  L.rects.forEach((r) => assert.ok(r.w >= 210 - 1e-6 && r.h >= 146 - 1e-6));
});
t("fold-width wall (680px) also satisfies the minimum tile", () => {
  const L = N.layoutWall(FEED, 680, { minW: 166, minH: 126, hMin: 680, hMax: 2040 });
  assert.ok(L.ok);
  assert.ok(L.height <= 2040);
});
t("layoutWall with no posts", () => { assert.strictEqual(N.layoutWall([], 1000).rects.length, 0); });
t("heat tiers: top 20% hot, next 40% mid, the rest quiet; heat 1..0", () => {
  const H = N.heatTiers(FEED);
  const c = { hot: 0, mid: 0, quiet: 0 };
  Object.values(H).forEach((h) => c[h.tier]++);
  assert.deepStrictEqual(c, { hot: 3, mid: 5, quiet: 5 });
  assert.strictEqual(H["1"].rank, 1); assert.strictEqual(H["1"].heat, 1); assert.strictEqual(H["13"].heat, 0);
  assert.strictEqual(N.heatTiers([P(1, 5, 5)])["1"].tier, "hot");
});
t("size classes", () => {
  assert.strictEqual(N.sizeClass(600, 400), "xl"); assert.strictEqual(N.sizeClass(320, 220), "l");
  assert.strictEqual(N.sizeClass(230, 160), "m"); assert.strictEqual(N.sizeClass(180, 130), "s");
});
t("phone bento: no holes, lone tiles go full width, pairs share a height", () => {
  const list = N.sortPosts(FEED, "heat"), H = N.heatTiers(FEED);
  for (const cols of [1, 2]) {
    const S = N.bentoSpans(list, H, cols);
    assert.strictEqual(S.length, list.length);
    // row-major simulation: every row is filled completely
    let col = 0, rowH = 0;
    S.forEach((s) => {
      if (s.c === cols) { assert.strictEqual(col, 0, "full-width tile starts a row"); return; }
      if (col === 0) { rowH = s.r; col = 1; } else { assert.strictEqual(s.r, rowH, "pair heights match"); col = 0; }
    });
    assert.strictEqual(col, 0, "no half row left");
  }
  const S2 = N.bentoSpans(list, H, 2);
  assert.strictEqual(S2[0].c, 2); assert.ok(S2[0].r >= 4, "hot is big");
  // odd one out before a hot tile
  const odd = N.bentoSpans([P(20, 1, 1), P(21, 9e4, 1)], { 20: { tier: "quiet" }, 21: { tier: "hot" } }, 2);
  assert.deepStrictEqual(odd.map((s) => s.c), [2, 2]);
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
t("news page wiring: preview-gated shell + wall assets, make.js left out", () => {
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
console.log("news: " + n + " passed");
