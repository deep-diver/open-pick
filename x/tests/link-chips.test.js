// node x/tests/link-chips.test.js
// Round 14: X link chips (x.com host, @handle labels) and Built detail cross-section link deduplication (Qotion).
const assert = require("assert");
const fs = require("fs"), path = require("path"), vm = require("vm");
const X = path.join(__dirname, "..");
const rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };

const H_START = "  // Round 14: link chips.";
function helpers(file) {
  const src = rd(file);
  const a = src.indexOf(H_START);
  assert.ok(a > 0, file + " has the Round 14 link helpers");
  const b = src.indexOf("\n  }\n", src.indexOf("function dedupeLinks(list)", a)) + 5;
  return new Function(src.slice(a, b) + "\nreturn { normHost, linkHost, chipHost, canonLink, xStatusOf, xChipLabel, dedupeLinks, isRawXLabel };")();
}
const FILES = ["app.js", "make.js", "news.js", "all.js", "all-native.js"];

t("every link-rendering file carries the same helper block", () => {
  const blocks = FILES.map((f) => { const s = rd(f); const a = s.indexOf(H_START); const b = s.indexOf("\n  }\n", s.indexOf("function dedupeLinks(list)", a)) + 5; return s.slice(a, b); });
  for (let i = 1; i < blocks.length; i++) assert.strictEqual(blocks[i], blocks[0], FILES[i] + " helpers match app.js");
});

for (const f of FILES) {
  const M = helpers(f);
  t(f + ": displayed host twitter.com / mobile.twitter.com -> x.com", () => {
    assert.strictEqual(M.chipHost({ url: "https://twitter.com/a/status/1", domain: "twitter.com" }), "x.com");
    assert.strictEqual(M.chipHost({ url: "https://mobile.twitter.com/a/status/1", domain: "mobile.twitter.com" }), "x.com");
    assert.strictEqual(M.chipHost({ url: "http://www.twitter.com/a/status/1" }), "x.com");
    assert.strictEqual(M.chipHost({ url: "https://x.com/a/status/1", domain: "x.com" }), "x.com");
    assert.strictEqual(M.chipHost({ url: "https://github.com/a/b", domain: "github.com" }), "github.com");
    assert.strictEqual(M.linkHost("https://mobile.twitter.com/a/status/1"), "x.com");
  });
  t(f + ": @handle extraction rejects i, web, numeric segments and handles over 15 chars", () => {
    assert.strictEqual(M.xStatusOf("https://twitter.com/jacobli99/status/123").handle, "jacobli99");
    assert.strictEqual(M.xStatusOf("https://x.com/algo_diver/statuses/123").handle, "algo_diver");
    assert.strictEqual(M.xStatusOf("https://x.com/i/status/123").handle, "");
    assert.strictEqual(M.xStatusOf("https://x.com/i/web/status/123").handle, "");
    assert.strictEqual(M.xStatusOf("https://twitter.com/web/status/123").handle, "");
    assert.strictEqual(M.xStatusOf("https://x.com/1234567890/status/123").handle, "");
    assert.strictEqual(M.xStatusOf("https://x.com/abcdefghijklmnop/status/123").handle, ""); // 16 chars
    assert.strictEqual(M.xStatusOf("https://x.com/abcdefghijklmno/status/123").handle, "abcdefghijklmno"); // 15 chars
    assert.strictEqual(M.xStatusOf("https://github.com/a/status/1"), null);
    assert.strictEqual(M.xStatusOf("https://x.com/jacobli99"), null);
  });
  t(f + ": generic and raw-URL X labels become @handle · related, descriptive labels stay", () => {
    const ko = "관련 X 글", en = "Related X post";
    assert.strictEqual(M.xChipLabel("https://twitter.com/jacobli99/status/1", "관련 X 글", ko), "@jacobli99 · 관련 X 글");
    assert.strictEqual(M.xChipLabel("https://x.com/jacobli99/status/1", "Related X posts", en), "@jacobli99 · Related X post");
    assert.strictEqual(M.xChipLabel("https://x.com/jacobli99/status/1", "", ko), "@jacobli99 · 관련 X 글");
    assert.strictEqual(M.xChipLabel("https://x.com/jacobli99/stat…", "x", ko), "x"); // not a status URL: untouched
    assert.strictEqual(M.xChipLabel("https://x.com/jacobli99/status/1", "x.com/jacobli99/stat…", ko), "@jacobli99 · 관련 X 글");
    assert.strictEqual(M.xChipLabel("https://x.com/jacobli99/status/1", "https://twitter.com/jacobli99/status/1", en), "@jacobli99 · Related X post");
    assert.strictEqual(M.xChipLabel("https://x.com/i/status/21355", "x.com/i/status/21355…", ko), "관련 X 글");
    assert.strictEqual(M.xChipLabel("https://x.com/i/status/21355", "관련 X 글", en), "Related X post");
    assert.strictEqual(M.xChipLabel("https://x.com/123456/status/1", "관련 X 글", ko), "관련 X 글");
    assert.strictEqual(M.xChipLabel("https://x.com/simonw/status/1", "Modal-Bench 공식 스레드", ko), "Modal-Bench 공식 스레드");
    assert.strictEqual(M.xChipLabel("https://github.com/a/b", "관련 X 글", ko), "관련 X 글");
  });
  t(f + ": canonical key ignores scheme, www., twitter host, trailing slash, hash and tracking params", () => {
    const k = M.canonLink("https://github.com/fastestdevalive/qotion");
    for (const u of ["http://github.com/fastestdevalive/qotion", "https://www.github.com/fastestdevalive/qotion/", "https://GitHub.com/fastestdevalive/qotion#readme", "https://github.com/fastestdevalive/qotion/?utm_source=x&ref_src=twsrc"]) assert.strictEqual(M.canonLink(u), k, u);
    assert.strictEqual(M.canonLink("http://mobile.twitter.com/A/status/1/"), M.canonLink("https://x.com/A/status/1"));
    assert.notStrictEqual(M.canonLink("https://github.com/a/b"), M.canonLink("https://github.com/a/c"));
    assert.deepStrictEqual(M.dedupeLinks([{ url: "http://github.com/a/b" }, { url: "https://github.com/a/b/" }]).map((l) => l.url), ["https://github.com/a/b/"]);
  });
}

// ---------- Built detail: Qotion-style cross-section dedupe ----------
function loadMake() {
  const win = {};
  const ctx = { window: win, document: { documentElement: { lang: "ko" }, addEventListener() {}, getElementById() { return null; }, querySelector() { return null; } }, navigator: {}, location: { hash: "" }, localStorage: { getItem() { return null; }, setItem() {} }, console, URL, URLSearchParams };
  vm.createContext(ctx); vm.runInContext(rd("make.js"), ctx);
  return win.OPMake;
}
// run the real renderDetail() section code from app.js against a post
function detailSections(p, MK) {
  const src = rd("app.js");
  const hs = src.indexOf(H_START), he = src.indexOf("\n  }\n", src.indexOf("function dedupeLinks(list)", hs)) + 5;
  const cs = src.indexOf("  const chipLabel = (l) =>"), ce = src.indexOf("  const modelChip = ", cs);
  const ms = src.indexOf("  const modelChip = "), me = src.indexOf("  const isGen = ", ms);
  const ds = src.indexOf("    const mkPlan ="), de = src.indexOf("    const linksHTML =", ds); const de2 = src.indexOf("\n", de);
  assert.ok(ds > 0 && de > ds, "renderDetail computes the cross-section plan");
  const L = { relatedX: "관련 X 글", refsModels: "오픈 모델", refsProjects: "오픈소스 프로젝트", linksLabel: "관련 링크", hfCollection: "Hugging Face 컬렉션" };
  const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const code = src.slice(hs, he) + "\n" + src.slice(cs, ce) + "\n" + src.slice(ms, me) + "\n" + src.slice(ds, de2) + "\nreturn { refsHTML, linksHTML };";
  const out = new Function("p", "L", "esc", "window", code)(p, L, esc, { OPMake: MK });
  return out;
}
const QOTION = {
  id: "2135988837897973963", url: "https://x.com/fastestdevalive/status/2135988837897973963", author_handle: "fastestdevalive",
  tools: [{ key: "claude", name: "Claude" }],
  make: { steps_ko: ["GitHub에서 fastestdevalive/qotion 저장소를 내려받아."], links: [{ url: "https://github.com/fastestdevalive/qotion", label_ko: "Qotion GitHub 저장소", label_en: "Qotion GitHub repo", kind: "repo" }], sources: ["https://x.com/fastestdevalive/status/2135988837897973963", "https://github.com/fastestdevalive/qotion"] },
  open_models: [], open_source_projects: [{ name: "qotion", repo_url: "https://github.com/fastestdevalive/qotion" }],
  links: [{ url: "http://github.com/fastestdevalive/qotion", title: "fastestdevalive/qotion", domain: "github.com" }],
};

t("Qotion: the repo shows once (따라 만들기), not again in 참고한 곳, 오픈소스 프로젝트 or 관련 링크", () => {
  const MK = loadMake();
  const plan = MK.detailLinks(QOTION);
  assert.deepStrictEqual(Array.from(plan.links, (l) => l.url), ["https://github.com/fastestdevalive/qotion"]);
  assert.deepStrictEqual(Array.from(plan.sources), ["https://x.com/fastestdevalive/status/2135988837897973963"], "source repeating the make link is dropped");
  const make = MK.detailHTML(QOTION);
  const makeHrefs = [...make.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.strictEqual(makeHrefs.filter((u) => /qotion/.test(u)).length, 1, "make section links the repo once");
  const { refsHTML, linksHTML } = detailSections(QOTION, MK);
  assert.strictEqual(refsHTML, "", "오픈소스 프로젝트 section hidden when its only repo is already shown above");
  assert.strictEqual(linksHTML, "", "관련 링크 hidden when empty after dedupe (http vs https)");
});

t("Built detail keeps destinations that are not shown earlier, and dedupes within 관련 링크", () => {
  const MK = loadMake();
  const p = JSON.parse(JSON.stringify(QOTION));
  p.open_source_projects.push({ name: "other", repo_url: "https://github.com/someone/other" });
  p.links.push({ url: "https://example.com/post", title: "Example", domain: "example.com" }, { url: "http://www.example.com/post/", title: "example.com", domain: "example.com" }, { url: "https://github.com/someone/other/", title: "someone/other", domain: "github.com" });
  const { refsHTML, linksHTML } = detailSections(p, MK);
  assert.ok(/someone\/other|other/.test(refsHTML) && !/qotion/.test(refsHTML), "new repo kept, repeated repo dropped");
  assert.ok(/example\.com\/post/.test(linksHTML), "unrelated link kept");
  assert.strictEqual((linksHTML.match(/example\.com\/post/g) || []).length, 1, "same destination listed once in 관련 링크");
  assert.ok(!/someone\/other/.test(linksHTML), "related link repeating a project chip dropped");
  assert.ok(/관련 링크/.test(linksHTML));
});

t("Built detail: when 따라 만들기 does not render, its hidden sources do not suppress later sections", () => {
  const MK = loadMake();
  const p = { id: "1", url: "https://x.com/a/status/1", make: { sources: ["https://github.com/a/b"] }, open_source_projects: [], links: [{ url: "https://github.com/a/b", title: "a/b", domain: "github.com" }] };
  assert.strictEqual(MK.detailHTML(p), "");
  const { linksHTML } = detailSections(p, MK);
  assert.ok(/github\.com\/a\/b/.test(linksHTML));
});

t("wiring: chips print chipHost and X labels; detail sections use the shared plan", () => {
  for (const f of ["app.js", "all-native.js"]) assert.ok(/<b>\$\{esc\(chipHost\(l\)\)\}<\/b>/.test(rd(f)), f + " chip host");
  assert.ok(/esc\(chipHost\(l\)\)/.test(rd("news.js")), "news pill host");
  assert.ok(/xPillLabel\(l\)/.test(rd("all.js")), "/all/ pills");
  assert.ok(/window\.OPMake\.detailLinks\(p\)/.test(rd("app.js")) && /detailLinks, canonLink \};/.test(rd("make.js")));
  assert.ok(!/shownLinks/.test(rd("app.js") + rd("make.js")), "no Round 13 side-channel");
});

t("cache versions bumped for the Round 14 files", () => {
  for (const f of ["index.html", "built/index.html", "news/index.html"]) assert.ok(rd(f).includes("app.js?v=93") && (f === "news/index.html" || rd(f).includes("make.js?v=4")), f);
  assert.ok(rd("news/index.html").includes("/news.js?v=32"));
  const all = rd("all/index.html");
  for (const a of ["/news.js?v=32", "/make.js?v=4", "/all-native.js?v=6", "/all.js?v=29"]) assert.ok(all.includes(a), a);
});

console.log("link-chips: " + n + " passed");
