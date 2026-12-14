// node x/tests/nextupd.test.js
// NB-612: the next-update countdown is a small line at the very bottom of every view.
const assert = require("assert");
const fs = require("fs"), path = require("path");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };
const X = path.join(__dirname, ".."), rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");
const N = require("../nextupd.js");
const kst = (s) => Date.parse(s + "+09:00");

t("views from paths", () => {
  assert.strictEqual(N.viewOf("/"), "home"); assert.strictEqual(N.viewOf("/built/"), "built"); assert.strictEqual(N.viewOf("/papers/"), "papers");
  assert.strictEqual(N.viewOf("/news/"), "news"); assert.strictEqual(N.viewOf("/all/"), "all");
});
t("Built / News: next 00/06/12/18 KST slot", () => {
  for (const v of ["home", "built", "news"]) {
    assert.strictEqual(N.nextFor(v, kst("2026-12-14T11:45:00")).at, kst("2026-12-14T12:00:00"), v);
    assert.strictEqual(N.nextFor(v, kst("2026-12-14T18:00:00")).at, kst("2026-12-15T00:00:00"), "exactly on a slot -> the following slot");
    assert.strictEqual(N.nextFor(v, kst("2026-12-14T23:30:00")).at, kst("2026-12-15T00:00:00"));
  }
});
t("Papers: next daily 09:00 KST", () => {
  assert.strictEqual(N.nextFor("papers", kst("2026-12-14T08:00:00")).at, kst("2026-12-14T09:00:00"));
  assert.strictEqual(N.nextFor("papers", kst("2026-12-14T09:00:00")).at, kst("2026-12-15T09:00:00"));
  assert.strictEqual(N.nextFor("papers", kst("2026-12-14T11:45:00")).at, kst("2026-12-15T09:00:00"));
});
t("All: the sooner of the 6 h slot and the daily 09:00 run", () => {
  assert.strictEqual(N.nextFor("all", kst("2026-12-14T07:00:00")).at, kst("2026-12-14T09:00:00"));
  assert.strictEqual(N.nextFor("all", kst("2026-12-14T07:00:00")).kind, "papers");
  assert.strictEqual(N.nextFor("all", kst("2026-12-14T10:00:00")).at, kst("2026-12-14T12:00:00"));
  assert.strictEqual(N.nextFor("all", kst("2026-12-14T10:00:00")).kind, "x");
});
t("KO / EN wording; Papers is phrased as approximate", () => {
  const now = kst("2026-12-14T11:45:00");
  assert.strictEqual(N.text("ko", "home", now).html, "다음 업데이트까지 <b>15분</b>");
  assert.strictEqual(N.text("en", "news", now).html, "Next update in <b>15m</b>");
  assert.strictEqual(N.text("ko", "papers", now).html, "다음 업데이트까지 약 <b>21시간 15분</b>");
  assert.strictEqual(N.text("en", "papers", now).html, "Next update in about <b>21h 15m</b>");
  assert.strictEqual(N.text("ko", "home", now).title, "다음 업데이트 12:00 KST");
  assert.strictEqual(N.text("en", "papers", now).title, "Next update around 09:00 KST");
});
t("every view loads nextupd.js and the footer line is styled; the old header pill is hidden on every width", () => {
  for (const f of ["index.html", "built/index.html", "news/index.html", "papers/index.html", "all/index.html"]) assert.ok(/nextupd\.js\?v=\d+/.test(rd(f)), f);
  const c = rd("app.css");
  assert.ok(c.includes(".foot-upd {") && c.includes(".nu-row, body.nw-page .hero > .nu-row, body.pp-page .pp-hero > .nu-row { display: none !important; }"));
  assert.ok(c.includes("body.pp-page:has(.pp-view.pp-car-mode) .site-foot { display: flex; }"), "Papers carousel shows the footer that carries the line");
});
console.log("nextupd: " + n + " tests passed");
