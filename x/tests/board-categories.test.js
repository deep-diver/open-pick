// node x/tests/board-categories.test.js
// Round 15: Built Board "분류" dropdown lists canonical category groups (KO + EN), filters by group, and never lists an empty group.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const X = path.join(__dirname, "..");
const rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };

const src = rd("app.js");
const H_START = "  // Round 15: Built Board";
function helpers() {
  const a = src.indexOf(H_START);
  assert.ok(a > 0, "app.js has the Round 15 category group helpers");
  const end = src.indexOf("  // \"Theme · Category\"", a);
  assert.ok(end > a, "helper block ends before kickerOf");
  const block = src.slice(a, end);
  return new Function("FEED", "LANG", block + "\nreturn { CAT_GROUPS, CAT_GROUP_MEMBERS, CAT_GROUP_OF, catGroupId, catGroupLabel, boardGroupOf, boardGroups, catName, kickerOf: null };")({ id: "built" }, "ko");
}
const M = helpers();
const HANGUL = /[\uac00-\ud7a3]/;

// The 69 raw categories on the 405 live Built posts (snapshot 2026-12-25), with counts.
const LIVE = {
  "3D/그래픽": 68, "영상/모션": 65, "개발 도구": 62, "게임 개발": 57, "로컬 추론": 39, "생활 앱": 18, "리서치/개인": 13, "이미지 생성": 9,
  "디자인/UI": 4, "트레이딩": 3, "영상/애니": 3, "오디오/음악": 3, "영상/광고": 2, "영상/애니메이션": 2, "영상 생성": 2, "모델 비교": 2,
  "3D/영상": 1, "생산성/워크플로": 1, "3D/인터랙티브": 1, "게임/시뮬레이션": 1, "3D/CAD": 1, "3D/시뮬레이션": 1, "로컬/오픈소스": 1,
  "에이전트/자동화": 1, "대시보드/자동화": 1, "3D/비교": 1, "게임/에이전트": 1, "영상/뮤직비디오": 1, "시뮬레이션": 1, "영상/보정": 1,
  "로컬 추론·에이전트": 1, "UI/인터랙션": 1, "원샷 코딩·3D": 1, "과학/연구": 1, "하드웨어/공학": 1, "보안·에이전트": 1, "3D 시뮬레이션·코드": 1,
  "영상 생성·프롬프트": 1, "웹 디자인·3D": 1, "VFX·영상": 1, "3D 웹·영상": 1, "학습/파인튜닝": 1, "에이전트 워크플로": 1, "3D/캐릭터": 1,
  "GPU 커널·벤치마크": 1, "GPU 커널·최적화": 1, "3D 게임·웹": 1, "과학·바이오 에이전트": 1, "음성·프롬프트 워크플로": 1, "로보틱스·자율 제어": 1,
  "프로그래밍 언어·벤치마크": 1, "하드웨어·원격 제어": 1, "리서치/과학": 1, "하드웨어/IoT": 1, "데이터/SQL": 1, "저수준 최적화·어셈블리": 1,
  "디자인/폰트": 1, "마케팅/SEO": 1, "앱 개발": 1, "음악/영상": 1, "음악/오디오": 1, "웹/디자인": 1, "웹/UI": 1, "웹 데모": 1,
  "모바일 앱": 1, "모델 학습": 1, "비즈니스 자동화": 1, "웹 디자인": 1, "의료/개인 도구": 1,
};
const livePosts = () => Object.entries(LIVE).flatMap(([category, k]) => Array.from({ length: k }, () => ({ category })));

t("live snapshot has 69 raw categories and 405 posts", () => {
  assert.strictEqual(Object.keys(LIVE).length, 69);
  assert.strictEqual(Object.values(LIVE).reduce((a, b) => a + b, 0), 405);
});

t("canonical groups are a small fixed set with KO and EN labels, and EN labels have no Hangul", () => {
  const ids = M.CAT_GROUPS.map((g) => g.id);
  assert.strictEqual(new Set(ids).size, ids.length, "group ids unique");
  assert.ok(ids.length >= 8 && ids.length <= 12, "about 8-10 groups, got " + ids.length);
  for (const g of M.CAT_GROUPS) {
    assert.ok(g.ko && HANGUL.test(g.ko), g.id + " has a Korean label");
    assert.ok(g.en && !HANGUL.test(g.en), g.id + " English label has no Hangul: " + g.en);
  }
});

t("every live raw category maps explicitly to a canonical group", () => {
  for (const c of Object.keys(LIVE)) assert.ok(M.CAT_GROUP_OF[c], "mapped: " + c);
  const known = new Set(M.CAT_GROUPS.map((g) => g.id));
  for (const p of livePosts()) assert.ok(known.has(M.catGroupId(p)), p.category);
});

t("fragmented 3D, video, web/design and audio labels collapse into one group each", () => {
  const g = (category) => M.catGroupId({ category });
  for (const c of ["3D/그래픽", "3D/시뮬레이션", "3D 시뮬레이션·코드", "3D/영상", "3D/그래픽", "3D/CAD", "3D 웹·영상"]) assert.strictEqual(g(c), "3d", c);
  for (const c of ["영상 생성", "영상/애니", "영상/애니메이션", "영상/모션", "영상/광고"]) assert.strictEqual(g(c), "video", c);
  for (const c of ["웹/UI", "웹/디자인", "웹 디자인", "디자인/UI"]) assert.strictEqual(g(c), "design", c);
  for (const c of ["오디오/음악", "음악/오디오", "음악/영상"]) assert.strictEqual(g(c), "audio", c);
});

t("dropdown groups cover all 405 posts, each listed group is non-empty, and group counts sum to the scope", () => {
  const posts = livePosts();
  const groups = M.boardGroups(posts);
  assert.ok(groups.length <= 11, "no raw fragmentation: " + groups.length);
  assert.ok(groups.length >= 8);
  for (const g of groups) assert.ok(g.n >= 1, g.id);
  assert.strictEqual(groups.reduce((a, g) => a + g.n, 0), 405);
  const ids = groups.map((g) => g.id);
  assert.ok(!ids.includes("other"), "live posts all land in a named group");
  // filtering by each listed group returns exactly its count, never an empty result
  for (const g of groups) {
    const hit = posts.filter((p) => M.catGroupId(p) === M.boardGroupOf(g.id));
    assert.strictEqual(hit.length, g.n, g.id);
    assert.ok(hit.length > 0);
  }
  // the old exact match on "3D/시뮬레이션" found 1 post; the group finds every 3D post
  const three = posts.filter((p) => M.catGroupId(p) === "3d");
  assert.ok(three.length > LIVE["3D/시뮬레이션"]);
  assert.ok(three.some((p) => p.category === "3D/시뮬레이션") && three.some((p) => p.category === "3D/그래픽"));
});

t("zero-count groups are omitted from the dropdown", () => {
  const groups = M.boardGroups([{ category: "3D/시뮬레이션" }, { category: "3D/그래픽" }, { category: "트레이딩" }]);
  assert.deepStrictEqual(groups, [{ id: "3d", n: 2 }, { id: "trading", n: 1 }]);
  assert.deepStrictEqual(M.boardGroups([]), []);
});

t("an older raw category selection resolves to its group; unknown values fall back to all", () => {
  assert.strictEqual(M.boardGroupOf("3D/시뮬레이션"), "3d");
  assert.strictEqual(M.boardGroupOf("영상/애니"), "video");
  assert.strictEqual(M.boardGroupOf("design"), "design");
  assert.strictEqual(M.boardGroupOf("*"), "*");
  assert.strictEqual(M.boardGroupOf(""), "*");
});

t("new free-text categories fall back by keyword, then theme, and never become their own option", () => {
  assert.strictEqual(M.catGroupId({ category: "3D/홀로그램" }), "3d");
  assert.strictEqual(M.catGroupId({ category: "영상/숏폼" }), "video");
  assert.strictEqual(M.catGroupId({ category: "게임/퍼즐" }), "game");
  assert.strictEqual(M.catGroupId({ category: "무언가", theme: "로컬·오픈소스 추론" }), "local");
  assert.strictEqual(M.catGroupId({ category: "무언가", theme: "" }), "other");
  const groups = M.boardGroups([{ category: "3D/홀로그램" }, { category: "무언가" }]);
  assert.deepStrictEqual(groups.map((g) => g.id), ["3d", "other"]);
});

t("card/detail category labels use the canonical group in both languages", () => {
  assert.ok(src.includes('ct = FEED.id !== "news" && p.category ? catGroupLabel(catGroupId(p), LANG) : catName(p.category)'), "kicker uses group label");
  for (const c of Object.keys(LIVE)) {
    const id = M.catGroupId({ category: c });
    assert.strictEqual(M.catGroupLabel(id, "ko"), M.CAT_GROUPS.find((g) => g.id === id).ko);
    assert.ok(!HANGUL.test(M.catGroupLabel(id, "en")), c);
  }
});

t("board renders group options with live counts and filters by group; News keeps raw categories", () => {
  assert.ok(src.includes("const groups = boardGroups(scope);"));
  assert.ok(src.includes('catGroupLabel(g.id, LANG) + " (" + g.n + ")"'), "live (N) counts");
  assert.ok(src.includes("catGroupId(p) === cat"), "board filters by canonical group");
  assert.ok(!src.includes('const cats = ["*", ...new Set(POSTS.map((p) => p.category).filter(Boolean))];\n    const shown'), "raw category list removed from Built board");
  assert.ok(src.includes('FEED.id !== "news"'), "grouping is Built-only");
});

t("app.js?v=91 is referenced by the pages that load app.js", () => {
  for (const f of ["index.html", "built/index.html", "news/index.html"]) assert.ok(rd(f).includes("app.js?v=91"), f);
});


// Round 16: Built Board card badges use the same canonical group label as the "분류" dropdown.
function badgeFn(feedId, lang) {
  const a = src.indexOf("  // Round 16: Built Board card badge");
  assert.ok(a > 0, "app.js has the Round 16 board badge helper");
  const end = src.indexOf("  function cardSmall", a);
  const themes = { "로컬·오픈소스 추론": "Local & open-source AI", "게임·3D·영상 창작": "Games, 3D & video", "개발 도구·에이전트": "Dev tools & agents", "생활·개인 도구": "Everyday & personal tools", "트레이딩/홍보성": "Trading", "기타": "Other" };
  const themeName = (th) => (th ? (lang === "en" ? themes[th] || th : th) : "");
  const clsLabel = () => "cls";
  return new Function("FEED", "LANG", "themeName", "clsLabel", MBLOCK + "\n" + src.slice(a, end) + "\nreturn boardCardBadge;")({ id: feedId }, lang, themeName, clsLabel);
}
const MBLOCK = (() => { const a = src.indexOf(H_START); return src.slice(a, src.indexOf("  // \"Theme · Category\"", a)); })();

t("Round 16: Built Board card badge equals the dropdown group label in KO and EN for every live category", () => {
  for (const lang of ["ko", "en"]) {
    const badge = badgeFn("built", lang);
    for (const c of Object.keys(LIVE)) {
      const p = { category: c, theme: "게임·3D·영상 창작" };
      const want = M.catGroupLabel(M.catGroupId(p), lang);
      assert.strictEqual(badge(p), want, lang + " " + c);
      if (lang === "en") assert.ok(!HANGUL.test(badge(p)), "EN badge untranslated: " + c);
    }
    // filtering by a group: every card in that group carries exactly that group's label
    for (const g of M.boardGroups(livePosts())) {
      const label = M.catGroupLabel(g.id, lang);
      for (const c of Object.keys(LIVE)) if (M.catGroupId({ category: c }) === g.id) assert.strictEqual(badge({ category: c }), label);
    }
  }
  assert.ok(src.includes('<span class="tag-theme">${esc(boardCardBadge(p, rank))}</span>'), "board card renders the badge helper");
});

t("Round 16: News board cards and the catch-up top 3 keep the broad theme badge", () => {
  const news = badgeFn("news", "en");
  assert.strictEqual(news({ category: "3D/그래픽", theme: "개발 도구·에이전트" }), "Dev tools & agents");
  const top3 = badgeFn("built", "ko");
  assert.strictEqual(top3({ category: "3D/그래픽", theme: "게임·3D·영상 창작" }, "01"), "게임·3D·영상 창작");
  assert.strictEqual(top3({ category: "3D/그래픽", theme: "게임·3D·영상 창작" }), "3D/그래픽");
});

console.log("board-categories: " + n + " tests passed");
