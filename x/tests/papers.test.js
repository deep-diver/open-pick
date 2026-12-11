// node x/tests/papers.test.js
const assert = require("assert");
const P = require("../papers/papers.js");
const Flags = require("../flags.js");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };
const row = (o) => JSON.stringify(Object.assign({ id: "2612.00001", title: "T", authors: ["A"], subtags: [], x_posts: [], hf_upvotes: 0, traction: 0, published: "2026-12-01" }, o));

t("parse skips blank, broken and duplicate lines, and rows without id/title", () => {
  const txt = [row({ id: "a" }), "", "{broken", row({ id: "a", title: "dup" }), JSON.stringify({ id: "b" }), row({ id: "c", subtags: null, x_posts: "x", hf_upvotes: "7" })].join("\n");
  const r = P.parseJSONL(txt);
  assert.deepStrictEqual(r.map((x) => x.id), ["a", "c"]);
  assert.strictEqual(r[0].title, "T");
  assert.deepStrictEqual(r[1].subtags, []); assert.deepStrictEqual(r[1].x_posts, []); assert.strictEqual(r[1].hf_upvotes, 7);
});
t("newest sorts by published date, then traction", () => {
  const r = P.parseJSONL([row({ id: "old", published: "2026-11-30", traction: 900 }), row({ id: "new1", published: "2026-12-08", traction: 5 }), row({ id: "new2", published: "2026-12-08", traction: 50 })].join("\n"));
  assert.deepStrictEqual(P.sortPapers(r, "new").map((x) => x.id), ["new2", "new1", "old"]);
});
t("trending weighs traction against age", () => {
  const now = Date.parse("2026-12-11T00:00:00Z");
  const r = P.parseJSONL([row({ id: "old-big", published: "2026-11-27", traction: 100 }), row({ id: "new-small", published: "2026-12-10", traction: 30 }), row({ id: "new-tiny", published: "2026-12-10", traction: 2 })].join("\n"));
  const s = P.sortPapers(r, "trend", now).map((x) => x.id);
  assert.strictEqual(s[s.length - 1], "new-tiny");
  assert.ok(P.trendScore(r[0], now) > 0);
  assert.notStrictEqual(P.sortPapers(r, "trend", now), r); // a copy, input untouched
});
t("topic groups map to stored subtags", () => {
  const p = { subtags: ["gui-agent", "benchmark"] };
  assert.ok(P.matchGroup(p, "computer")); assert.ok(P.matchGroup(p, "benchmark")); assert.ok(!P.matchGroup(p, "safety")); assert.ok(P.matchGroup(p, ""));
  const c = P.groupCounts([p, { subtags: ["safety"] }]);
  assert.strictEqual(c.computer, 1); assert.strictEqual(c.safety, 1); assert.strictEqual(c.coding, 0);
  assert.strictEqual(P.tagLabel("rl", "en"), "RL"); assert.strictEqual(P.tagLabel("unknown-tag", "ko"), "unknown-tag");
});
t("data URL is the public HF dataset file", () => { assert.ok(/^https:\/\/huggingface\.co\/datasets\/chansung\/open-pick-media\/resolve\/main\/papers\/papers\.jsonl$/.test(P.DATA_URL)); });
t("papers is a preview flag: off for non-admins, on for admin + master", () => {
  Flags._reset(); Flags.init("");
  assert.strictEqual(Flags.REGISTRY.papers.stage, "preview");
  Flags.setMaster(true); assert.strictEqual(Flags.on("papers"), false);
  Flags.setAdmin(true, "u1"); assert.strictEqual(Flags.on("papers"), true);
  Flags.setFlag("papers", false); assert.strictEqual(Flags.on("papers"), false);
  Flags._reset();
});
// ---- evidence / Figure 1 / concept data shape ----
const A = P.ASSET + "2612.00001/";
const ev = (o) => Object.assign({ quote: "We introduce X, a benchmark.", ko: "X를 소개한다.", page: 3, section: "§1", img: A + "ev_s0_0.webp", w: 900, h: 240, rects: [[0.03, 0.35, 0.97, 0.45]] }, o);
const paper = (claims, media) => ({ id: "2612.00001", links: { pdf: "https://arxiv.org/pdf/2612.00001" }, claims, media });
t("claims keep only well-formed claims with at least one valid evidence part", () => {
  const p = paper([
    { key: "s0", type: "s", en: "X is a benchmark.", ko: "X는 벤치마크야.", evidence: [ev()] },
    { key: "s1", type: "s", en: "No evidence.", ko: "근거 없음", evidence: [] },
    { key: "k0", type: "s", en: "type/key mismatch", ko: "", evidence: [ev()] },
    { key: "k1", type: "k", en: "Bad parts dropped", ko: "", evidence: [ev({ page: 0 }), ev({ img: "https://evil.example/x.webp" }), ev({ quote: " " }), ev({ w: 0 }), ev({ page: 2.5 }), ev({ page: 7, rects: [[0.5, 0.1, 0.2, 0.3], [0, 0, 1, 1], [0, 0, 1.2, 1], "x"] })] },
    { key: "zz", type: "k", en: "bad key", ko: "", evidence: [ev()] },
    null,
  ]);
  const c = P.claimsOf(p);
  assert.deepStrictEqual(c.map((x) => x.key), ["s0", "k1"]);
  assert.strictEqual(c[1].ko, "Bad parts dropped"); // falls back to English
  assert.strictEqual(c[1].evidence.length, 1); assert.strictEqual(c[1].evidence[0].page, 7);
  assert.deepStrictEqual(c[1].evidence[0].rects, [[0, 0, 1, 1]]); // inverted / out-of-range / junk rects removed
  assert.deepStrictEqual(P.claimsOf({ id: "x" }), []); assert.deepStrictEqual(P.claimsOf(null), []);
});
t("evidence assets must sit in this paper's own asset folder", () => {
  assert.strictEqual(P.normEvidence(ev({ img: P.ASSET + "2612.99999/ev_s0_0.webp" }), "2612.00001"), null);
  assert.strictEqual(P.normEvidence(ev({ img: A + 'x".webp' }), "2612.00001"), null);
  assert.ok(P.normEvidence(ev(), "2612.00001"));
});
t("evidence label, PDF page link and quote display", () => {
  assert.strictEqual(P.evLabel({ page: 3, section: "§4.2" }, "ko"), "p. 3 · §4.2");
  assert.strictEqual(P.evLabel({ page: 1, section: "Abstract" }, "ko"), "p. 1 · 초록");
  assert.strictEqual(P.evLabel({ page: 1, section: "Abstract" }, "en"), "p. 1 · Abstract");
  assert.strictEqual(P.evLabel({ page: 9, section: "" }, "en"), "p. 9");
  assert.strictEqual(P.pdfPage(paper([]), 4), "https://arxiv.org/pdf/2612.00001#page=4");
  assert.strictEqual(P.pdfPage({ links: { pdf: "javascript:alert(1)" } }, 4), "");
  assert.strictEqual(P.pdfPage(paper([]), 0), "");
  assert.strictEqual(P.showQuote("and so on."), "…and so on."); assert.strictEqual(P.showQuote("We show."), "We show.");
});
t("media: generated concept illustration must be the paper's own concept.webp; legacy SVG sketches are not shown; Figure 1 needs a caption; foreign URLs are ignored", () => {
  const ok = P.mediaOf(paper([], { concept_img: { url: A + "concept.webp", w: 1152, h: 864, alt: { en: "a", ko: "b" } }, concept: { en: A + "concept.en.svg", ko: A + "concept.ko.svg" }, fig1: { url: A + "fig1.webp", caption: "Figure 1: x", w: 10, h: 5 } }));
  assert.ok(ok.concept && ok.fig1); assert.strictEqual(ok.concept.url, A + "concept.webp");
  const legacy = P.mediaOf(paper([], { concept: { en: A + "concept.en.svg", ko: A + "concept.ko.svg", alt: { en: "a", ko: "b" } } }));
  assert.strictEqual(legacy.concept, null);
  const bad = P.mediaOf(paper([], { concept_img: { url: "https://elsewhere.example/concept.webp" }, fig1: { url: "https://elsewhere.example/f.webp", caption: "Figure 1" } }));
  assert.strictEqual(bad.concept, null); assert.strictEqual(bad.fig1, null);
  const other = P.mediaOf(paper([], { concept_img: { url: P.ASSET + "2612.99999/concept.webp" } }));
  assert.strictEqual(other.concept, null);
  assert.deepStrictEqual(P.mediaOf({ id: "x" }), { concept: null, fig1: null });
});
t("concept illustration label says it is AI-generated, in KO and EN", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", "papers", "papers.js"), "utf8");
  assert.ok(src.includes('conceptLab: "개념 일러스트 (AI 생성)"'));
  assert.ok(src.includes('conceptLab: "Concept illustration (AI-generated)"'));
  assert.ok(!src.includes("concept.en.svg") && !src.includes(".concept[LANG]"));
});
console.log(`papers: ${n} tests passed`);
