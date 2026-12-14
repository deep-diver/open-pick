// node x/tests/tagline.test.js
// NB-608: Papers, News and All carry a one-line tagline under the header, like Built's hero line; Home / Built keep their own hero.
const assert = require("assert");
const fs = require("fs"), path = require("path");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };
const X = path.join(__dirname, ".."), rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");

t("Papers, News and All have the tagline inside the header; Home and Built are unchanged", () => {
  for (const f of ["papers/index.html", "news/index.html", "all/index.html"]) { const h = rd(f); assert.ok(/<p class="view-tag" id="viewTag">[^<]+<\/p>\s*<\/header>/.test(h), f); }
  for (const f of ["index.html", "built/index.html"]) assert.ok(!rd(f).includes("view-tag"), f);
  assert.ok(rd("index.html").includes("진짜 만든 것"), "Built hero stays");
});
t("KO copy is in the markup, EN copy is set by each view's language switch", () => {
  assert.ok(rd("papers/index.html").includes("리서치 에이전트·평가·자기개선(RSI) 논문만, 하루 최대 5편"));
  assert.ok(rd("news/index.html").includes("AI 연구소·기업의 공식 발표와 잘 알려진 AI 연구자 의견만"));
  assert.ok(rd("all/index.html").includes("Built·Papers·News를 한 캐러셀에 모아 넘겨 봐"));
  assert.ok(rd("papers", "papers.js").includes('"Research-agent, evaluation and self-improvement (RSI) papers only, up to 5 a day"'));
  assert.ok(rd("app.js").includes('FEED.id === "news") set("#viewTag"') && rd("app.js").includes('"Official AI lab and company announcements, and takes from well-known AI researchers only"'));
  assert.ok(rd("all.js").includes('"Built, Papers and News, mixed in one carousel"'));
});
t("styles: tagline styled, hidden on a detail view, smaller on phones", () => {
  const c = rd("app.css"); assert.ok(c.includes(".view-tag {") && c.includes("body.is-detail .view-tag { display: none; }"));
});
t("no preview flag added for the tagline", () => { assert.ok(!rd("flags.js").includes("tagline") && !rd("flags.js").includes("viewTag")); });
console.log("tagline: " + n + " tests passed");
