// node x/tests/recap.test.js
// Public recap view: /recap/<YYYY-MM-DD>/ shows the items from that day's 1-minute recap, in video order.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const X = path.join(__dirname, "..");
const rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");
const A = require("../all.js");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };

const MANIFEST = {
  date: "2027-01-01",
  format: "Beat-Groove Sizzle",
  items: [
    { kind: "built", id: "2138915283033268307" },
    { kind: "news", id: "2138699333369495631" },
    { kind: "papers", id: "2612.45391" }
  ]
};
const xRow = (id, o) => Object.assign({ id, posted_at: "2026-12-31T00:00:00Z", title_ko: "제목 " + id, title_en: "Title " + id, gist_ko: "요약", gist_en: "gist", why_ko: "왜", why_en: "why", author_name: "A", author_handle: "h", url: "https://x.com/h/status/" + id, score: 10, media: [] }, o);
const DATA = {
  built: [xRow("2138915283033268307"), xRow("other-built")],
  news: [xRow("2138699333369495631"), xRow("other-news")],
  papers: [{ id: "2612.45391", title: "Paper", hf_daily_date: "2026-12-31", traction: 3, authors: ["Kim"], axes: [], summary: { ko: "요약", en: "sum" }, poster: { oneliner: { ko: "한 줄", en: "line" } }, links: {} }]
};
const ALL = A.normalizeAll(DATA);

t("routing: /recap/<date>/ and ?date= parse; invalid dates are rejected", () => {
  assert.strictEqual(A.parseRecapDate("/recap/2027-01-01/", ""), "2027-01-01");
  assert.strictEqual(A.parseRecapDate("/recap/2027-01-01", ""), "2027-01-01");
  assert.strictEqual(A.parseRecapDate("/recap/2027-01-01/index.html", ""), "2027-01-01");
  assert.strictEqual(A.parseRecapDate("/open-pick/x/recap/2027-01-01/", ""), "2027-01-01");
  assert.strictEqual(A.parseRecapDate("/recap/", "?date=2027-01-01"), "2027-01-01");
  assert.strictEqual(A.parseRecapDate("/recap/", ""), null);
  for (const bad of ["/recap/2027-13-01/", "/recap/2027-02-30/", "/recap/today/", "/all/", "/recap/2027-1-1/"]) assert.strictEqual(A.parseRecapDate(bad, ""), null, bad);
  assert.strictEqual(A.recapManifestUrl("2027-01-01"), A.REPO + "recaps/2027-01-01.json");
  assert.strictEqual(A.recapManifestUrl("nope"), "");
  assert.ok(A.RECAP_DIR.indexOf("huggingface.co/datasets/chansung/open-pick-media/resolve/main/recaps/") > 0);
  assert.ok(!/token|authorization/i.test(rd("all.js").slice(rd("all.js").indexOf("RECAP_DIR"), rd("all.js").indexOf("RECAP_DIR") + 400)));
});
t("Cloudflare _redirects proxies dated recap paths onto the recap app; 404.html falls back to ?date=", () => {
  const r = rd("_redirects");
  assert.ok(r.includes("/recap/:date /recap/ 200") && r.includes("/recap/:date/ /recap/ 200"));
  const miss = rd("404.html");
  assert.ok(miss.includes("/recap/") && miss.includes("date") && miss.includes("2027") === false);
  assert.ok(/\\d\{4\}-\\d\{2\}-\\d\{2\}/.test(miss));
});
t("manifest: keeps video order, drops unknown kinds, newest date from the HF tree", () => {
  const m = A.parseRecapManifest(MANIFEST);
  assert.deepStrictEqual(m.items.map((x) => x.kind + ":" + x.id), ["built:2138915283033268307", "news:2138699333369495631", "papers:2612.45391"]);
  assert.strictEqual(A.parseRecapManifest("{"), null);
  assert.strictEqual(A.parseRecapManifest({ items: [{ kind: "built", id: "1" }, { kind: "other", id: "2" }, { kind: "news" }] }).items.length, 1);
  assert.strictEqual(A.newestRecapDate([{ path: "recaps/2026-12-31.json" }, { path: "recaps/2027-01-01.json" }, { path: "readme.md" }]), "2027-01-01");
  assert.strictEqual(A.newestRecapDate([]), null);
});
t("ordering: recapPick follows the manifest, skips missing ids, and ignores hide / unseen / sort", () => {
  const picked = A.recapPick(ALL, A.parseRecapManifest(MANIFEST));
  assert.deepStrictEqual(picked.map((it) => it.key), ["built:2138915283033268307", "news:2138699333369495631", "papers:2612.45391"]);
  const missing = A.recapPick(ALL, A.parseRecapManifest({ items: [{ kind: "built", id: "gone" }, { kind: "news", id: "2138699333369495631" }] }));
  assert.deepStrictEqual(missing.map((it) => it.key), ["news:2138699333369495631"]);
  const hiddenMarks = { built: { liked: {}, saved: {}, hidden: { "2138915283033268307": true } }, news: { liked: {}, saved: {}, hidden: { "2138699333369495631": true } }, papers: { liked: {}, saved: {}, hidden: { "2612.45391": true } } };
  const still = A.recapPick(ALL, A.parseRecapManifest(MANIFEST));
  assert.strictEqual(still.length, 3, "hide state is not applied by recapPick");
  assert.strictEqual(A.filterItems(still, {}, hiddenMarks).length, 0, "the All default filter would hide them");
  assert.deepStrictEqual(A.recapPick(ALL, A.parseRecapManifest(MANIFEST)).map((it) => it.key), picked.map((it) => it.key), "recap order stays the manifest order");
});
t("page: public recap shell, All carousel assets, KO/EN copy, no banned hide word, no flags gate", () => {
  const h = rd("recap", "index.html"), js = rd("all.js");
  assert.ok(h.includes('data-page="recap"') && h.includes('class="al-page al-recap"'));
  assert.ok(h.includes('<link rel="canonical" href="https://openpick.dev/recap/"'));
  assert.ok(h.includes("/all.js?v=34") && h.includes("/all.css?v=15") && h.includes("/pulldown.js?v=4"));
  assert.ok(js.includes('PAGE !== "recap"') && js.includes('if (RECAP) { if (st.gate !== "open") load(); return; }'));
  assert.ok(js.includes("ahStart()") && /if \(RECAP\) \{\s*await loadRecap/.test(js));
  assert.ok(!/if \(RECAP\)[\s\S]{0,80}ahStart/.test(js), "recap load does not start 24h auto-hide");
  assert.strictEqual(A.RECAP_I18N.ko.h1("2027-01-01", 3), "2027-01-01 · 1분 리캡에 나온 3개");
  assert.strictEqual(A.RECAP_I18N.en.h1("2027-01-01", 3), "2027-01-01 · 3 picks from the 1-minute recap");
  assert.ok(A.RECAP_I18N.ko.missing && A.RECAP_I18N.en.missing && A.RECAP_I18N.ko.all === "All로 가기");
  for (const src of [h, js, rd("recap", "index.html")]) assert.ok(!src.includes("숨기기"), "no banned Korean word");
  assert.ok(js.includes("leaving = !RECAP && kind === \"hide\""));
  assert.ok(rd("all.css").includes("body.al-recap .al-dock"));
  assert.ok(!js.includes("recapHeadHTML"), "the recap count lives in the hero, not a second line");
});
console.log("recap: " + n + " passed");
