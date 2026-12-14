// node x/tests/tagline.test.js
// NB-608: every view opens with the same gradient two-line hero as Built (Papers / All slim hero, News + Home + Built existing hero).
const assert = require("assert");
const fs = require("fs"), path = require("path");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };
const X = path.join(__dirname, ".."), rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");

t("Papers and All carry the slim gradient hero in the header; News, Home and Built keep their own hero; the small tagline is gone", () => {
  for (const f of ["papers/index.html", "all/index.html"]) { const h = rd(f); assert.ok(/<div class="hero-main hero-slim">\s*<div class="hero-copy">\s*<h1 class="hero-2l" id="heroH1">[^<]*<span class="grad">[^<]+<\/span><\/h1>/.test(h), f); assert.ok(!h.includes("view-tag"), f); }
  assert.ok(/<h1 class="hero-2l">[^<]*<span class="grad">[^<]+<\/span><\/h1>/.test(rd("news/index.html")) && !rd("news/index.html").includes("view-tag"));
  for (const f of ["index.html", "built/index.html"]) assert.ok(!rd(f).includes("view-tag") && rd(f).includes("진짜 만든 것"), f);
  assert.ok(!rd("app.css").includes("view-tag"));
});
t("KO copy in the markup, EN copy set by each view's language switch", () => {
  assert.ok(rd("papers/index.html").includes('에이전트 AI 논문만, <span class="grad">하루 최대 5편</span>'));
  assert.ok(rd("all/index.html").includes('Built·Papers·News를 <span class="grad">한 캐러셀에</span>'));
  assert.ok(rd("news/index.html").includes('공식 발표와 <span class="grad">AI 연구자들의 의견만</span>'));
  assert.ok(rd("papers", "papers.js").includes('Only agentic AI papers, <span class="grad">five a day at most</span>'));
  assert.ok(rd("all.js").includes('Built, Papers and News, <span class="grad">in one carousel</span>'));
  assert.ok(rd("feed.js").includes("Official AI announcements <span class=\"grad\">and researchers\\' takes</span>") && rd("feed.js").includes('공식 발표와 <span class="grad">AI 연구자들의 의견만</span>'));
});
t("styles: the hero is no longer hidden in carousel mode on phones or short screens; grad is the second line", () => {
  const c = rd("app.css");
  assert.ok(!/body\.mode-carousel \.hero-main \{ display: none; \}/.test(c));
  assert.ok(c.includes(".hero-2l .grad { display: block; width: fit-content;") && c.includes(".hero-slim h1"));
  assert.ok(!/body\.nw-page \.hero-main \{ position: absolute/.test(rd("news.css")));
});
t("no preview flag added", () => { assert.ok(!rd("flags.js").includes("tagline") && !rd("flags.js").includes("heroH1")); });
console.log("tagline: " + n + " tests passed");
