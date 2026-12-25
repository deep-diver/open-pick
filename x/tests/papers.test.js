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
t("filter chips are all + the three curation axes, matched on the row's axes", () => {
  assert.deepStrictEqual(P.GROUPS.map((g) => g.k), ["all", "research_agents", "eval_benchmarks", "rsi"]);
  assert.deepStrictEqual(P.GROUPS.map((g) => g.ko), ["전체", "리서치 에이전트", "평가·벤치마크", "자가개선(RSI)"]);
  assert.deepStrictEqual(P.GROUPS.map((g) => g.en), ["All", "Research Agents", "Evaluation", "RSI"]);
  const a = { axes: ["research-agent", "eval-methodology", "rsi"], subtags: ["safety"] }, b = { axes: ["rsi"], subtags: ["benchmark"] }, c = { axes: ["eval-methodology"], subtags: [] };
  assert.ok(P.matchGroup(a, "research_agents") && P.matchGroup(a, "eval_benchmarks") && P.matchGroup(a, "rsi"));
  assert.ok(P.matchGroup(b, "rsi") && !P.matchGroup(b, "eval_benchmarks") && !P.matchGroup(b, "research_agents")); // axes win over subtags
  assert.ok(P.matchGroup(c, "") && P.matchGroup(c, "all") && !P.matchGroup(c, "nope"));
  const n = P.groupCounts([a, b, c]);
  assert.deepStrictEqual(n, { all: 3, research_agents: 1, eval_benchmarks: 2, rsi: 2 });
  assert.strictEqual(P.tagLabel("rl", "en"), "RL"); assert.strictEqual(P.tagLabel("unknown-tag", "ko"), "unknown-tag");
});
t("a row without axes falls back to its subtags and never throws", () => {
  const old = { subtags: ["benchmark", "research-agent"] };
  assert.ok(P.matchGroup(old, "eval_benchmarks") && P.matchGroup(old, "research_agents") && !P.matchGroup(old, "rsi"));
  assert.ok(P.matchGroup({ axes: [], subtags: ["self-improvement"] }, "rsi"));
  assert.ok(!P.matchGroup({}, "rsi") && P.matchGroup({}, "all"));
  assert.strictEqual(P.groupCounts([{}, old]).all, 2);
  assert.ok(P.matchGroup({ axes: ["eval_benchmarks".replace("eval_benchmarks", "eval_methodology")] }, "eval_benchmarks")); // underscore spelling tolerated
});
t("data URL is the public HF dataset file", () => { assert.ok(/^https:\/\/huggingface\.co\/datasets\/chansung\/open-pick-media\/resolve\/main\/papers\/papers\.jsonl$/.test(P.DATA_URL)); });
t("papers is public: on for everyone (signed out, no admin, no master switch), not listed as a preview flag", () => {
  Flags._reset(); Flags.init("");
  assert.strictEqual(Flags.REGISTRY.papers.stage, "public");
  assert.strictEqual(Flags.isAdmin(), false); assert.strictEqual(Flags.master(), false);
  assert.strictEqual(Flags.on("papers"), true);
  assert.ok(!Flags.list().some((f) => f.name === "papers"));
  Flags._reset();
});
t("papers page has no preview gate: no coming-soon view, nothing waits on Flags or is_admin (they only feed the brand switcher), public poster PNG url is cache-busted; home entry is not flag-gated", () => {
  const fs = require("fs"), path = require("path"), rd = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  const src = rd("papers/papers.js"), html = rd("papers/index.html"), app = rd("app.js"), home = rd("index.html");
  assert.ok(!/soonHTML|setGate|gate: "(wait|soon)"|Flags\.on\(|data-gate/.test(src), "papers.js has no gate and never branches on a preview flag");
  assert.ok(/Flags\.isAdmin|FL\.setAdmin/.test(src) && !/Flags\.on|FL\.on\(/.test(src), "papers.js only keeps the admin hint fresh for the brand switcher");
  assert.ok(/flags.js\?v=10/.test(html) && /nav-switch.js\?v=8/.test(html), "papers/index.html loads flags.js (read-only, for the switcher) and nav-switch.js");
  assert.ok(src.includes('".png?v=2"'), "poster PNG url is cache-busted (v2 = refreshed header pills)");
  assert.ok(!/ppEntry|syncPapersEntry|pp-entry|PP_ENTRY/.test(app + rd("app.css")) && !/id="ppEntry"/.test(home), "the home page has no separate Papers pill: the brand switcher links to /papers/ for every visitor");
  assert.ok(/data-sec|"\/papers\/"/.test(rd("nav-switch.js")) && !/flag:/.test(rd("nav-switch.js").match(/id: "papers"[^}]*\}/)[0]), "Papers is listed for everyone (no flag)");
  assert.ok(/app\.css\?v=70/.test(home) && /flags.js\?v=10/.test(home) && /app\.js\?v=94/.test(home) && /app\.css\?v=70/.test(html));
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
t("evidence keeps its section role and title; spread map counts distinct main-body pages per part", () => {
  const e = P.normEvidence(ev({ part: "results", sec_title: "Main results" }), "2612.00001");
  assert.strictEqual(e.part, "results"); assert.strictEqual(e.secTitle, "Main results");
  assert.strictEqual(P.normEvidence(ev({ part: "bogus" }), "2612.00001").part, "other");
  assert.strictEqual(P.evLabel({ page: 5, section: "§4", secTitle: "Results" }, "en"), "p. 5 · §4 Results");
  const p = Object.assign(paper([
    { key: "s0", type: "s", en: "a", ko: "a", evidence: [ev({ page: 1, section: "Abstract", part: "abstract" }), ev({ page: 6, part: "results" })] },
    { key: "k0", type: "k", en: "b", ko: "b", evidence: [ev({ page: 2, part: "intro" }), ev({ page: 6, part: "method" }), ev({ page: 9, part: "discussion" })] },
  ]), { body_pages: 12 });
  const sp = P.evSpread(p);
  assert.strictEqual(sp.body, 12); assert.strictEqual(sp.distinct, 4); assert.strictEqual(sp.quotes, 5);
  assert.deepStrictEqual(sp.pages.map((q) => q.page), [1, 2, 6, 9]);
  assert.deepStrictEqual(sp.pages[2].groups.sort(), ["method", "results"]);
  assert.strictEqual(sp.groups.intro, 2); assert.strictEqual(sp.groups.disc, 1);
  assert.strictEqual(P.evSpread(Object.assign({}, p, { body_pages: 3 })).body, 9); // never shorter than the last cited page
  assert.deepStrictEqual(P.claimPages(P.claimsOf(p)[1]), [2, 6, 9]);
});
t("doodle notes: normalised boxes, known shapes, EN+KO labels, at most four per picture", () => {
  const n = (o) => Object.assign({ x: 0.1, y: 0.2, w: 0.3, h: 0.2, s: "c", en: "Label", ko: "라벨" }, o);
  const p = { doodles: { concept: [n(), n({ x: 0.9, w: 0.3 }), n({ s: "z" }), n({ ko: " " }), n({ y: -0.1 }), n({ s: "a" }), n({ s: "u" }), n(), n()], fig1: "x" } };
  const d = P.doodlesOf(p, "concept");
  assert.strictEqual(d.length, 4); assert.deepStrictEqual(d.map((x) => x.s), ["c", "a", "u", "c"]);
  assert.deepStrictEqual(P.doodlesOf(p, "fig1"), []); assert.deepStrictEqual(P.doodlesOf({}, "concept"), []);
});
t("rotation: concept 5 s then Figure 1 15 s by default; a single picture uses its own time", () => {
  const both = P.rotPlan({ concept: {}, fig1: {} });
  assert.strictEqual(both.total, 20000); assert.strictEqual(both.at(0), "concept"); assert.strictEqual(both.at(4999), "concept"); assert.strictEqual(both.at(5000), "fig1");
  assert.strictEqual(both.start("fig1"), 5000); assert.strictEqual(both.start("concept"), 0);
  const one = P.rotPlan({ concept: null, fig1: {} });
  assert.strictEqual(one.total, 15000); assert.strictEqual(one.at(5000), "fig1");
  assert.strictEqual(P.rotPlan({ concept: {}, fig1: null }).total, 5000);
  assert.strictEqual(P.rotPlan({}).seq.length, 0);
});
t("timer setting: custom seconds per picture, clamped to 2-30 s, bad values fall back to the defaults", () => {
  assert.deepStrictEqual(P.normTimers(null), { concept: 5, fig1: 15 });
  assert.deepStrictEqual(P.normTimers('{"concept":8,"fig1":20}'), { concept: 8, fig1: 20 });
  assert.deepStrictEqual(P.normTimers({ concept: 1, fig1: 99 }), { concept: 2, fig1: 30 });
  assert.deepStrictEqual(P.normTimers({ concept: "x", fig1: -3 }), { concept: 5, fig1: 15 });
  assert.deepStrictEqual(P.normTimers("{broken"), { concept: 5, fig1: 15 });
  assert.deepStrictEqual(P.normTimers({ concept: 7.4 }), { concept: 7, fig1: 15 });
  const pl = P.rotPlan({ concept: {}, fig1: {} }, { concept: 3, fig1: 30 });
  assert.strictEqual(pl.total, 33000); assert.strictEqual(pl.at(2999), "concept"); assert.strictEqual(pl.at(3000), "fig1"); assert.strictEqual(pl.start("fig1"), 3000);
  assert.deepStrictEqual(P.ROT_LIM, { min: 2, max: 30 });
});
t("picture captions: EN+KO line per picture, missing text falls back, absent caption is null", () => {
  const p = { doodles: { caption: { concept: { en: "This illustration shows A.", ko: "이 그림은 A를 보여줘." }, fig1: { en: "This figure shows B." } } } };
  assert.deepStrictEqual(P.captionOf(p, "concept"), { en: "This illustration shows A.", ko: "이 그림은 A를 보여줘." });
  assert.deepStrictEqual(P.captionOf(p, "fig1"), { en: "This figure shows B.", ko: "This figure shows B." });
  assert.strictEqual(P.captionOf({}, "concept"), null); assert.strictEqual(P.captionOf({ doodles: { caption: { concept: { en: " " } } } }, "concept"), null);
});
t("evidence interpretation: EN+KO note per quote, each side falls back, trimmed and capped, absent is null", () => {
  assert.deepStrictEqual(P.interpOf({ interp_en: " Page 3 gives the number. ", interp_ko: "3쪽에 숫자가 나와." }), { en: "Page 3 gives the number.", ko: "3쪽에 숫자가 나와." });
  assert.deepStrictEqual(P.interpOf({ interp_en: "Only English." }), { en: "Only English.", ko: "Only English." });
  assert.deepStrictEqual(P.interpOf({ interp_ko: "한국어만." }), { en: "한국어만.", ko: "한국어만." });
  assert.strictEqual(P.interpOf({}), null); assert.strictEqual(P.interpOf(null), null); assert.strictEqual(P.interpOf({ interp_en: "  ", interp_ko: 5 }), null);
  assert.strictEqual(P.interpOf({ interp_en: "a".repeat(900), interp_ko: "가".repeat(900) }).en.length, 400);
  assert.strictEqual(P.interpOf({ interp_en: "a".repeat(900), interp_ko: "가".repeat(900) }).ko.length, 260);
});
t("evidence card carries its interpretation; a quote without one still shows (interp null)", () => {
  const A = P.ASSET + "2612.00001/ev_s0_0.webp";
  const base = { quote: "We find X.", page: 3, w: 800, h: 200, img: A };
  assert.deepStrictEqual(P.normEvidence(Object.assign({ interp_en: "It shows X.", interp_ko: "X를 보여 줘." }, base), "2612.00001").interp, { en: "It shows X.", ko: "X를 보여 줘." });
  assert.strictEqual(P.normEvidence(base, "2612.00001").interp, null);
});
t("flashcard deck: next/prev loop around, depth counts cards behind the front one", () => {
  assert.strictEqual(P.deckStep(0, 4, 1), 1); assert.strictEqual(P.deckStep(3, 4, 1), 0); assert.strictEqual(P.deckStep(0, 4, -1), 3);
  assert.strictEqual(P.deckStep(2, 4, -1), 1); assert.strictEqual(P.deckStep(0, 1, 1), 0); assert.strictEqual(P.deckStep(5, 0, 1), 0);
  assert.deepStrictEqual([0, 1, 2, 3].map((i) => P.deckDepth(i, 0, 4)), [0, 1, 2, 3]);
  assert.deepStrictEqual([0, 1, 2, 3].map((i) => P.deckDepth(i, 2, 4)), [2, 3, 0, 1]);
  assert.strictEqual(P.deckDepth(0, 0, 0), 0);
});
t("repro badges: public/promised kept, bad status and non-https URLs dropped, compute needs both languages, missing listed", () => {
  const r = P.normRepro({ repro: { code: { status: "public", url: "https://github.com/a/b", page: 1 }, weights: { status: "promised", url: "javascript:alert(1)" },
    data: { status: "maybe", url: "https://x.y" }, compute_en: " 8x H100 ", compute_ko: "H100 8장", compute_page: 0 } });
  assert.deepStrictEqual(r.items, [{ k: "code", status: "public", url: "https://github.com/a/b", page: 1 }, { k: "weights", status: "promised", url: "", page: null }]);
  assert.deepStrictEqual(r.compute, { en: "8x H100", ko: "H100 8장", page: null });
  assert.deepStrictEqual(r.missing, ["data"]);
  assert.strictEqual(P.normRepro({ repro: { compute_en: "x" } }).compute, null);
  assert.deepStrictEqual(P.normRepro({ repro: {} }), { items: [], compute: null, missing: ["code", "weights", "data"] });
  assert.strictEqual(P.normRepro({}), null); assert.strictEqual(P.normRepro(null), null);
});
t("eval reality check: scope enum with KO/EN label, headline required, setup optional, pages are positive ints", () => {
  const e = P.normEvalCheck({ eval_check: { scope: "both", headline_en: " Score in harness H. ", headline_ko: "하네스 H 점수야.", setup_en: "3 seeds", setup_ko: "시드 3개", page: [7, "8", 0, 9] } });
  assert.strictEqual(e.scope, "both"); assert.deepStrictEqual(e.label, { ko: "모델 + 하네스", en: "Model + harness" });
  assert.deepStrictEqual(e.headline, { en: "Score in harness H.", ko: "하네스 H 점수야." }); assert.deepStrictEqual(e.setup, { en: "3 seeds", ko: "시드 3개" });
  assert.deepStrictEqual(e.pages, [7, 9]);
  assert.strictEqual(P.normEvalCheck({ eval_check: { scope: "vibes", headline_en: "a", headline_ko: "b" } }), null);
  assert.strictEqual(P.normEvalCheck({ eval_check: { scope: "model", headline_en: "a", headline_ko: " " } }), null);
  assert.strictEqual(P.normEvalCheck({ eval_check: { scope: "study", headline_en: "a", headline_ko: "b" } }).setup, null);
  assert.deepStrictEqual(Object.keys(P.SCOPES), ["model", "harness", "both", "benchmark", "survey", "study"]);
  for (const k in P.SCOPES) assert.ok(P.SCOPES[k].ko && P.SCOPES[k].en && P.SCOPES[k].hko && P.SCOPES[k].hen);
});
t("author-stated limitations: up to 3 bilingual items with optional page; empty list means none stated; absent field is null", () => {
  const l = P.normLimits({ limitations: { items: [{ en: "One run.", ko: "한 번만 돌렸어.", page: 10 }, { en: "No KO", page: 3 }, { en: "b", ko: "나", page: -1 }, { en: "c", ko: "다" }, { en: "d", ko: "라" }] } });
  assert.deepStrictEqual(l.items, [{ en: "One run.", ko: "한 번만 돌렸어.", page: 10 }, { en: "b", ko: "나", page: null }, { en: "c", ko: "다", page: null }]);
  assert.strictEqual(l.noneStated, false);
  assert.deepStrictEqual(P.normLimits({ limitations: { items: [], none_stated: true } }), { items: [], noneStated: true });
  assert.strictEqual(P.normLimits({}), null);
});
t("split carousel: summary lines are whole lines that fit, capped, never negative", () => {
  assert.strictEqual(P.sumLines(100, 24, 8), 4);
  assert.strictEqual(P.sumLines(95.6, 24, 8), 4);
  assert.strictEqual(P.sumLines(500, 24, 8), 8);
  assert.strictEqual(P.sumLines(10, 24, 8), 0);
  assert.strictEqual(P.sumLines(-40, 24, 8), 0);
  assert.strictEqual(P.sumLines(100, 0, 8), 0);
});
t("pickSplit: split on landscape phones and short wide panes, stacked on portrait phones", () => {
  const A = [[4 / 3, 5], [2.13, 15]], o = (W, H, textH) => ({ W, H, textH, infoW: P.infoWidth(W), padS: 14, padT: 54, padB: 66, aspects: A });
  assert.strictEqual(P.pickSplit(o(624, 250, 200)).split, true);   // 667x375 landscape phone
  assert.strictEqual(P.pickSplit(o(296, 330, 200)).split, false);  // 320x568 portrait phone
  assert.strictEqual(P.pickSplit(o(366, 580, 220)).split, false);  // 390x844 portrait phone
  assert.strictEqual(P.pickSplit(o(1158, 430, 150)).split, true);  // 1280x600 short desktop
});
t("pickSplit: a narrow figure favours the split, a very wide figure the stacked band on a square screen", () => {
  const o = (a) => ({ W: 827, H: 690, textH: 150, infoW: P.infoWidth(827), padS: 14, padT: 54, padB: 66, aspects: [[a, 1]] });
  assert.strictEqual(P.pickSplit(o(0.8)).split, true);
  assert.strictEqual(P.pickSplit(o(3)).split, false);
  const r = P.pickSplit(o(1.4)); assert.ok(r.stacked > 0 && r.side > 0);
  assert.deepStrictEqual(P.pickSplit({ W: 800, H: 600, textH: 100, infoW: 300, padS: 0, padT: 0, padB: 0, aspects: [] }), { split: false, stacked: 0, side: 0 });
});
t("infoWidth: compact on tablets, 360-420px on desktops", () => {
  assert.strictEqual(P.infoWidth(500), 236);
  assert.strictEqual(P.infoWidth(827), Math.round(827 * 0.38));
  assert.strictEqual(P.infoWidth(1158), 371);
  assert.strictEqual(P.infoWidth(1600), 420);
});
t("listAspects: concept and median Figure 1 shape weighted by the timers", () => {
  const A = P.listAspects([], { concept: 5, fig1: 15 });
  assert.deepStrictEqual(A, [[4 / 3, 5], [1.8, 15]]);
});
t("pickSplit: minH lets a very short landscape screen still split (default needs 230px)", () => {
  const o = { W: 844, H: 196, textH: 150, infoW: 320, padS: 14, padT: 10, padB: 10, aspects: [[1.8, 1]] };
  assert.strictEqual(P.pickSplit(o).split, false);
  assert.strictEqual(P.pickSplit(Object.assign({ minH: 180 }, o)).split, true);
});
t("carousel is manual: no auto-advance, timer bar, timing popover or doodle overlay left in the page script", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", "papers", "papers.js"), "utf8");
  for (const k of ["requestAnimationFrame(tick", "ppProg", "pp-prog", "pp-set", "pp-dd", "pp-dcap", "setPaused", "TIMER_KEY"]) assert.ok(!src.includes(k), k);
  assert.ok(src.includes("defMedia") && src.includes('class="dk-bar"'));
});
t("normPoster keeps a valid poster and drops unknown/invalid blocks", () => {
  const L = (s) => ({ ko: s + "k", en: s });
  const sec = (i, extra) => Object.assign({ title: L("S" + i), blocks: [{ t: "summary" }, { t: "nope" }, { t: "bars", title: L("b"), max: 10, items: [{ l: "a", v: 5 }, { l: "b", v: 11 }] }] }, extra || {});
  const p = { id: "2612.00001", poster: { v: 1, oneliner: L("one"), guides: [L("g"), L("g"), L("g"), L("g")], sections: [sec(1, { ev: ["s0", "k1", "bad"] }), sec(2), sec(3), sec(4, { evidence: [{ quote: "q", w: 10, h: 5, img: P.ASSET + "2612.00001/lim_0.webp", page: 3, claim: L("c") }, { quote: "q", w: 10, h: 5, img: "https://evil.example/x.webp", page: 1, claim: L("c") }] })] } };
  const n = P.normPoster(p);
  assert.ok(n); assert.strictEqual(n.oneliner.en, "one"); assert.strictEqual(n.sections.length, 4);
  assert.deepStrictEqual(n.sections[0].ev, ["s0", "k1"]);
  assert.deepStrictEqual(n.sections[0].blocks.map((b) => b.t), ["summary"]); // unknown type dropped; bars with only one in-range item dropped
  assert.strictEqual(n.sections[3].evidence.length, 1); assert.strictEqual(n.sections[3].evidence[0].claim.ko, "ck");
  assert.strictEqual(P.normPoster({ id: "x", poster: Object.assign({}, p.poster, { v: 2 }) }), null);
  assert.strictEqual(P.normPoster({ id: "x", poster: Object.assign({}, p.poster, { sections: p.poster.sections.slice(0, 3) }) }), null);
  assert.strictEqual(P.normPoster({ id: "x" }), null);
});
t("normPoster: nested two-blocks, split/scale guards", () => {
  const L = (s) => ({ ko: s, en: s });
  const base = (blocks) => ({ id: "2612.00001", poster: { v: 1, oneliner: L("o"), sections: [0, 1, 2, 3].map((i) => ({ title: L("t" + i), blocks: i ? [{ t: "summary" }] : blocks })) } });
  let n = P.normPoster(base([{ t: "two", blocks: [{ t: "split", title: L("s"), segs: [{ n: 4, l: L("a") }, { n: 1, l: L("b") }] }, { t: "scale", title: L("c"), min: 0, max: 100, marks: [{ v: 40, k: "best", l: L("x") }, { v: 60, k: "ref", l: L("y") }], page: 3 }] }]));
  assert.deepStrictEqual(n.sections[0].blocks[0].blocks.map((b) => b.t), ["split", "scale"]);
  n = P.normPoster(base([{ t: "split", title: L("s"), segs: [{ n: 4, l: L("a") }] }]));
  assert.strictEqual(n, null); // only block invalid -> section empty -> no poster
  n = P.normPoster(base([{ t: "scale", title: L("c"), min: 0, max: 100, marks: [{ v: 140, k: "best", l: L("x") }] }, { t: "summary" }]));
  assert.deepStrictEqual(n.sections[0].blocks.map((b) => b.t), ["summary"]);
});
t("barVal formats label, prefix, decimals and unit", () => {
  assert.strictEqual(P.barVal({ dp: 2, prefix: "$" }, { v: 26.26 }, "en"), "$26.26");
  assert.strictEqual(P.barVal({ unit: { ko: "점", en: " pts" } }, { v: 39.6 }, "ko"), "39.6점");
  assert.strictEqual(P.barVal({}, { v: 45, d: "45/48" }, "en"), "45/48");
  assert.strictEqual(P.barVal({}, { v: 20 }, "en"), "20");
});
t("poster source: generic renderer, no prototype badge, paper navigation wired", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", "papers", "papers.js"), "utf8");
  assert.ok(!src.includes("ps-proto") && !src.includes("psMove") && !src.includes("posterOn"));
  assert.ok(src.includes('data-pp="pspaper"') && src.includes("function psPaper"));
});
t("shortTitle: part before the colon, else the first words, never a dangling connector", () => {
  assert.strictEqual(P.shortTitle("RSI-Exam 1.0: Benchmarking Recursive Self-Improvement through Executable Research"), "RSI-Exam 1.0");
  assert.strictEqual(P.shortTitle("Short Name"), "Short Name");
  const f = P.shortTitle("Fantastic ML Discoveries and Where to Find Them for Everyone");
  assert.ok(f.length <= 35 && f.endsWith("…") && !/\b(and|of|the|to|for)…$/.test(f), f);
  assert.ok(!/\b(and|of|the|to)…$/.test(P.shortTitle("Agentic Group Evolution of Frontier Scientific Discovery and the Hidden Things")));
  assert.strictEqual(P.shortTitle("Recursive Collective Intelligence: Emergence on an Equal-Budget Ladder"), "Recursive Collective Intelligence");
  assert.strictEqual(P.shortTitle(""), "");
});
t("poster navigation v2 source: story bar, jump sheet, flank arrows, icon dock; old bottom bar and hint text are gone", () => {
  const fs = require("fs"), path = require("path");
  const src = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.js"), "utf8"), css = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.css"), "utf8"), html = fs.readFileSync(path.join(__dirname, "..", "papers", "index.html"), "utf8");
  for (const k of ['data-pp="psjump"', 'data-pp="psjumpopen"', "function openSheet", "function closeSheet", "function psSpy", 'class="ps-side prev"', 'id="psDock"', "scrollend"]) assert.ok(src.includes(k), k);
  assert.ok(!src.includes("ps-guide") && !src.includes("guideText") && !src.includes("ps-bar") && !src.includes("ps-steps"));
  assert.ok(!css.includes(".ps-guide") && !css.includes(".ps-bar") && !css.includes(".ps-steps"));
  // dock icons live outside the pure HTML/CSS poster article
  const art = src.slice(src.indexOf("function posterArticle"), src.indexOf("const DOCK_IC"));
  assert.ok(!art.includes("IC.grid") && !art.includes("IC.layers") && !art.includes("<img") && !art.includes("ps-dock"));
  assert.ok(/min-width: 1120px/.test(css) && /min-width: 960px/.test(css));
  assert.ok(/papers\.css\?v=51/.test(html) && /papers\.js\?v=63/.test(html));
});
t("NB-623: papers default to newest first; a reload drops the #car= poster hash (starts at #1) while a fresh link keeps it", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", "papers", "papers.js"), "utf8");
  assert.ok(/sort: "new", grp: ""/.test(src), "default sort is newest");
  assert.ok(src.includes("function dropPosterHashOnReload") && /dropPosterHashOnReload\(\);\s*if \(FL\) FL\.init\(\);/.test(src), "reload check runs before the first render");
  assert.ok(/n\.type === "reload"/.test(src) && /\^#\(car\|paper\|p\)=/.test(src), "only reloads, only poster hashes");
});
t("poster deep link + share source: #car=<id> synced with replaceState, share button outside the pure HTML/CSS poster", () => {
  const fs = require("fs"), path = require("path");
  const fnOf = (name) => src.slice(src.indexOf("function " + name), src.indexOf("\n  }\n", src.indexOf("function " + name)));
  const src = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.js"), "utf8"), css = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.css"), "utf8");
  for (const k of ["function applyCarHash", "function syncHash", "#car=", "history.replaceState", 'data-pp="psshare"', "navigator.clipboard.writeText", "execCommand", "링크 복사", "Copy link", "포스터 전체 공유", "Share full poster", "복사됨", "Copied", "저장됨", "Saved", '"p/" + encodeURIComponent(k)', 'aria-haspopup="dialog" aria-expanded']) assert.ok(src.includes(k), k);
  assert.ok(!/history\.pushState/.test(src));
  assert.ok(css.includes(".ps-share") && css.includes(".ps-copied"));
  assert.ok(css.includes(".ps-shm") && css.includes(".ps-xc") && css.includes("aspect-ratio: 1200 / 630") && css.includes(".ps-xcmeta") && css.includes(".ps-shacts") && /backdrop-filter/.test(css.slice(css.indexOf(".ps-spanel"))) && css.includes('.ps-shb[data-st="busy"]'));
  assert.ok(!css.includes(".ps-smenu"), "the text-only popover is gone");
  // sheet: an X-style link preview (og card image + openpick.dev / title / one-liner strip), actions below; closed by backdrop, x, Escape, paper navigation (psShow) and re-render
  const os = fnOf("openShare");
  for (const k of ['role", "dialog', "ps-sbd", "ps-sx", "ps-xcimg", "ogImgUrl(p.id, lang)", 'ps-xdom">openpick.dev', "ps-xct", "ps-xco", "psShT", 'data-sm="link"', 'act("x", "a"']) assert.ok(os.includes(k), k);
  assert.ok(os.indexOf("ps-xc") < os.indexOf("ps-shacts"), "preview card above the actions");
  assert.ok(src.includes('"https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/papers/og/"') && src.includes('(lang === "en" ? "-en" : "") + ".jpg?v=2"'));
  for (const k of ["공유하기", "X에 공유", "Post on X", 'target="_blank" rel="noopener noreferrer"', '"https://x.com/intent/tweet?text=" + encodeURIComponent(xTextOf(p)) + "&url=" + encodeURIComponent(shareUrlOf(p))']) assert.ok(src.includes(k), k);
  assert.ok(fnOf("psShow").includes("closeShare()") && fnOf("render").includes("closeShare()"));
  assert.ok(src.includes("if (shareMenu) { // the share sheet owns the keyboard") && src.includes('if (e.key === "Escape") { e.preventDefault(); closeShare(true); }') && os.includes('e.target.closest(".ps-sbd, .ps-sx")'));
  assert.ok(fnOf("shareLink").includes("s.copied") && fnOf("shareLink").includes("IC.check") && !fnOf("shareLink").includes("closeShare"), "copy flips to Copied and keeps the preview open");
  // full poster: HF poster-img PNG as a File; Web Share with files when canShare says yes (AbortError ignored), else a Blob download
  assert.ok(src.includes('"https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/papers/poster-img/"'));
  const sp = fnOf("sharePoster"), pf = fnOf("posterFile");
  assert.ok(pf.includes('new File([') && pf.includes('"-poster-" + lang + ".png"') && pf.includes('type: "image/png"'));
  assert.ok(sp.includes("navigator.canShare({ files: [file] })") && sp.includes("navigator.share(data)") && sp.includes('"AbortError"') && sp.includes("URL.createObjectURL(file)") && sp.includes("a.download = file.name") && sp.includes("s.imgFail"));
  const art = src.slice(src.indexOf("function posterArticle"), src.indexOf("const DOCK_IC"));
  assert.ok(!art.includes("psshare") && !art.includes("IC.share") && !art.includes("<svg") && !art.includes("<img"));
  const top = src.slice(src.indexOf('<div class="ps-top">'), src.indexOf('<div class="ps-scroll"'));
  assert.ok(top.includes("ps-pn") && top.includes("ps-share") && top.indexOf("ps-pn") < top.indexOf("ps-share"));
});
t("share pages papers/p/<id>/: rich English og card (1200x630 jpg on HF, <id>-en.jpg, ?v=2) in both languages, twitter summary_large_image, instant redirect to /papers/#car=<id>, indexable", () => {
  const fs = require("fs"), path = require("path"), dir = path.join(__dirname, "..", "papers", "p");
  const ids = fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => fs.statSync(path.join(dir, x)).isDirectory()) : [];
  assert.ok(ids.length >= 1);
  for (const id of ids) for (const [sub, go] of [["", "../../#car=" + id], ["en", "../../../?lang=en#car=" + id]]) {
    const h = fs.readFileSync(path.join(dir, id, sub, "index.html"), "utf8");
    const img = "https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/papers/og/" + id + "-en.jpg?v=2"; // link previews use the English card in both languages
    for (const k of ['property="og:image" content="' + img + '"', 'name="twitter:image" content="' + img + '"', 'og:image:width" content="1200"', 'og:image:height" content="630"', 'name="twitter:card" content="summary_large_image"',
      'name="twitter:title"', 'name="twitter:description"', 'property="og:title"', 'property="og:description"', 'http-equiv="refresh" content="0; url=' + go + '"', 'location.replace("' + go + '")']) assert.ok(h.includes(k), id + " " + sub + " " + k);
    assert.ok(!/content="">/.test(h));
    assert.ok(!h.includes('noindex'), id + ' ' + sub + ' indexable'); assert.ok(h.includes('<meta property="og:locale" content="en_US">'), id + ' ' + sub + ' English preview locale'); assert.ok(!/[가-힣]/.test((h.match(/<meta property="og:description" content="([^"]*)"/) || [])[1] || ''), id + ' ' + sub + ' English description');
  }
});

// ---- marks: Like / Save / Dismiss (공감 · 담기 · 버리기) ----
const Sync = require("../sync-core.js");
t("marks: Save and Dismiss exclude each other, Like is independent, toggling twice undoes", () => {
  const m = P.emptyMarks();
  assert.strictEqual(P.toggleMark(m, "like", "2612.00001"), true);
  assert.strictEqual(P.toggleMark(m, "save", "2612.00001"), true);
  assert.deepStrictEqual([!!m.liked["2612.00001"], !!m.saved["2612.00001"], !!m.hidden["2612.00001"]], [true, true, false]);
  assert.strictEqual(P.toggleMark(m, "hide", "2612.00001"), true); // dismiss clears save, keeps like
  assert.deepStrictEqual([!!m.liked["2612.00001"], !!m.saved["2612.00001"], !!m.hidden["2612.00001"]], [true, false, true]);
  assert.strictEqual(P.toggleMark(m, "save", "2612.00001"), true); // save clears dismiss
  assert.deepStrictEqual([!!m.saved["2612.00001"], !!m.hidden["2612.00001"]], [true, false]);
  assert.strictEqual(P.toggleMark(m, "save", "2612.00001"), false);
  assert.strictEqual(P.toggleMark(m, "nope", "x"), false); assert.strictEqual(P.toggleMark(m, "like", ""), false);
});
t("marks: normMarks keeps only true flags on well-formed ids and never both saved and dismissed", () => {
  const m = P.normMarks({ liked: { "2612.00001": true, "bad id": true, "2612.00002": false }, saved: { "2612.00003": true }, hidden: { "2612.00003": true, "2612.00004": 1 }, junk: 1 });
  assert.deepStrictEqual(Object.keys(m.liked), ["2612.00001"]);
  assert.deepStrictEqual(Object.keys(m.saved), []); assert.deepStrictEqual(Object.keys(m.hidden), ["2612.00003"]);
  assert.deepStrictEqual(P.normMarks(null), P.emptyMarks()); assert.deepStrictEqual(P.normMarks("x"), P.emptyMarks());
});
t("status filter: parseFlt keeps only known keys in canonical order, toggleFlt adds / removes", () => {
  assert.deepStrictEqual(P.FKEYS, ["unseen", "liked", "saved", "hidden"]);
  assert.deepStrictEqual(P.parseFlt("hidden,bogus,unseen"), ["unseen", "hidden"]);
  assert.deepStrictEqual(P.parseFlt(["saved", "saved", "x"]), ["saved"]); assert.deepStrictEqual(P.parseFlt(null), []); assert.deepStrictEqual(P.parseFlt(7), []);
  assert.deepStrictEqual(P.toggleFlt([], "liked"), ["liked"]); assert.deepStrictEqual(P.toggleFlt(["liked", "saved"], "liked"), ["saved"]);
  assert.deepStrictEqual(P.toggleFlt(["saved"], "unseen"), ["unseen", "saved"]);
});
t("status filter: fMatch - default hides dismissed; Unseen = no like / save / hide; the other buckets OR together; hidden only under Hidden", () => {
  const m = P.normMarks({ liked: { a: true, b: true }, saved: { b: true, c: true }, hidden: { d: true, e: true } });
  m.liked.e = true; // a dismissed paper that was also liked is still only a Hidden paper
  const ids = ["a", "b", "c", "d", "e", "f"], pick = (sel) => ids.filter((id) => P.fMatch(id, m, sel));
  assert.deepStrictEqual(pick([]), ["a", "b", "c", "f"]);
  assert.deepStrictEqual(pick(["unseen"]), ["f"]);
  assert.deepStrictEqual(pick(["liked"]), ["a", "b"]);
  assert.deepStrictEqual(pick(["saved"]), ["b", "c"]);
  assert.deepStrictEqual(pick(["hidden"]), ["d", "e"]);
  assert.deepStrictEqual(pick(["liked", "saved"]), ["a", "b", "c"]);
  assert.deepStrictEqual(pick(["unseen", "hidden"]), ["d", "e", "f"]);
  assert.deepStrictEqual(pick(["unseen", "liked", "saved", "hidden"]), ids);
});
t("status filter: fCounts - hidden papers count only as hidden; unseen excludes liked and saved; counts follow the rows given", () => {
  const m = P.normMarks({ liked: { a: true }, saved: { b: true, c: true }, hidden: { d: true } });
  const rows = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id }));
  assert.deepStrictEqual(P.fCounts(rows, m), { unseen: 2, liked: 1, saved: 2, hidden: 1 });
  assert.deepStrictEqual(P.fCounts(rows.slice(0, 2), m), { unseen: 0, liked: 1, saved: 1, hidden: 0 });
  assert.deepStrictEqual(P.fCounts([], m), { unseen: 0, liked: 0, saved: 0, hidden: 0 });
});
t("status filter: papers.js wires it - own storage key, no preview flag, pin-on-like, filter change restarts the carousel and drops pins", () => {
  const fs = require("fs"), path = require("path");
  const src = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.js"), "utf8");
  assert.ok(src.includes('"openpick-papers-filter-v1"') && !src.includes('"openpick-x-sync-v1"'), "own localStorage key");
  assert.ok(!/Flags?\.on\(|flagOn\(/.test(src.slice(src.indexOf("// ---------- floating status filter"), src.indexOf("// ---------- cross-device sync"))), "ships globally: no flag gate");
  assert.ok(src.includes("matchGroup(p, st.grp) && (fMatch(p.id, mk, st.flt) || st.keep.has(p.id))"), "cur(): filter OR pinned");
  const mp = src.slice(src.indexOf("function markPaper"), src.indexOf("// list view: the card shrinks away"));
  assert.ok(mp.includes('kind === "like" || (kind === "save" && on)') && mp.includes("st.keep.add(id)") && mp.includes("st.keep.delete(id)"), "like / save pin the paper, dismiss and un-save release it");
  const sf = src.slice(src.indexOf("function setFilter"), src.indexOf("// marks changed from outside"));
  assert.ok(sf.includes("st.keep.clear()") && sf.includes("st.ci = 0") && sf.includes("st.ps = 0") && sf.includes("render()") && sf.includes("FLT_KEY"), "a new bucket starts at paper 1, top of the poster, and is remembered");
  const dk = src.slice(src.indexOf("// ---------- floating status filter"), src.indexOf("// ---------- cross-device sync"));
  for (const s of ["(min-width: 1180px) and (not (any-pointer: coarse))", 'class="dock-pill dock-filters pp-sd-panel"', "class=\"dk dk-f f-", "dk-reset", 'data-sd="flt"', 'data-sd="x"']) assert.ok(dk.includes(s), s);
  assert.ok(!/pp-sd-trig|sdOpen|sdClose|data-sd="toggle"/.test(src), "no trigger / drawer any more: the bottom-centre dock is always visible");
  assert.ok(dk.includes("pp-sdb"), "body.pp-sdb marks the bottom-centre dock for the toast / list padding");
  assert.ok(src.includes('if (e.key === "Escape" && dkOpen)'), "Esc collapses the section navigator without touching the poster");
  assert.ok(src.includes('(e.key === "p" || e.key === "P") && !e.target.closest("a, button")'), "P keeps toggling the walkthrough");
  assert.ok(/applyCarHash\(\);\s+dockPaint\(\);/.test(src), "the dock is painted before the view is rebuilt");
});
t("status filter: KO and EN copy has the same keys for labels, tips, notes and every empty state", () => {
  const fs = require("fs"), src = fs.readFileSync(require("path").join(__dirname, "..", "papers", "papers.js"), "utf8");
  for (const s of ['fLbl: { unseen: "안 본 것", liked: "관심", saved: "북마크", hidden: "숨김" }', 'fLbl: { unseen: "Unseen", liked: "Liked", saved: "Saved", hidden: "Hidden" }'])  assert.ok(src.includes(s), s);
  for (const k of ["fTip", "fltL", "fltReset", "fltAll", "fltNote", "emUnseenT", "emUnseenP", "emLikedT", "emLikedP", "emFltT", "emFltP"]) assert.strictEqual(src.split(" " + k + ":").length - 1, 2, k + " in both languages");
});
t("status filter: the dock reuses the X page's pill classes and ships the bottom-centre + rail CSS (cache-busted)", () => {
  const fs = require("fs"), path = require("path"), css = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.css"), "utf8"), app = fs.readFileSync(path.join(__dirname, "..", "app.css"), "utf8"), html = fs.readFileSync(path.join(__dirname, "..", "papers", "index.html"), "utf8");
  for (const s of [".dock-pill {", ".dk-f.on {", ".dk-n {", ".dk-reset {", ".dk-f.f-unseen"]) assert.ok(app.includes(s), "app.css keeps " + s);
  for (const s of [".pp-sdock {", "justify-content: center", "body.pp-sdb .pp-toast", "body.pp-rail { padding-left: var(--pp-rail-pad, 0px); }", "@media (min-width: 1180px) and (not (any-pointer: coarse))"]) assert.ok(css.includes(s), s);
  assert.ok(!/pp-boxes|pp-box\b/.test(css), "the old header Saved / Dismissed chips are gone");
  assert.ok(!/pp-sd-trig|above-dock/.test(css), "the round trigger + vertical drawer CSS is gone");
  assert.ok(/papers\.css\?v=51/.test(html) && /papers\.js\?v=63/.test(html) && /app\.css\?v=70/.test(html));
});
t("marks sync: the papers doc reuses sync-core: cross-device merge, un-save / un-dismiss tombstones, no X post id involved", () => {
  assert.ok(P.SyncCore && typeof P.SyncCore.merge === "function");
  const view = (o) => Object.assign({ liked: {}, saved: {}, hidden: {}, seen: {} }, o);
  const a = Sync.applyLocal(Sync.emptyDoc(), view({ saved: { "2612.00001": true }, liked: { "2612.00002": true } }), 1000).doc;
  const b = Sync.applyLocal(Sync.emptyDoc(), view({ hidden: { "2612.00003": true } }), 2000).doc;
  let merged = Sync.merge(a, b), p = Sync.project(merged);
  assert.deepStrictEqual([Object.keys(p.saved), Object.keys(p.liked), Object.keys(p.hidden)], [["2612.00001"], ["2612.00002"], ["2612.00003"]]);
  // device A un-saves later: the newer false beats B's older true
  const a2 = Sync.applyLocal(merged, view({ liked: { "2612.00002": true }, hidden: { "2612.00003": true } }), 3000).doc;
  p = Sync.project(Sync.merge(merged, a2)); assert.deepStrictEqual(Object.keys(p.saved), []);
  // an older true from a stale device does not resurrect it
  p = Sync.project(Sync.merge(Sync.merge(merged, a2), a)); assert.deepStrictEqual(Object.keys(p.saved), []);
  // restore from the dismissed box
  const a3 = Sync.applyLocal(a2, view({ liked: { "2612.00002": true } }), 4000).doc;
  p = Sync.project(Sync.merge(Sync.merge(merged, a2), a3)); assert.deepStrictEqual(Object.keys(p.hidden), []);
  // a paper id can never be mistaken for an X post id by the X document (X ids are 18-19 digit numbers; arXiv ids contain a dot)
  assert.ok(!/^\d{15,}$/.test("2612.00001"));
});
t("marks: the papers page keeps its marks in its own keys and table, never in the X explore keys or user_state", () => {
  const fs = require("fs"), src = fs.readFileSync(require("path").join(__dirname, "../papers/papers.js"), "utf8");
  assert.ok(src.includes('"openpick-papers-marks-v1"') && src.includes('"openpick-papers-sync-v1"') && src.includes('"paper_state"'));
  assert.ok(!/from\("user_state"\)/.test(src) && !src.includes('"openpick-x-sync-v1"'));
  const mig = fs.readFileSync(require("path").join(__dirname, "../../supabase/migrations/20261212050000_paper_state.sql"), "utf8");
  assert.ok(/create table if not exists public\.paper_state/.test(mig) && /enable row level security/.test(mig) && /auth\.uid\(\)\) = user_id/.test(mig) && !/drop table|drop column|alter table public\.user_state/i.test(mig));
});
t("marks: the carousel buttons sit in the top strip, outside the poster (full-poster PNG stays pure) and the page loads sync-core", () => {
  const fs = require("fs"), src = fs.readFileSync(require("path").join(__dirname, "../papers/papers.js"), "utf8"), html = fs.readFileSync(require("path").join(__dirname, "../papers/index.html"), "utf8");
  const poster = src.slice(src.indexOf("function posterArticle"), src.indexOf("function psTipHTML"));
  assert.ok(!/actsHTML|pp-act/.test(poster));
  assert.ok(/ps-top[\s\S]{0,1400}actsHTML\(p\.id, "ps-act", "psAct"\)/.test(src));
  assert.ok(/sync-core\.js\?v=25[\s\S]*papers\.js\?v=63/.test(html));
});
// ---- no detail page: poster header links straight to the paper, list cards jump to the carousel poster, legacy #paper= -> #car= ----
t("no detail page: detailHTML, detail branching, detail-only helpers and detail CSS are gone; the poster evidence modal stays", () => {
  const fs = require("fs"), path = require("path");
  const src = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.js"), "utf8"), css = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.css"), "utf8");
  for (const k of ["detailHTML", "openId", "goList", "openEvidence(", "evMini", "figsHTML", "spreadHTML", "xpostHTML", "reproHTML", "evalHTML", "limitsHTML", "in-detail", "lastDetail", "fromList", 'data-pp="back"', 'data-pp="step"']) assert.ok(!src.includes(k), k);
  assert.ok(!/#paper=\$\{/.test(src) && !src.includes('href="#paper='), "nothing links to #paper= any more");
  for (const k of [".pp-detail", ".pp-dnav", ".pp-back", ".pp-art", ".pp-dtitle", ".in-detail", ".pp-kp", ".pp-abs", ".pp-lks"]) assert.ok(!css.includes(k), k);
  for (const k of ["function openPosterEvidence", 'data-pp="psev"', "ps-evpanel"]) assert.ok(src.includes(k), k);
});
t("legacy #paper=<id> is rewritten to #car=<id> (replaceState) before the carousel hash is applied, on load and on hashchange", () => {
  const fs = require("fs"), path = require("path");
  const src = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.js"), "utf8");
  const lg = src.slice(src.indexOf("function legacyPaperHash"), src.indexOf("\n  }\n", src.indexOf("function legacyPaperHash")));
  assert.ok(lg.includes("/^#(?:paper|p)=([\\w.\\-]+)/") && lg.includes("history.replaceState") && lg.includes('"#car=" + encodeURIComponent'), lg);
  const rd = src.slice(src.indexOf("function render() {"), src.indexOf("\n  }\n", src.indexOf("function render() {")));
  assert.ok(rd.indexOf("legacyPaperHash();") >= 0 && rd.indexOf("legacyPaperHash();") < rd.indexOf("applyCarHash();"), "render normalises before applying #car=");
  assert.ok(/hashchange", \(\) => \{ closeOverlay\(true, true\); legacyPaperHash\(\);[^\n]*render\(\); \}\);/.test(src));
});
t("poster header: title, arXiv badge and read pills (arXiv · PDF · Hugging Face · Project) open the original paper in a new tab", () => {
  const fs = require("fs"), path = require("path");
  const src = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.js"), "utf8"), css = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.css"), "utf8");
  const art = src.slice(src.indexOf("function posterArticle"), src.indexOf("const DOCK_IC"));
  assert.ok(art.includes('<h2 class="ps-title">${uRead ? `<a href="${esc(uRead)}" target="_blank" rel="noopener">'), "title links to arXiv (or PDF)");
  assert.ok(art.includes("uRead = uArxiv || uPdf;"));
  assert.ok(art.includes('<a class="ps-id ps-idl" href="${esc(uArxiv)}" target="_blank" rel="noopener"'), "arXiv badge is a link");
  for (const k of ['["arxiv", uArxiv, t.arxiv]', '["pdf", uPdf, t.pdf]', '["hf", safeUrl(lk.hf), t.hfPage]', '["project", safeUrl(lk.project), t.project]', '.filter((x) => x[1])', 'target="_blank" rel="noopener">${k === "hf"', 'class="ps-rds"']) assert.ok(art.includes(k), k);
  assert.ok(art.indexOf("pills.unshift(") < art.indexOf("const cp ="), "read pills come first in the pill row");
  assert.ok(css.includes(".ps-rd ") && css.includes(".ps-rds") && css.includes("a.ps-idl"));
});
t("list view: a card click goes to that paper's carousel poster (#car=<id>); card actions sit above the card link", () => {
  const fs = require("fs"), path = require("path");
  const src = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.js"), "utf8"), css = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.css"), "utf8");
  const card = src.slice(src.indexOf("function cardHTML"), src.indexOf("function emptyHTML"));
  assert.ok(card.includes('<a class="pp-hit" href="#car=${encodeURIComponent(p.id)}"') && card.includes("t.posterView"));
  assert.ok(card.includes('actsHTML(p.id, "in-card")'));
  assert.ok(/\.pp-acts\.in-card \{[^}]*z-index: 2/.test(css) && /\.pp-hit \{[^}]*z-index: 1/.test(css));
  assert.ok(src.includes('posterView: "포스터 보기"') && src.includes('posterView: "View poster"'));
});

// ---- v26/v27: reading list (share link, BibTeX, Markdown), shared-list mode, Fold density ----
const mkp = (o) => Object.assign({ id: "2612.12838", title: "RSI-Exam 1.0: Benchmarking", authors: ["Xinyu Ye", "Kaiwen Xiong"], author_count: 2, published: "2026-12-08", summary: { ko: "요약 문장", en: "Summary sentence" } }, o);
t("parseListHash keeps the URL's order, drops duplicates, junk and unknown ids, tolerates encoding and versions", () => {
  assert.deepStrictEqual(P.parseListHash("#list=2611.39968,2611.24578"), ["2611.39968", "2611.24578"]);
  assert.deepStrictEqual(P.parseListHash("#list=2611.39968%2C2611.24578,2611.39968,abc,,../x,2611.1,26111.39968,2612.12838v2"), ["2611.39968", "2611.24578", "2612.12838"]);
  assert.deepStrictEqual(P.parseListHash("#list=2611.39968,2611.24578,2612.00001", ["2612.00001", "2611.39968"]), ["2611.39968", "2612.00001"]); // unknown ids ignored, order kept
  assert.deepStrictEqual(P.parseListHash("#list=2611.39968,2611.24578", new Set(["2611.24578"])), ["2611.24578"]);
  for (const h of ["", "#car=2611.39968", "#list=", "#list=%E0%A4%A", null, undefined]) assert.deepStrictEqual(P.parseListHash(h), []);
  const many = Array.from({ length: 150 }, (_, i) => "2612." + String(10000 + i)).join(",");
  assert.strictEqual(P.parseListHash("#list=" + many).length, 100);
});
t("buildListUrl builds the canonical share link and round-trips through parseListHash", () => {
  assert.strictEqual(P.buildListUrl(["2611.39968", "2611.24578"]), "https://openpick.dev/papers/#list=2611.39968,2611.24578");
  assert.strictEqual(P.buildListUrl(["2611.39968", "bad", "2611.39968"]), "https://openpick.dev/papers/#list=2611.39968");
  assert.strictEqual(P.buildListUrl(["2611.39968"], "http://x.test/papers/"), "http://x.test/papers/#list=2611.39968");
  const ids = ["2612.12838", "2611.24578", "2611.39968"], url = P.buildListUrl(ids);
  assert.deepStrictEqual(P.parseListHash(url.slice(url.indexOf("#"))), ids);
});
t("buildBibtex: valid @misc entries with clean keys, escaped specials, others for truncated author lists", () => {
  const b = P.buildBibtex([mkp({ title: "Agents {at} R&D: 100% of $x_1 #1 ~ ^ \\ " }), mkp({ id: "2611.39968", authors: ["José Ñandú", "Li Wei"], author_count: 5, published: "2026-11-02", title: "Second" })]);
  const entries = b.trim().split("\n\n");
  assert.strictEqual(entries.length, 2);
  assert.ok(entries[0].startsWith("@misc{ye2026_261212838,\n"));
  assert.ok(entries[0].includes("  title={Agents \\{at\\} R\\&D: 100\\% of \\$x\\_1 \\#1 \\textasciitilde{} \\textasciicircum{} \\textbackslash{}},"), entries[0]);
  assert.ok(entries[0].includes("  author={Xinyu Ye and Kaiwen Xiong},") && entries[0].includes("  year={2026},"));
  assert.ok(entries[0].includes("  eprint={2612.12838},\n  archivePrefix={arXiv},\n  url={https://arxiv.org/abs/2612.12838}\n}"));
  assert.ok(entries[1].startsWith("@misc{nandu2026_261139968,") && entries[1].includes("author={José Ñandú and Li Wei and others},"), entries[1]);
  assert.strictEqual(P.buildBibtex([]), ""); assert.strictEqual(P.buildBibtex(null), "");
  assert.strictEqual(P.bibKey(mkp({ authors: ["Ünal"], published: "" })), "unal_261212838");
  assert.strictEqual(P.bibKey(mkp({ authors: [] })), "paper2026_261212838");
  assert.notStrictEqual(P.bibKey(mkp()), P.bibKey(mkp({ id: "2612.12839" })));
});
t("buildMarkdown: one bullet per paper with a valid arXiv link, the one-liner in the UI language and the arXiv id", () => {
  const poster = { oneliner: { ko: "한 줄 요약", en: "One liner" }, sections: [1, 2, 3, 4].map((n) => ({ n, title: { ko: "ㄱ", en: "a" }, blocks: [{ t: "summary" }] })) };
  const a = mkp({ title: "A [B] *C* _d_", poster }), b = mkp({ id: "2611.39968", title: "Plain" });
  const en = P.buildMarkdown([a, b], "en").trim().split("\n"), ko = P.buildMarkdown([a, b], "ko").trim().split("\n");
  assert.strictEqual(en.length, 2);
  assert.ok(/^- \*\*\[[^\n]+\]\(https:\/\/arxiv\.org\/abs\/2612\.12838\)\*\* — .+ \(\x60arXiv:2612\.12838\x60\)$/.test(en[0]), en[0]);
  assert.ok(en[0].includes("[A \\[B\\] \\*C\\* \\_d\\_]"), en[0]);
  assert.ok(ko[0].includes("— " + P.oneLineOf(a, "ko") + " (\x60arXiv:2612.12838\x60)") && en[0].includes("— " + P.oneLineOf(a, "en") + " ("));
  assert.strictEqual(en[1], "- **[Plain](https://arxiv.org/abs/2611.39968)** — Summary sentence (\x60arXiv:2611.39968\x60)"); // no poster: falls back to the summary
  assert.strictEqual(P.buildMarkdown([mkp({ summary: {} })], "en").trim(), "- **[RSI-Exam 1.0: Benchmarking](https://arxiv.org/abs/2612.12838)** (\x60arXiv:2612.12838\x60)");
  assert.strictEqual(P.buildMarkdown([], "ko"), "");
});
t("poster header shows only positive reproducibility pills: public or promised, never a 'not stated' pill", () => {
  const rp = P.normRepro({ repro: { code: { status: "public", url: "https://github.com/a/b" }, data: { status: "none" }, weights: { status: "promised" } } });
  assert.deepStrictEqual(P.headRepro(rp).map((x) => x.k + ":" + x.status), ["code:public", "weights:promised"]);
  assert.deepStrictEqual(P.headRepro(P.normRepro({ repro: {} })), []); assert.deepStrictEqual(P.headRepro(null), []);
  const fs = require("fs"), path = require("path");
  const src = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.js"), "utf8");
  const art = src.slice(src.indexOf("function posterArticle"), src.indexOf("const DOCK_IC"));
  assert.ok(art.includes("headRepro(rp)") && !art.includes("ps-rp miss") && !art.includes("s.rpNo"), "no 'not stated' pill in the header");
});
t("saved toolbar + shared list banner: wired to the pure helpers, in both views, KO and EN labels", () => {
  const fs = require("fs"), path = require("path");
  const src = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.js"), "utf8"), css = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.css"), "utf8");
  for (const s of ['ubShare: "리딩 리스트 공유"', 'ubBib: "BibTeX 복사"', 'ubMd: "Markdown 복사"', 'copied: "복사됨"', 'lbSave: "모두 북마크하기"', 'lbAll: "전체 논문 보기"', "공유된 리딩 리스트 · §{n}편", "북마크했어 (§{n}편)",
    'ubShare: "Share list"', 'ubBib: "Copy BibTeX"', 'ubMd: "Copy Markdown"', 'copied: "Copied"', 'lbSave: "Save all to my list"', 'lbAll: "Show all papers"', "Shared reading list · §{n} paper", "Saved (§{n})"]) assert.ok(src.includes(s.replace("§{", "$" + "{")), s);
  const ub = src.slice(src.indexOf("function ubarHTML"), src.indexOf("function flashBtn"));
  assert.ok(ub.includes('st.flt.length === 1 && st.flt[0] === "saved"') && ub.includes("savedPapers().length"), "only in the Saved box with at least one paper");
  const lr = src.slice(src.indexOf("function listHTML"), src.indexOf("// ---------- carousel"));
  assert.ok(lr.includes("st.list ? listBarHTML(list.length) : ubarHTML()"), "banner / toolbar sit above both the grid and the carousel");
  assert.ok(src.includes("buildListUrl(papers.map((p) => p.id))") && src.includes("buildBibtex(papers)") && src.includes("buildMarkdown(papers, LANG)"));
  assert.ok(src.includes("setTimeout(() => { if (btn.isConnected)") && src.includes("}, 1800)"), "flips back after ~1.8s");
  const ap = src.slice(src.indexOf("function applyListHash"), src.indexOf("function exitList"));
  assert.ok(ap.includes("parseListHash(h, st.rows.map((r) => r.id))") && ap.includes('st.grp = ""; st.keep.clear()') && ap.includes("else if (st.list)"), ap);
  assert.ok(src.includes("if (st.list) { const m = new Map(st.rows.map((r) => [r.id, r])); return st.list.map((id) => m.get(id)).filter(Boolean); }"), "list order, ignores dismissed marks");
  assert.ok(src.includes("if (!st.rows || st.list) return;"), "the poster never rewrites #list= into #car=");
  const sv = src.slice(src.indexOf("function saveAllShared"), src.indexOf("function boxNoteHTML"));
  assert.ok(sv.includes("marksStore()") && sv.includes('toggleMark(mk, "save", id)'), "Save all writes the marks (and so syncs)");
  assert.ok(/applyListHash\(\);\s+applyCarHash\(\);/.test(src), "list hash first, then the carousel hash");
  for (const s of [".pp-ubar", ".pp-ubtn", ".pp-lbar", ".pp-ubtn.done"]) assert.ok(css.includes(s), s);
});
t("Fold density: compact top chrome (title row folded away, toggles + chips on one row) and a smaller section navigator", () => {
  const fs = require("fs"), path = require("path");
  const css = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.css"), "utf8");
  const v27 = css.slice(css.indexOf("v27: Galaxy Z Fold 7"));
  assert.ok(v27.includes("@media (min-width: 600px) and (max-width: 899px) and (min-height: 561px)") && v27.includes(".pp-view.pp-car-mode > .pp-head { display: none; }"));
  assert.ok(/\.pp-view\.pp-car-mode \.pp-chips[^{]*\{ grid-column: 2; \}/.test(v27) && /@media \(max-width: 600px\) \{ \.ps-car \{ --ps-cs: 42px; \}/.test(css));
});

// ---------- header utilities: Buy Me a Coffee, Sync, Help ----------
const fsH = require("fs"), pathH = require("path");
const readX = (...p) => fsH.readFileSync(pathH.join(__dirname, "..", ...p), "utf8");
t("header: the utility buttons sit in .top-right (coffee, sync, ?, KO/EN) with the home page's ids and classes; no \"< 홈\" button: X and Papers are peer views of the top-left switcher", () => {
  const html = readX("papers", "index.html");
  const row = html.slice(html.indexOf('<div class="top-right">'), html.indexOf("</header>"));
  const order = ['id="bmcBtn"', 'id="syncBtn"', 'id="guideBtn"', 'id="langToggle"'].map((k) => row.indexOf(k));
  assert.ok(order.every((i) => i >= 0) && order.every((v, i) => i === 0 || v > order[i - 1]), "order coffee, sync, ?, language: " + order);
  assert.ok(!/ppHome|pp-home/.test(html) && !/ppHome|pp-home/.test(readX("papers", "papers.js")) && !/pp-home/.test(readX("papers", "papers.css")), "the home link and every reference to it are gone");
  assert.ok(!("home" in P.CHROME_I18N.ko) && /id="brandSwBtn"/.test(html), "the brand switcher is the way to X");
  assert.ok(/class="bmc-btn" id="bmcBtn" href="https:\/\/buymeacoffee\.com\/chansung" target="_blank" rel="noopener"/.test(row));
  assert.ok(/class="sync-btn" id="syncBtn" aria-haspopup="dialog"/.test(row) && /class="guide-btn" id="guideBtn" aria-haspopup="dialog"/.test(row));
  const home = readX("index.html"); // same link as the home page's header button
  assert.ok(home.includes('id="bmcBtn" href="https://buymeacoffee.com/chansung"') && P.BMC_URL === "https://buymeacoffee.com/chansung");
});
t("header: the page reuses /app.css for the coffee, sync, ? and dialog look (no copied styles) and the assets were bumped", () => {
  const html = readX("papers", "index.html"), app = readX("app.css"), css = readX("papers", "papers.css");
  assert.ok(/\/app\.css\?v=70/.test(html) && /papers\.css\?v=51/.test(html) && /papers\.js\?v=63/.test(html));
  for (const sel of [".bmc-btn", ".sync-btn", ".guide-btn", ".sm-card", ".sm-back", ".sm-gh", ".sm-user", ".sm-actions", ".sdot", "body.sm-open"]) assert.ok(app.includes(sel), sel);
  assert.ok(!/^\.(bmc-btn|sync-btn|guide-btn|sm-card)\b/m.test(css), "papers.css must not redefine the shared look");
  assert.ok(css.includes("v29: header utilities") && !css.includes(".ppsm-stats"), "narrow phones keep the header on one line; the old papers-only Sync stats block is gone (the dialog is the shared one)");
});
t("header: KO and EN copy has the same keys, and the \"?\" doodle copy covers every callout in both languages", () => {
  const ko = P.CHROME_I18N.ko, en = P.CHROME_I18N.en;
  assert.deepStrictEqual(Object.keys(ko).sort(), Object.keys(en).sort());
  for (const k of Object.keys(ko)) assert.strictEqual(typeof ko[k], typeof en[k], k);
  assert.ok(!("hpRows" in ko) && !("hpTitle" in en), "the old help modal copy is gone");
  const keys = ["title", "done", "next", "sw", "chips", "dockTabs", "dockFlt", "dock", "acts", "actsD", "ev", "nav", "find", "sync"];
  assert.deepStrictEqual(Object.keys(ko.gd), keys); assert.deepStrictEqual(Object.keys(en.gd), keys);
  for (const k of keys) assert.ok(ko.gd[k] && en.gd[k] && ko.gd[k] !== en.gd[k], k);
  assert.ok(/RSI/.test(ko.gd.chips) && /RSI/.test(en.gd.chips) && /서베이/.test(ko.gd.chips) && /survey/i.test(en.gd.chips), "three axes, no surveys");
  assert.ok(/관심·북마크·숨김/.test(ko.gd.acts) && /근거/.test(ko.gd.ev) && /자동 읽기/.test(ko.gd.nav) && /동기화|기기/.test(ko.gd.sync));
  assert.strictEqual(ko.syDone("10:00"), "동기화됨 · 10:00 KST"); assert.strictEqual(en.syDone("10:00"), "Synced · 10:00 KST");
});
t("oauth redirect: same pattern as the home page (origin + pathname), always the /papers/ directory", () => {
  assert.strictEqual(P.oauthRedirectTo({ origin: "https://openpick.dev", pathname: "/papers/" }), "https://openpick.dev/papers/");
  assert.strictEqual(P.oauthRedirectTo({ origin: "https://openpick.dev", pathname: "/papers/index.html" }), "https://openpick.dev/papers/");
  assert.strictEqual(P.oauthRedirectTo({ origin: "https://openpick.dev", pathname: "/papers" }), "https://openpick.dev/papers/");
  assert.strictEqual(P.oauthRedirectTo({ origin: "http://localhost:8000", pathname: "/papers/" }), "http://localhost:8000/papers/");
  const src = readX("papers", "papers.js"), home = readX("app.js");
  assert.ok(/signInWithOAuth\(\{ provider, options: \{ redirectTo: oauthRedirectTo\(location\) \} \}\)/.test(src));
  assert.ok(home.includes("redirectTo: location.origin + location.pathname"));
});
t("oauth return: only a poster or reading-list hash is put back after the login round trip", () => {
  assert.strictEqual(P.safeReturnHash("#car=2612.12838"), "#car=2612.12838");
  assert.strictEqual(P.safeReturnHash("#list=2612.12838,2612.00001"), "#list=2612.12838,2612.00001");
  for (const bad of ["", null, undefined, "#car=", "#car=a b", "#car=<script>", "#x=1", "#list=abc", "https://evil.example/", "#car=" + "a".repeat(80), "#access_token=1"]) assert.strictEqual(P.safeReturnHash(bad), "", String(bad));
});
t("sync modal numbers: counts of liked / saved / dismissed marks", () => {
  assert.deepStrictEqual(P.markCounts({ liked: { a: true, b: true }, saved: { a: true }, hidden: {} }), { liked: 2, saved: 1, hidden: 0 });
  assert.deepStrictEqual(P.markCounts(null), { liked: 0, saved: 0, hidden: 0 });
  assert.deepStrictEqual(P.markCounts(P.emptyMarks()), { liked: 0, saved: 0, hidden: 0 });
});
t("auth wiring: same Supabase project, key and session storage key as the home page; PKCE; sign-in, sign-out, session restore and Realtime stop", () => {
  const src = readX("papers", "papers.js"), home = readX("app.js");
  for (const k of ["SB_URL", "SB_KEY", "SB_AUTH_KEY", "SB_LIB", "SB_SRI"]) { const m = src.match(new RegExp("const " + k + ' = "([^"]+)"')), h = home.match(new RegExp("const " + k + ' = "([^"]+)"')); assert.ok(m && h && m[1] === h[1], k + " matches the home page"); }
  assert.ok(/flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true/.test(src), "the login code is exchanged on return");
  assert.ok(/onAuthStateChange\(\(ev, session\) => \{ setTimeout\(/.test(src), "never await supabase calls inside the auth callback");
  assert.ok(/async function hdrSignOut\(\)[\s\S]*auth\.signOut\(\)[\s\S]*onSession\(null\)/.test(src));
  const stop = src.slice(src.indexOf("function syStop()"), src.indexOf("function syStop()") + 700);
  assert.ok(/removeChannel\(sy\.channel\)/.test(stop) && /sy\.user = null/.test(stop), "sign-out stops the Realtime subscription");
  assert.ok(!/removeItem|setItem/.test(stop), "local marks are kept on sign-out");
  assert.ok(/function authReturn\(\)/.test(src) && /authReturn\(\);[^]*render\(\);\s+verify\(codeBack\)/.test(src), "the hash is restored before the first render");
  assert.ok(/function syPaint\(\) \{[^\n]*hdrPaint\(\); \}/.test(src), "sync status updates repaint the button and dialog");
  assert.ok(/marksStore\(\) \{[^\n]*syNote\(\); hdrPaint\(\); \}/.test(src), "mark changes update the counts");
});
t("dialogs: role=dialog + aria-modal, Escape / backdrop / close button, focus trap, arrows blocked behind the dialog", () => {
  const src = readX("papers", "papers.js");
  const ui = readX("sync-ui.js");
  assert.ok(!/ppSyTitle|ppSyncModal|data-hd=/.test(src), "the papers-only Sync dialog is gone: the shared one (sync-ui.js, #syncModal) is used");
  assert.strictEqual((ui.match(/role="dialog" aria-modal="true" aria-labelledby="smTitle"/g) || []).length, 2, "sync-ui.js: the Sync dialog + the update-email question");
  assert.ok(/e\.key === "Escape"[^\n]*hdrClose/.test(src) && /data-sy="close"/.test(ui) && /data-sy=close/.test(src) && /e\.key === "Tab"/.test(src));
  assert.ok(/addEventListener\("keydown", hdrKeys, true\)/.test(src) && /Arrow\(Left\|Right\)\|\[0-9\]/.test(src));
  assert.ok(/aria-label="' \+ esc\(L\.close\)/.test(ui));
});

// ---- v32: hands-free walkthrough (carousel poster): section -> top-level block spotlight ----
const fakeEl = (cls, kids, text) => ({ classList: { contains: (c) => cls.split(" ").includes(c) }, cls, children: kids || [], textContent: text != null ? text : (kids || []).map((k) => k.textContent).join(" ") });
t("walkthrough blocks: direct children only, header skipped, titled flow = 1 block, two-column row and claim cards split, never deeper", () => {
  const li = (x) => fakeEl("", [fakeEl("ps-ci", [], "1"), fakeEl("", [], x)]);
  const sec1 = fakeEl("ps-sec", [fakeEl("ps-sh", [], "① Setup"), fakeEl("ps-sum", [], "summary"), fakeEl("ps-bt ps-flowh", [], "Flow"), fakeEl("ps-flow", [li("a"), li("b"), li("c")]), fakeEl("ps-tilewrap", [fakeEl("ps-tiles", [fakeEl("ps-tile", [], "1"), fakeEl("ps-tile", [], "2")])])]);
  const g1 = P.walkBlocks(sec1);
  assert.deepStrictEqual(g1.map((g) => g.map((e) => e.cls)), [["ps-sum"], ["ps-bt ps-flowh", "ps-flow"], ["ps-tilewrap"]]);
  const sec2 = fakeEl("ps-sec", [fakeEl("ps-sh", [], "② Claims"), fakeEl("ps-claims", [li("c1"), li("c2"), li("c3")]), fakeEl("ps-blk ps-lbblk", [fakeEl("ps-bt", [], "bars"), fakeEl("ps-lb", [li("x"), li("y")])])]);
  assert.strictEqual(P.walkBlocks(sec2).length, 4, "3 claim cards + the bar card");
  const sec3 = fakeEl("ps-sec", [fakeEl("ps-sh", [], "③"), fakeEl("ps-two ps-ev2", [fakeEl("ps-ev", [], "eval"), fakeEl("ps-blk", [fakeEl("ps-buls", [li("p"), li("q")])])])]);
  assert.deepStrictEqual(P.walkBlocks(sec3).map((g) => g[0].cls), ["ps-ev", "ps-blk"], "one block per column, bullets inside stay inside");
  const flowNoTitle = fakeEl("ps-sec", [fakeEl("ps-sh"), fakeEl("ps-flow", [li("a")])]);
  assert.strictEqual(P.walkBlocks(flowNoTitle).length, 1);
  const many = fakeEl("ps-sec", [fakeEl("ps-sh")].concat([1, 2, 3, 4, 5, 6, 7].map((i) => fakeEl("ps-blk", [], "b" + i))));
  const gm = P.walkBlocks(many);
  assert.strictEqual(gm.length, P.WALK.maxBlocks); assert.strictEqual(gm[4].length, 3, "extra trailing blocks merge into the last one");
  assert.deepStrictEqual(P.walkBlocks(null), []); assert.deepStrictEqual(P.walkBlocks(fakeEl("ps-sec", [fakeEl("ps-sh")])), []);
});
t("walkthrough blocks over every live poster layout (summary/flow/tiles/split/bars/bullets/claims/scale/two/eval/lims/repro): 1-5 blocks per section", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", "papers", "papers.js"), "utf8");
  // rendered block classes, as blockHTML() writes them
  for (const k of ['class="ps-sum"', 'class="ps-bt ps-flowh"', 'class="ps-flow"', 'class="ps-tilewrap"', 'class="ps-blk', 'class="ps-claims"', 'class="ps-two', 'class="ps-ev"', 'class="ps-sh"']) assert.ok(src.includes(k), k);
  const L = (k) => fakeEl(k, [], k);
  const lay = { summary: () => [L("ps-sum")], flow: () => [L("ps-flow")], "flow*": () => [L("ps-bt ps-flowh"), L("ps-flow")], tiles: () => [L("ps-tilewrap")], "tiles*": () => [L("ps-blk")], split: () => [L("ps-blk")], bars: () => [L("ps-blk ps-lbblk")], bullets: () => [L("ps-blk")], scale: () => [L("ps-blk ps-scaleblk")],
    claims: () => [fakeEl("ps-claims", [L("li"), L("li"), L("li")])], lims: () => [L("ps-blk ps-limblk")], repro: () => [L("ps-blk")], eval: () => [L("ps-ev")] };
  const two = (a, b) => [fakeEl("ps-two", [].concat(lay[a](), lay[b]()))];
  // the section layouts used by the 17 live papers (papers.jsonl, 2026-12-12)
  const secs = [["summary", "flow", "tiles"], ["summary", "flow", "tiles", "split", "bars"], ["summary", "flow*", "tiles"], ["summary", "flow*", "bullets"], ["summary", "flow", "tiles", "bullets"], ["claims", "bars"], ["claims", "scale"], ["claims", "tiles"], ["claims", "split"], [["eval", "tiles"]], [["eval", "bars"]], [["eval", "bullets"]], ["lims", "repro"], [["lims", "tiles"], "repro"]];
  for (const s of secs) {
    const kids = [L("ps-sh")].concat(...s.map((x) => (Array.isArray(x) ? two(x[0], x[1]) : lay[x]())));
    const g = P.walkBlocks(fakeEl("ps-sec", kids));
    assert.ok(g.length >= 1 && g.length <= 5, JSON.stringify(s) + " -> " + g.length);
    assert.ok(g.every((els) => els.every((e) => e.cls !== "ps-sh")), "header never a block");
  }
});
t("walkthrough dwell: reading-paced from text length, clamped to 2.6-5.2 s", () => {
  assert.strictEqual(P.walkDwell(0), 2600); assert.strictEqual(P.walkDwell(-5), 2600); assert.strictEqual(P.walkDwell("x"), 2600);
  assert.strictEqual(P.walkDwell(60), 1700 + 60 * 24);
  assert.strictEqual(P.walkDwell(100), 4100);
  assert.strictEqual(P.walkDwell(5000), 5200);
  assert.ok(P.walkDwell(80) < P.walkDwell(120), "longer text stays longer");
  assert.strictEqual(P.walkTextLen([{ textContent: "  a  b \n c " }, { textContent: "dd" }, null]), 5 + 2);
});
t("walkthrough steps: top -> S1B1 -> S1B2 ... -> next section -> done after the last block (back to the paper top), empty sections skipped", () => {
  const c = [3, 2, 2, 2];
  const seq = []; let s = -1, b = -1;
  for (let i = 0; i < 20; i++) { const n = P.walkNext(c, s, b); if (n.done) { seq.push("done"); break; } seq.push(n.s + ":" + n.b); s = n.s; b = n.b; }
  assert.deepStrictEqual(seq, ["0:0", "0:1", "0:2", "1:0", "1:1", "2:0", "2:1", "3:0", "3:1", "done"]);
  assert.deepStrictEqual(P.walkNext([0, 2, 0, 1], -1, -1), { s: 1, b: 0, done: false });
  assert.deepStrictEqual(P.walkNext([0, 2, 0, 1], 1, 1), { s: 3, b: 0, done: false });
  assert.deepStrictEqual(P.walkNext([], -1, -1), { s: -1, b: -1, done: true });
  assert.deepStrictEqual(P.walkNext(null), { s: -1, b: -1, done: true });
  assert.deepStrictEqual(P.walkNext([2, 2], 1, 1), { s: -1, b: -1, done: true });
});
t("walkthrough auto-scroll: stays when the block is inside the safe zone, centres it above the dock, top-aligns a tall block, clamps", () => {
  const z = { scrollTop: 300, safeTop: 100, safeBottom: 600, max: 2000 };
  assert.strictEqual(P.walkScrollY(Object.assign({}, z, { top: 150, bottom: 400 })), 300, "already visible: no motion");
  assert.strictEqual(P.walkScrollY(Object.assign({}, z, { top: 700, bottom: 900 })), 300 + (700 - (100 + 150)), "below the dock: centred");
  assert.strictEqual(P.walkScrollY(Object.assign({}, z, { top: 650, bottom: 1400 })), 300 + 550, "taller than the zone: top at the zone top");
  assert.strictEqual(P.walkScrollY(Object.assign({}, z, { top: -900, bottom: -800 })), 0, "never above 0");
  assert.strictEqual(P.walkScrollY(Object.assign({}, z, { top: 5000, bottom: 5100 })), 2000, "never past the end");
  assert.strictEqual(P.walkScrollY({ scrollTop: 40, top: NaN, bottom: 1, safeTop: 0, safeBottom: 10, max: 9 }), 40);
});
t("walkthrough pause hooks: wheel, real finger drag (>10px), scrollbar drag and scroll keys count as the reader taking over; taps and our own scrolls do not", () => {
  const g = P.walkUserGesture;
  assert.ok(g({ type: "wheel", deltaY: 30 })); assert.ok(!g({ type: "wheel", deltaY: 0, deltaX: 0 }));
  assert.ok(g({ type: "touchmove", dx: 0, dy: -24 })); assert.ok(!g({ type: "touchmove", dx: 3, dy: 4 }), "a tap's jitter is not a scroll");
  assert.ok(g({ type: "pointerdown", onScrollbar: true })); assert.ok(!g({ type: "pointerdown", onScrollbar: false }));
  for (const k of ["PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End", " "]) assert.ok(g({ type: "keydown", key: k }), k);
  assert.ok(!g({ type: "keydown", key: " ", inControl: true }), "Space on a button presses it");
  assert.ok(!g({ type: "keydown", key: "ArrowLeft" }) && !g({ type: "scroll" }) && !g(null));
});
t("walkthrough controller wiring: Play/Pause in the dock (KO/EN labels, aria-pressed), pauses on gestures, dialogs, hidden tab, leaving the carousel; new paper restarts at its top", () => {
  const src = readX("papers", "papers.js"), css = readX("papers", "papers.css");
  for (const k of ["자동 읽기 일시정지", "자동 읽기 재생", "Pause walkthrough", "Play walkthrough"]) assert.ok(src.includes(k), k);
  const btn = src.slice(src.indexOf("function walkBtnHTML()"), src.indexOf("function walkBtnPaint()"));
  assert.ok(/data-pp="pswalk"/.test(btn) && /aria-pressed="\$\{wk\.run\}"/.test(btn) && /aria-label=/.test(btn) && /title=/.test(btn));
  assert.ok(/id="psDock"[^\n]*\$\{walkBtnHTML\(\)\}<i class="ps-dsep"/.test(src), "the toggle sits in the floating dock");
  assert.ok(/a === "pswalk"\) \{ walkToggle\(\); psDockOpen\(false\); \}/.test(src));
  const blk = src.slice(src.indexOf("function walkBlocked()"), src.indexOf("function walkClear()"));
  for (const k of ["document.hidden", "ovl", "sheet", "shareMenu", "hd.sync.open", "gd.open", "brandSwMenu"]) assert.ok(blk.includes(k), "holds while " + k);
  for (const ev of ['addEventListener("wheel"', 'addEventListener("touchmove"', 'addEventListener("pointerdown"', 'addEventListener("visibilitychange", () => { if (!wk.run)']) assert.ok(src.includes(ev), ev);
  assert.ok(/walkUserGesture\(\{ type: "wheel"[^\n]*walkUser\(\)/.test(src) && /walkUserGesture\(\{ type: "touchmove"[^\n]*walkUser\(\)/.test(src));
  assert.ok(/function walkUser\(\)[\s\S]{0,260}walkPause\(false\)/.test(src), "a gesture pauses without turning auto-play off");
  assert.ok(/function walkToggle\(\) \{ if \(wk\.run\) walkPause\(true\); else walkPlay\(\); psDockPop\(\); \}/.test(src), "the button pause is remembered");
  assert.ok(/if \(nx\.done\) walkTop\(true\); else walkSet\(nx\.s, nx\.b, true\);/.test(src), "after the last block: back to the top of the same paper");
  assert.ok(/if \(id !== wk\.id\) \{\n      wk\.id = id; wk\.s = -1; wk\.b = -1; wk\.run = wk\.auto;/.test(src), "a new paper starts at its top and plays when auto is on");
  assert.ok(/walkMount\(\);\n  \}\n  \/\/ Share sheet/.test(src), "psShow hands over to the walkthrough");
  assert.ok(/psPaint\(st\.ps > 0\); walkMount\(\); return; \}\n    walkStop\(\);/.test(src), "leaving the poster carousel stops it");
  assert.ok(/behavior: reduced\(\) \? "auto" : "smooth"/.test(src.slice(src.indexOf("function walkScrollTo"))), "reduced motion: no smooth scroll");
  const wz = src.slice(src.indexOf("function walkZone()"), src.indexOf("function walkScrollTo"));
  assert.ok(wz.includes('getElementById("psDTrig")') && wz.includes('#ppSDock:not([hidden]) .dock-pill') && wz.includes("railOn() ? null") && /safeBottom: lim - 14/.test(wz), "the safe zone ends above the navigator circle and the bottom-centre status dock (not the rail)");
  assert.ok(/psGo\(0\); else psGo\(k, bi\);/.test(src), "tapping a block jumps the spotlight to it");
  assert.ok(/e\.key === "p" \|\| e\.key === "P"/.test(src));
  for (const k of [".ps-wk", ".ps-dsep", ".ps-wb-on", '.ps-poster[data-walk][data-focus="1"] .ps-s1 .ps-wb:not(.ps-wb-on)', "@keyframes psWkBar", '.ps-poster[data-walk="hold"] .ps-wb-on::after { animation-play-state: paused; }']) assert.ok(css.includes(k), k);
  const wb = css.slice(css.indexOf(".ps-wb-on {"), css.indexOf(".ps-wb-on {") + 400);
  assert.ok(!/transform|font-size|font-weight|padding|margin/.test(wb), "spotlight never changes size: no reflow");
  assert.ok(/@media \(max-width: 959px\), \(max-height: 760px\) \{ \.ps-wk \{ width: 32px; height: 32px; \}/.test(css), "compact dock keeps 32px buttons (40px dock)");
  assert.ok(/prefers-reduced-motion: reduce\) \{\n  \.ps-wb \{[^\n]*\n  \.ps-wb-on::after \{ display: none; \}/.test(css));
});

t("walkthrough flash fix: a step never strips .ps-wb from blocks that stay, sibling dimming is scoped to the lit section, entering a section snaps its non-lit blocks to .62, pace-bar restart never drops the dimming", () => {
  const src = readX("papers", "papers.js"), css = readX("papers", "papers.css");
  const set = src.slice(src.indexOf("function walkSet(s, b, scroll)"), src.indexOf("function walkTop(scroll)"));
  assert.ok(!/walkUnpaint\(post\)/.test(set), "walkSet no longer clears every block before repainting");
  assert.ok(/const entering = wk\.s !== s;\s*wk\.s = s;/.test(set), "entering = section changed (read before wk.s is updated)");
  const paint = src.slice(src.indexOf("function walkPaintBlocks("), src.indexOf("// light section s / block b"));
  assert.ok(/const keep = new Set\(map\.flat\(2\)\)/.test(paint), "every section's top-level blocks keep .ps-wb while walking");
  assert.ok(/if \(!keep\.has\(el\)\)/.test(paint), "only blocks outside the poster map are unpainted");
  assert.ok(/ps-wb-snap/.test(paint) && /void post\.offsetWidth/.test(paint), "snap + bar restart reflow happen with all .ps-wb in place");
  assert.ok(!/void el\.offsetWidth; el\.classList\.add\("ps-wb-on"\)/.test(src), "no reflow between stripping and re-adding block classes");
  assert.ok(css.includes(".ps-wb.ps-wb-snap { transition: none; }") && css.includes(".ps-wb-on.ps-wb-re::after { animation: none; }"));
  assert.ok(!/\.ps-poster\[data-walk\] \.ps-wb:not\(\.ps-wb-on\) \{/.test(css), "non-lit sections' blocks are not dimmed twice");
  for (const n of [1, 2, 3, 4]) assert.ok(css.includes('.ps-poster[data-walk][data-focus="' + n + '"] .ps-s' + n + ' .ps-wb:not(.ps-wb-on)'), "scoped dimming " + n);
});


// ---------- v35: bottom-centre status dock, bottom-right section navigator, screen wake lock ----------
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
t("wake lock: createWakeLock is exported, and an unsupported browser is a silent no-op", async () => {
  assert.strictEqual(typeof P.createWakeLock, "function");
  for (const nav of [null, {}, { wakeLock: {} }, { wakeLock: { request: 1 } }]) {
    const w = P.createWakeLock(nav, { visibilityState: "visible" });
    assert.strictEqual(w.supported, false);
    w.set(true); w.onVisibility(); w.onGesture(); w.set(false);
    assert.deepStrictEqual(w.state(), { want: false, held: false, rejected: false });
  }
});
const wlDone = (async () => {
  // lifecycle: acquire while wanted + visible, release when not, re-acquire on return, retry after a rejection, swallow errors
  let f = fakeWL(), w = P.createWakeLock(f.nav, f.doc);
  assert.strictEqual(w.supported, true);
  w.set(true); await wlTick(); await wlTick();
  assert.strictEqual(f.log.held, 1, "acquired while the walkthrough runs"); assert.strictEqual(w.state().held, true);
  w.set(true); await wlTick(); assert.strictEqual(f.log.req, 1, "no second request while held");
  w.set(false); await wlTick(); assert.strictEqual(f.log.held, 0, "released on pause / list view"); assert.strictEqual(w.state().held, false);
  w.set(true); await wlTick(); await wlTick(); assert.strictEqual(f.log.held, 1);
  f.doc.visibilityState = "hidden"; w.onVisibility(); await wlTick(); assert.strictEqual(f.log.held, 0, "released when the tab is hidden");
  f.doc.visibilityState = "visible"; w.onVisibility(); await wlTick(); await wlTick(); assert.strictEqual(f.log.held, 1, "re-acquired when visible again and still wanted");
  f.log.locks[f.log.locks.length - 1].sysRelease(); assert.strictEqual(w.state().held, false, "a system release clears our handle");
  w.onVisibility(); await wlTick(); await wlTick(); assert.strictEqual(f.log.held, 1, "and it is requested again");
  w.set(false); await wlTick();
  // hidden at set(true): no request until visible
  f = fakeWL(); f.doc.visibilityState = "hidden"; w = P.createWakeLock(f.nav, f.doc);
  w.set(true); await wlTick(); assert.strictEqual(f.log.req, 0, "never requested while hidden");
  f.doc.visibilityState = "visible"; w.onVisibility(); await wlTick(); await wlTick(); assert.strictEqual(f.log.held, 1);
  // rejection (needs a user gesture / battery saver): swallowed, retried on the next gesture only
  f = fakeWL({ reject: 1 }); w = P.createWakeLock(f.nav, f.doc);
  w.set(true); await wlTick(); await wlTick(); assert.deepStrictEqual(w.state(), { want: true, held: false, rejected: true }); assert.strictEqual(f.log.req, 1, "no retry loop");
  w.onVisibility(); await wlTick(); await wlTick(); assert.strictEqual(f.log.held, 1, "visible again retries");
  f = fakeWL({ reject: 1 }); w = P.createWakeLock(f.nav, f.doc); w.set(true); await wlTick(); await wlTick();
  w.onGesture(); await wlTick(); await wlTick(); assert.strictEqual(f.log.held, 1, "a gesture retries after a rejection");
  w.onGesture(); await wlTick(); assert.strictEqual(f.log.req, 2, "a gesture while held does nothing");
  w.set(false); await wlTick(); w.onGesture(); await wlTick(); assert.strictEqual(f.log.req, 2, "a gesture while not wanted does nothing");
  // want flips off while the request is pending -> the late lock is dropped
  f = fakeWL({ delay: 15 }); w = P.createWakeLock(f.nav, f.doc);
  w.set(true); await wlTick(); w.set(false); await new Promise((r) => setTimeout(r, 40));
  assert.strictEqual(f.log.held, 0, "late lock released"); assert.strictEqual(w.state().held, false);
  // a throwing release / request never escapes
  const bad = { wakeLock: { request: async () => ({ release: () => { throw new Error("x"); } }) } };
  w = P.createWakeLock(bad, { visibilityState: "visible" }); w.set(true); await wlTick(); await wlTick(); w.set(false); await wlTick();
  n++;
})().catch((e) => { console.error("FAIL wake lock lifecycle"); console.error(e); process.exit(1); });
t("wake lock: wired to the walkthrough (running + carousel + visible + not blocked), gestures, visibility and dialogs", () => {
  const fs = require("fs"), path = require("path"), src = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.js"), "utf8");
  assert.ok(/const wl = createWakeLock\(/.test(src) && /wk\.run && st\.view === "car"/.test(src) && /!walkBlocked\(\)/.test(src), "wanted only while the auto-walkthrough runs in the carousel");
  const ws = src.slice(src.indexOf("function walkBtnPaint()"), src.indexOf("function walkBtnPaint()") + 900);
  assert.ok(ws.includes("wakeSync()"), "synced from the play/pause button paint");
  assert.ok(/function walkStop\(\)[\s\S]{0,300}wakeSync\(\)/.test(src), "released when the carousel is left");
  assert.ok(src.includes("wl.onGesture()") && src.includes("wl.onVisibility()"), "retried on a gesture, released when hidden");
  for (const fn of ["openSheet", "closeSheet", "openOverlay", "closeOverlay", "openShare", "closeShare"]) assert.ok(new RegExp("function " + fn + "\\([^)]*\\) \\{[^\\n]*setTimeout\\(wakeSync, 0\\)").test(src) || new RegExp("function " + fn + "\\([^)]*\\) \\{\\s*setTimeout\\(wakeSync, 0\\)").test(src), fn + " re-syncs the lock");
  assert.ok(!/addEventListener\("(unhandledrejection)"/.test(src));
});
t("section navigator: one circle with the active icon, click unfolds the list, pop cue on every state change, Esc / outside tap collapse", () => {
  const fs = require("fs"), path = require("path"), src = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.js"), "utf8"), css = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.css"), "utf8");
  assert.ok(/id="psDock"[^\n]*data-open="false"/.test(src) && src.includes('id="psDTrig"') && src.includes('data-pp="psdock"') && src.includes('id="psDMenu"') && src.includes('aria-controls="psDMenu"'), "trigger + menu markup");
  const pt = src.slice(src.indexOf("function psDockPaint"), src.indexOf("function psDockPaint") + 1400);
  assert.ok(/dkLast\.act !== act/.test(pt) && /psDockPop\(\)/.test(pt) && /IC\.x/.test(pt), "pops when the section changes (menu closed); the open trigger shows a close icon");
  assert.ok(/function psDockPop\(\)[\s\S]{0,260}classList\.add\("pop"\)[\s\S]{0,260}1300/.test(src), "pop class held ~1.3s");
  assert.ok(/a === "psdock"\) \{ psDockOpen\(!dkOpen\); \}/.test(src) && /a === "psstep"\)[^\n]*psDockOpen\(false\); psDockPop\(\)/.test(src), "click toggles; picking a section collapses + pops");
  assert.ok(/pointerdown[\s\S]{0,400}dkOpen[\s\S]{0,200}psDockOpen\(false\)/.test(src), "an outside tap collapses it");
  assert.ok(/function psShow\([^)]*\) \{[\s\S]{0,2500}psPaint\(false\); psDockPop\(\);/.test(src), "a paper switch pops it");
  for (const s of ["wkPauseS", "wkPlayS", "dkOpen:", "dkClose:"]) assert.strictEqual(src.split(s).length - 1 >= 2, true, s + " in both languages");
  for (const s of [".ps-dock { position: absolute; right: 12px; bottom: 9px;", "opacity: .66", '.ps-dock[data-open="true"]', ".ps-dock.pop", "@keyframes psDockPop", "scale(1.22)", ".ps-dtrig {", ".ps-dmenu {", ".ps-dock:has(:focus-visible) { opacity: 1; }", "@media (hover: hover) { .ps-dock:hover { opacity: 1;", "body.pp-sdb .ps-dock[data-open=\"true\"] { bottom: 66px; }", ".ps-dock.pop { animation: none; }"]) assert.ok(css.includes(s), s);
  assert.ok(!/\.ps-dock \{[^}]*left: 50%/.test(css), "no longer centred");
});


// ---------- v36: view + sort toggles live in the dock (X page layout), section-navigator tint + glow ----------
t("dock tabs: the view / sort toggles left the top bar and sit in #ppSDock as the X page's tabs pill (KO / EN, aria, tooltips, sliding thumb)", () => {
  const fs = require("fs"), path = require("path"), src = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.js"), "utf8"), css = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.css"), "utf8");
  const ch = src.slice(src.indexOf("function controlsHTML"), src.indexOf("function statsHTML"));
  assert.ok(!/pp-segs|pp-sort|data-pp="(view|sort)"/.test(ch) && ch.includes("pp-chips") && ch.includes('if (st.list) return ""'), "the top bar keeps only the curation chips");
  assert.ok(!/data-pp="view"|data-pp="sort"/.test(src), "no leftover top-bar handlers");
  const di = src.slice(src.indexOf("function sdInner()"), src.indexOf("function sdWire()"));
  assert.ok(di.includes('class="dock-in"') && di.includes("dock-pill dock-tabs pp-sd-tabs") && di.includes('tabGroup("pp-tg-view"') && di.includes('tabGroup("pp-tg-sort"') && di.includes("pp-dsep2"), "tabs pill with a view group, a divider and a sort group");
  assert.ok(di.includes("st.list ?"), "shared reading list: view tabs only, no sort / status pill");
  assert.ok(src.includes('role="tablist"') && src.includes('role="tab"') && src.includes('data-sd="\${kind}"') && src.includes("aria-selected"), "tab semantics");
  assert.ok(/const sdShow = \(\) => !!st\.rows && st\.gate === "open";/.test(src), "the dock also shows in shared-list mode (so the view can still be switched)");
  assert.ok(/function setView\(v\)[\s\S]{0,260}VIEW_KEY[\s\S]{0,80}render\(\)/.test(src) && /function setSort\(v\)[\s\S]{0,200}st\.ci = 0; st\.ps = 0; render\(\)/.test(src), "view is remembered, sort restarts at paper 1");
  assert.ok(src.includes('b.dataset.sd === "view" || b.dataset.sd === "sort"') && src.includes("e.detail > 0") , "a mouse / touch pick hands the keyboard back to the poster (P, arrows)");
  assert.ok(/function tabInd\(\)[\s\S]{0,700}--ix[\s\S]{0,200}--iy/.test(src) && src.includes('sdEl.classList.add("ind-ready")'), "thumb position handed to CSS, no slide on first paint");
  assert.ok(src.includes("railQ.addEventListener") && src.includes("tabInd();") , "re-measured on resize / layout change");
  assert.ok(/dockLayout\(\); tabInd\(\);/.test(src) && src.includes('querySelector(".dock-in").getBoundingClientRect().width'), "rail width follows the whole stack");
  for (const k of ["viewLabel", "sortLabel", "viewList", "viewCar", "newest"]) assert.strictEqual(src.split(" " + k + ":").length - 1, 2, k + " in both languages");
  for (const s of [".pp-tg {", ".pp-sdock .pp-tg .tab-ind", ".pp-sdock.ind-ready .pp-tg .tab-ind", ".pp-sdock .pp-dsep2", "transform: translateY(var(--iy, 0px))", "@media (max-width: 380px)", "@media (max-width: 520px) { body.pp-sdb .ps-dock { bottom: 66px; } }", "@media (max-width: 720px) { body.pp-sdb .ps-dock[data-open=\"true\"] { bottom: 66px; } }"]) assert.ok(css.includes(s), s);
});
t("section navigator polish: per-section hue, tinted glass at a readable rest opacity, layered bloom on every pop, reduced-motion safe", () => {
  const fs = require("fs"), path = require("path"), src = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.js"), "utf8"), css = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.css"), "utf8");
  assert.ok(src.includes("dock.dataset.sec = String(act)"), "the active section index drives the hue");
  const v36 = css.slice(css.indexOf("section navigator polish (v36)"));
  for (const s of ['@property --dkc { syntax: "<color>"', '.ps-dock[data-sec="1"] { --dkc: #7ab8ff; }', '--dkc: #b58eff', '--dkc: #5eead4', '--dkc: #fbbf24', "--dk-rest:", "--dk-peak:", "psDockGlow 1.3s", "@keyframes psDockGlow", "@keyframes psDockIco", "drop-shadow(", ".ps-dock .ps-dmenu .ps-dk.on", '.ps-dock[data-open="true"] { border-color']) assert.ok(v36.includes(s), s);
  assert.ok(/\.ps-dock \{ position: absolute; right: 12px; bottom: 9px;[^}]*opacity: \.66/.test(css), "rest opacity .66");
  assert.ok(/@media \(prefers-reduced-motion: reduce\) \{[^\n]*\.ps-dock\.pop \{ animation: none; box-shadow: var\(--dk-peak\)/.test(v36), "reduced motion keeps a static glow instead of the animation");
  assert.ok(!/overflow: visible/.test(v36.slice(0, 200)), "the glow is the element's own box-shadow, so overflow: hidden does not clip it");
});


t("desktop rail: its top lines up with the poster card (carousel) / first grid row (list), re-aligned after every render and resize, clamped to fit the viewport", () => {
  const fs = require("fs"), path = require("path"), src = fs.readFileSync(path.join(__dirname, "..", "papers", "papers.js"), "utf8");
  const dt = src.slice(src.indexOf("function dockTop()"), src.indexOf("// ---------- cross-device sync"));
  assert.ok(dt.includes('document.getElementById("psScroll")') && dt.includes(".pp-view .pp-grid") && /anchor\.getBoundingClientRect\(\)\.top/.test(dt), "anchored to the poster card / grid");
  assert.ok(/root\.innerHeight - h - 16/.test(dt) && /Math\.max\(RAIL_TOP/.test(dt), "never clipped at the bottom, never above the top margin");
  assert.ok(/mountCar\(\);\s+dockTop\(\);/.test(src) && src.includes("fitCar(); dockTop();"), "re-aligned after the view is rebuilt and on resize");
});

// ---------- "?" doodle guide ----------
t("doodle guide: notes are placed clear of each other, the button bar, their own box and the screen edge, on desktop and phone-sized screens", () => {
  const measure = (text, maxW) => { const w = Math.min(maxW, Math.ceil(text.length * 15)) + 18, lines = Math.ceil(text.length * 15 / Math.max(60, maxW)); return { w, h: lines * 34 + 4 }; };
  const box = (x, y, w, h, col) => ({ rect: { x, y, w, h }, col, pad: 7 });
  const long = "가나다라마바사 아자차카타파하 가나다라마";
  const cases = [
    { W: 1360, H: 800, mobile: false, specs: [
      { key: "sw", boxes: [box(24, 16, 210, 40, "y")], note: long, sides: ["below", "right"], mw: 330 },
      { key: "chips", boxes: [box(420, 90, 520, 44, "p")], note: long, sides: ["below", "above"], mw: 400 },
      { key: "t", boxes: [box(40, 190, 190, 110, "y")], note: long, sides: ["right", "above"], mw: 300 },
      { key: "f", boxes: [box(40, 310, 190, 200, "p")], note: long, sides: ["right", "above"], mw: 320 },
      { key: "a", boxes: [box(900, 150, 200, 44, "m"), box(1120, 150, 40, 40, "y")], note: long, sides: ["below", "left", "above"], mw: 360 },
      { key: "n", boxes: [box(1240, 700, 46, 46, "y")], note: long, sides: ["left", "above"], mw: 320 },
    ], placed: [{ x: 600, y: 730, w: 160, h: 50 }] },
    { W: 390, H: 844, mobile: true, specs: [{ key: "dock", boxes: [box(20, 770, 120, 50, "y"), box(150, 770, 220, 50, "p")], note: long, sides: ["above"], mw: 360 }], placed: [{ x: 10, y: 12, w: 370, h: 54 }] },
  ];
  for (const c of cases) {
    const { notes, holes } = P.gdPlace(c.specs, Object.assign({ M: 10, measure }, c));
    assert.strictEqual(notes.length, c.specs.length);
    notes.forEach((a, i) => {
      assert.ok(a.nr.x >= 10 && a.nr.y >= 10 && a.nr.x + a.nr.w <= c.W - 10 && a.nr.y + a.nr.h <= c.H - 10, a.sp.key + " stays on screen");
      a.own.forEach((o) => assert.strictEqual(P.gdOverlap(a.nr, o), 0, a.sp.key + " never covers its own control"));
      c.placed.forEach((p) => assert.strictEqual(P.gdOverlap(a.nr, p), 0, a.sp.key + " clears the button bar"));
      notes.slice(i + 1).forEach((b) => assert.strictEqual(P.gdOverlap(a.nr, b.nr, 6), 0, a.sp.key + " / " + b.sp.key + " never overlap"));
      holes.filter((h) => !a.own.includes(h)).forEach((h) => assert.strictEqual(P.gdOverlap(a.nr, h), 0, a.sp.key + " keeps off other highlighted controls"));
    });
  }
});
t("doodle guide: hand-drawn geometry is deterministic and a rough box is drawn twice", () => {
  const r = { x: 10, y: 20, w: 120, h: 40 };
  assert.deepStrictEqual(P.gdRoughBox(r, 5), P.gdRoughBox(r, 5)); assert.strictEqual(P.gdRoughBox(r, 5).length, 2);
  assert.ok(/^M[\d. -]+ C/.test(P.gdRoughArrow({ x: 0, y: 0 }, { x: 80, y: 60 }, 3)) && (P.gdRoughArrow({ x: 0, y: 0 }, { x: 80, y: 60 }, 3).match(/ M/g) || []).length === 1, "a curved shaft plus a two-stroke head");
  assert.deepStrictEqual(P.gdUnion([{ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 5, w: 10, h: 10 }]), { x: 0, y: 0, w: 30, h: 15 });
  assert.deepStrictEqual(P.gdPad({ x: 5, y: 5, w: 10, h: 10 }, 2), { x: 3, y: 3, w: 14, h: 14 });
  assert.deepStrictEqual(P.GD_COL, { y: "#ffe14d", p: "#ff7ab8", m: "#5ff5cc" });
});
t("doodle guide wiring: ? opens the home page's .gd overlay (no copied styles), holds the walkthrough and wake lock, closes on click / button / Esc, no help modal left", () => {
  const src = readX("papers", "papers.js"), css = readX("papers", "papers.css"), app = readX("app.css");
  for (const c of [".gd {", ".gd-svg", ".gd-dim", ".gd-ink", ".gd-note", ".gd-bar", ".gd-skip", ".gd-next", ".gd-dots", "html.gd-lock", ".guide-btn"]) assert.ok(app.includes(c), c + " comes from /app.css");
  assert.ok(!/^\.gd[-\s{.]/m.test(css), "papers.css must not redefine the shared doodle look");
  assert.ok(/getElementById\("guideBtn"\)\?\.addEventListener\("click", \(\) => gdOpen\(\)\)/.test(src) && !/hdrOpen\("help"\)|ppHelpModal|hHelpModalHTML/.test(src));
  for (const sel of ["#brandSw", ".pp-chips", "#ppSDock .pp-sd-tabs", "#ppSDock .pp-sd-panel", "#psAct", "#psShare", ".ps-evb", "#psDock", "#syncBtn"]) assert.ok(src.includes('"' + sel + '"') || src.includes(sel), "targets " + sel);
  const key = src.slice(src.indexOf("function gdKey(e)"), src.indexOf("function gdSoon()"));
  assert.ok(/e\.key === "Escape"[^\n]*gdClose\(\)/.test(key) && /e\.key === "Tab"/.test(key) && /ArrowRight/.test(key) && /stopPropagation/.test(key));
  const open = src.slice(src.indexOf("async function gdOpen()"), src.indexOf("function gdClose()")), close = src.slice(src.indexOf("function gdClose()"), src.indexOf("function gdKey(e)"));
  assert.ok(/gd\.open = true;[^\n]*\n\s*setTimeout\(wakeSync, 0\)/.test(open), "opening holds the walkthrough and releases the wake lock");
  assert.ok(/gd\.open = false;/.test(close) && /setTimeout\(wakeSync, 0\)/.test(close) && /classList\.remove\("gd-lock"\)/.test(close), "closing resumes it");
  assert.ok(/gd-skip"\)\) return gdClose\(\);\s+if \(gd\.mobile\) gdStep\(1\); else gdClose\(\);/.test(open), "click closes (a phone steps through, the last step closes)");
  assert.ok(/mobile = W <= 700/.test(src) && /gd\.steps = mobile \? all : \[0\]/.test(src), "same breakpoint and one-step-at-a-time phone flow as the home page");
  assert.ok(/html\.gd-lock \.ps-dock \{ opacity: 1; \}/.test(css));
});

wlDone.then(() => console.log(`papers: ${n} tests passed`));

// ---- v38: next-update countdown (daily 09:00 KST), search, and the shared Sync button / dialog ----
t("next update: counts down to the next 09:00 KST, rolls over at 09:00, always at least 1 minute", () => {
  const at = (iso) => Date.parse(iso);
  let n = P.nextDailyInfo(at("2026-12-13T03:37:00Z"), 9); // 12:37 KST
  assert.deepStrictEqual([n.hours, n.mins, n.slot], [20, 23, "09:00"]);
  assert.strictEqual(new Date(n.at).toISOString(), "2026-12-14T00:00:00.000Z", "next run = 09:00 KST tomorrow");
  n = P.nextDailyInfo(at("2026-12-12T23:59:30Z"), 9); assert.deepStrictEqual([n.hours, n.mins], [0, 1], "08:59:30 KST -> 1 minute (rounded up)");
  n = P.nextDailyInfo(at("2026-12-13T00:00:00Z"), 9); assert.deepStrictEqual([n.hours, n.mins], [24, 0], "exactly 09:00 KST -> the next day's run");
  n = P.nextDailyInfo(at("2026-12-13T00:00:01Z"), 9); assert.deepStrictEqual([n.hours, n.mins], [24, 0]);
  n = P.nextDailyInfo(at("2026-12-12T15:00:00Z"), 9); assert.deepStrictEqual([n.hours, n.mins], [9, 0], "midnight KST -> 9h");
  n = P.nextDailyInfo(at("2026-12-12T22:10:00Z"), 9); assert.deepStrictEqual([n.hours, n.mins], [1, 50], "07:10 KST, independent of the viewer's time zone");
  assert.strictEqual(P.nextDailyInfo(0).slot, "09:00", "hour defaults to 09");
});
t("next update copy: same pattern as the X page (KO/EN), with the run time in the tooltip", () => {
  const ko = P.CHROME_I18N.ko, en = P.CHROME_I18N.en, app = readX("app.js"), BT = String.fromCharCode(96), D = "$";
  assert.strictEqual(ko.nextUpd(ko.nextUpdIn(20, 23)), "다음 업데이트까지 <b>20시간 23분</b>");
  assert.strictEqual(en.nextUpd(en.nextUpdIn(20, 23)), "Next update in <b>20h 23m</b>");
  assert.strictEqual(ko.nextUpdIn(0, 5), "5분"); assert.strictEqual(ko.nextUpdIn(3, 0), "3시간"); assert.strictEqual(en.nextUpdIn(0, 1), "1m"); assert.strictEqual(en.nextUpdIn(24, 0), "24h");
  assert.strictEqual(ko.nextUpdAt("09:00"), "다음 업데이트 09:00 KST"); assert.strictEqual(en.nextUpdAt("09:00"), "Next update 09:00 KST");
  assert.ok(app.includes("nextUpd: (t) => " + BT + "다음 업데이트까지 <b>" + D + "{t}</b>" + BT) && app.includes("nextUpd: (t) => " + BT + "Next update in <b>" + D + "{t}</b>" + BT), "the X page uses the same words");
  assert.strictEqual(ko.dataNote(17, "12월 13일 09:30 KST"), "17편 · 갱신 12월 13일 09:30 KST"); assert.strictEqual(en.dataNote(1, "x"), "1 paper · updated x");
  const html = readX("papers", "index.html"), home = readX("index.html");
  for (const id of ['class="nu-row" id="nextUpdRow"', 'class="next-upd" id="nextUpd"', 'id="nextUpdText"', '<span class="live"><i class="pulse"></i><span id="dataNote">']) { assert.ok(html.includes(id), id); assert.ok(home.includes(id), "home has " + id); }
  assert.ok(html.indexOf('id="langToggle"') < html.indexOf('id="dataNote"') && html.indexOf('id="dataNote"') < html.indexOf('id="nextUpdRow"'), "same order as the home header");
  const src = readX("papers", "papers.js");
  assert.ok(/PAPER_RUN_HOUR = 9/.test(src) && /matchMedia\("\(min-width: 1150px\)"\)/.test(src) && /60e3 - \(Date\.now\(\) % 60e3\) \+ 50/.test(src), "same placement breakpoint + per-minute tick as the X page");
});
const rowS = (o) => Object.assign({ id: "2612.00001", title: "Harness Evolution for Search Agents", authors: ["Xikai Liu", "Bin Wen"], affiliations: ["Kling"], subtags: ["benchmark"], axes: ["eval-methodology"], x_posts: [], published: "2026-12-01",
  summary: { en: "SearchEvo evolves the harness.", ko: "SearchEvo는 하네스를 진화시켜." }, key_points: { en: ["Locked evaluation layers"], ko: ["평가 계층은 잠금"] }, abstract: "We study open-web agents.", claims: [{ key: "s0", type: "s", en: "Up to +10.1 DRACO points", ko: "DRACO 최대 +10.1" }],
  poster: { oneliner: { ko: "평가는 고정, 하네스만 진화", en: "Evaluation locked, only the harness evolves" } } }, o);
t("search: every word must match; title > arXiv id > authors > tags > summary/key points > abstract/claims; KO and EN text both searchable", () => {
  const a = rowS(), b = rowS({ id: "2612.00002", title: "Deep Research Agents", authors: ["Ana Kim"], affiliations: [], subtags: ["deep-research"], axes: ["research-agent"], summary: { en: "A harness for research.", ko: "리서치 하네스" }, key_points: {}, claims: [], poster: null, abstract: "" });
  const ids = (q) => P.searchPapers([a, b], q).map((p) => p.id);
  assert.deepStrictEqual(ids("harness"), ["2612.00001", "2612.00002"], "title hit ranks above a summary hit");
  assert.deepStrictEqual(ids("harness  research"), ["2612.00002"], "every word must match somewhere");
  assert.deepStrictEqual(ids("2612.00002"), ["2612.00002"]); assert.deepStrictEqual(ids("arxiv:2612.00001"), ["2612.00001"]);
  assert.deepStrictEqual(ids("Bin Wen"), ["2612.00001"]); assert.deepStrictEqual(ids("kling"), ["2612.00001"], "affiliation");
  assert.deepStrictEqual(ids("하네스만"), ["2612.00001"], "Korean poster one-liner"); assert.deepStrictEqual(ids("평가 계층"), ["2612.00001"], "Korean key point");
  assert.deepStrictEqual(ids("DRACO"), ["2612.00001"], "claims"); assert.deepStrictEqual(ids("open-web"), ["2612.00001"], "abstract");
  assert.deepStrictEqual(ids("리서치 에이전트"), ["2612.00002"], "axis label (KO)");
  assert.deepStrictEqual(ids("Evaluation"), ["2612.00001"]);
  assert.deepStrictEqual(ids(""), ["2612.00001", "2612.00002"], "an empty query keeps the given order"); assert.deepStrictEqual(ids("zzz"), []);
  assert.deepStrictEqual(ids("HARNESS evolution"), ["2612.00001"], "case-insensitive, NFKC");
  assert.deepStrictEqual(ids("harnessevolution"), ["2612.00001"], "spaces ignored as a fallback (like the X finder)");
  assert.ok(P.paperScore(a, P.searchTokens("harness")) > P.paperScore(b, P.searchTokens("harness")));
  assert.deepStrictEqual(P.searchTokens("  arXiv:2612.1  @Kim "), ["2612.1", "kim"]);
  assert.strictEqual(P.hlHTML("Harness <x> harness", ["harness"]), "<mark>Harness</mark> &lt;x&gt; <mark>harness</mark>");
  assert.strictEqual(P.hlHTML("a&b", []), "a&amp;b");
});
t("search UI: the X finder's entry points (dock button incl. the desktop rail, the row pill on phones, the / key), overlay classes from /make.css, Esc / clear / live filtering", () => {
  const src = readX("papers", "papers.js"), html = readX("papers", "index.html"), mk = readX("make.css"), css = readX("papers", "papers.css");
  assert.ok(/\/make\.css\?v=6/.test(html), "papers loads the X finder's stylesheet");
  for (const c of ["dock-pill dock-find", "dk dk-find", "mk-findpill", "mk-root", "mk-panel", "mk-sbox", "mk-input", "mk-clear", "mk-close", "mk-body", "mk-list", "mk-row", "mk-empty", "mk-count", "mk-fnote"]) assert.ok(src.includes(c), c);
  for (const c of [".dock-find .dk-find", ".mk-findpill", ".mk-root", ".mk-row mark"]) assert.ok(mk.includes(c), "make.css " + c);
  assert.ok(/e\.key === "\/"/.test(src) && /e\.key === "Escape"[^\n]*fdClose/.test(src) && /data-fd="clear"/.test(src), "/ opens, Esc closes, a clear button");
  assert.ok(/if \(fd\.open\) return; \/\/ the finder owns the keyboard/.test(src), "arrows never move the poster behind the finder");
  assert.ok(/fd\.typing = setTimeout\(\(\) => \{ fd\.q = inp\.value\.trim\(\)/.test(src) && /140\)/.test(src), "live filtering, debounced like the X finder");
  assert.ok(/location\.hash = "car=" \+ encodeURIComponent\(id\)/.test(src), "a result opens that paper's poster (list or carousel)");
  assert.ok(/body\.mk-on \.pp-sdock/.test(css), "phones: the finder sheet hides the bottom dock, like the X page");
  for (const l of ["ko", "en"]) { const f = P.CHROME_I18N[l].fd; for (const k of ["find", "findLong", "findTitle", "kbd", "ph", "clear", "byAxis", "byAxisSub", "papers", "noRes", "noResSub", "noteAll", "noteBack", "noteOff"]) assert.ok(typeof f[k] === "string" && f[k], l + " " + k); assert.ok(typeof f.results === "function" && typeof f.noteOn === "function" && typeof f.hiddenOut === "function"); }
  assert.strictEqual(P.CHROME_I18N.ko.fd.find, "검색"); assert.strictEqual(P.CHROME_I18N.en.fd.find, "Search");
});
t("sync: / and /papers render the SAME button and dialog (sync-ui.js), copy identical to the X page, P pip for admins with preview on", () => {
  const S = require("../sync-ui.js"), app = readX("app.js"), src = readX("papers", "papers.js"), html = readX("papers", "index.html"), home = readX("index.html");
  assert.strictEqual(P.SyncUI, S, "papers.js uses the shared module");
  for (const l of ["ko", "en"]) for (const [k, v] of Object.entries(S.STR[l])) assert.strictEqual(typeof v === "function" ? String(P.CHROME_I18N[l][k]) : P.CHROME_I18N[l][k], typeof v === "function" ? String(v) : v, l + " " + k);
  assert.ok(/sync-ui\.js\?v=2[\s\S]*app\.js\?v=94/.test(home) && /sync-ui\.js\?v=2[\s\S]*papers\.js\?v=63/.test(html), "both pages load it before their app script");
  assert.ok(/SyncUI\.paintButton\(\$\("#syncBtn"\), syncCtx\(\), Flags, morphInto\)/.test(app) && /SyncUI\.paintButton\(document\.getElementById\("syncBtn"\), syCtx\(\), FL, SyncUI\.morphInto\)/.test(src), "same button renderer");
  assert.ok(/SyncUI\.modalHTML\(syncCtx\(\)/.test(app) && /SyncUI\.modalHTML\(syCtx\(\)/.test(src), "same dialog renderer");
  assert.ok(!/syTitle:|syLead:|syRow1:/.test(app) && !/syTitle:|syLead:/.test(src), "the copy lives only in sync-ui.js");
  assert.ok(/m\.id = "syncModal"; m\.className = "sm"/.test(src) && /decorateSyncModal/.test(src) && /pwa\.js\?v=4/.test(html) && /pwa\.js\?v=4/.test(home), "same #syncModal, pwa.js rows on both pages");
  assert.ok(/data-sy=close/.test(src) && /"pv-master"/.test(src) && /"pv-flag"/.test(src) && /"ml-toggle"/.test(src), "papers wires the same actions (preview panel, update emails)");
  assert.ok(/FL\.subscribe\(\(\) => \{ applyFlagsNow\(\); hdrPaint\(\); \}\)/.test(src), "the P pip follows the admin / preview switches live");
  const btn = '<button type="button" class="sync-btn" id="syncBtn" aria-haspopup="dialog"><span class="sb-t">Sync</span></button>';
  assert.ok(html.includes(btn) && home.includes(btn), "same static markup");
  assert.ok(/fetch\(location\.pathname \+ "\?_="/.test(readX("pwa.js")), "pwa.js compares a page against its own HTML (so /papers never sees a fake update)");
});
t("NB-597: nothing stacked above the papers - title block for screen readers only, no countdown/search row under the header, search in the dock on phones too", () => {
  const css = readX("papers", "papers.css"), html = readX("papers", "index.html");
  assert.ok(/\.pp-view > \.pp-head, \.pp-view\.pp-car-mode > \.pp-head \{ position: absolute !important;[^}]*clip-path: inset\(50%\)/.test(css));
  assert.ok(/body\.pp-page \.pp-hero > \.nu-row \{ display: none; \}/.test(css), "the countdown row (and its search pill) are gone below 1150px");
  assert.ok(/@media \(max-width: 600px\) \{\s*\.pp-sdock \.dock-find \{ display: flex;/.test(css), "phones get the dock search button");
  assert.ok(/body\.pp-sdb \.gd-bar:not\(\.top\)/.test(css), "guide buttons ride above the bottom dock");
  assert.ok(/papers\.css\?v=51/.test(html) && /papers\.js\?v=63/.test(html));
});
t("dock icon hints: long-press (touch) / hover (mouse) tooltip on every /papers/ dock icon (view, sort, status filters, reset, search), like the X page's dock", () => {
  const src = readX("papers", "papers.js"), css = readX("papers", "papers.css"), html = readX("papers", "index.html");
  for (const k of ["bindDockTips(sdEl);", "}, 450);", "> 10)", "performance.now() + 60000", "performance.now() + 500", "setTimeout(() => hideDockTip(), 2400)", '"contextmenu"', 'e.pointerType === "mouse"', "setTimeout(() => showDockTip(b), 320)", "stopImmediatePropagation", 'role", "tooltip"']) assert.ok(src.includes(k), k);
  for (const k of ['data-tip="${esc(T().tabTip[k])}"', 'data-tip="${esc(t.fTip[k])}"', "data-tip=\"' + esc(t.fltReset) + '\"", 'data-tip="${esc(CH().fd.find + " (/)")}"']) assert.ok(src.includes(k), k);
  assert.strictEqual((src.match(/tabTip: \{/g) || []).length, 2, "KO + EN tab tips");
  for (const s of ["목록: 논문을 카드 목록으로 훑어보기", "List: skim the papers as cards", "Trending: most traction first"]) assert.ok(src.includes(s), s);
  assert.ok(/\.dock-tip#ppDockTip \{ z-index: 70; \}/.test(css) && /#ppSDock \.dk, #ppSDock \.dk-reset \{ -webkit-touch-callout: none;/.test(css));
  assert.ok(/papers\.css\?v=51/.test(html) && /papers\.js\?v=63/.test(html));
});
t("NB-599 papers: an empty status bucket / topic shows Built's filter empty-state card, and 'back to default' clears the topic and the status filter", () => {
  const fs2 = require("fs"), path2 = require("path");
  const src = fs2.readFileSync(path2.join(__dirname, "..", "papers", "papers.js"), "utf8"), app = fs2.readFileSync(path2.join(__dirname, "..", "app.js"), "utf8");
  const fn = src.slice(src.indexOf("function emptyHTML"), src.indexOf("const ubBtn"));
  assert.ok(fn.includes('<div class="flt-empty glass pp-flt-empty"><div class="es-ico">') && fn.includes('class="ghost-btn'), "Built card markup + classes");
  assert.ok(fn.includes('data-pp="default"') && src.includes('else if (a === "default") { st.grp = ""; setFilter([]); }'), "reset goes back to the default view");
  assert.ok(!/pp-empty-box|pp-em-ic/.test(fn) && !/pp-empty-box/.test(fs2.readFileSync(path2.join(__dirname, "..", "papers", "papers.css"), "utf8")), "the old papers-only empty box is gone");
  assert.ok(app.includes('return `<div class="flt-empty glass"><div class="es-ico">${ICON.check}</div>'), "Built still renders the reference card");
  for (const s of ['feH: "고른 조건에 맞는 논문이 없어"', 'feBtn: "기본 보기로"', 'feH: "No papers match this filter"', 'feBtn: "Back to default"']) assert.ok(src.includes(s), s);
});

t("NB-621 title eye-catch: grapheme split, ~5 s at the default pace, shortened with a shorter pace, public (no flag), loaded before papers.js / all.js", () => {
  const TP = require("../titlepop.js"), rdT = (f) => require("fs").readFileSync(require("path").join(__dirname, "..", f), "utf8"), src = rdT("titlepop.js");
  assert.deepStrictEqual(TP.graphemes("\uac00\ub098 e\u0301 \ud83c\uddf0\ud83c\uddf7"), ["\uac00", "\ub098", " ", "e\u0301", " ", "\ud83c\uddf0\ud83c\uddf7"]);
  assert.strictEqual(TP.total(10), 5000); assert.strictEqual(TP.total(15), 5000); assert.strictEqual(TP.total(20), 5000);
  assert.strictEqual(TP.total(5), 2500, "5 s pace: at most half the pace");
  const lng = TP.plan(90, 5000); assert.ok(Math.abs(lng.span - 5000) <= 2, "long title fills ~5 s");
  assert.strictEqual(TP.plan(6, 5000).step, TP.MAX_STEP, "short title: per-grapheme step is capped");
  assert.ok(TP.plan(6, 5000).span < 2000);
  assert.ok(/Intl\.Segmenter/.test(src) && /prefers-reduced-motion/.test(src) && /aria-label/.test(src));
  const P_ = rdT("papers/index.html"), A_ = rdT("all/index.html");
  assert.ok(/titlepop\.js\?v=1[\s\S]*papers\.js\?v=63/.test(P_) && /titlepop\.js\?v=1[\s\S]*all\.js\?v=30/.test(A_));
  assert.ok(/walkTopWait\(\)/.test(rdT("papers/papers.js")) && /car\.tpIntro/.test(rdT("all.js")));
  assert.ok(!/flags/i.test(src), "public feature, not gated by flags.js");
});

t("NB-628: Papers share URL uses /papers/p/<id>/ when present in manifest and falls back to #p=<id> when missing", () => {
  assert.strictEqual(P.paperShareUrl("2612.28759", "ko", "https://openpick.dev/papers/", { "2612.28759": true }), "https://openpick.dev/papers/p/2612.28759/");
  assert.strictEqual(P.paperShareUrl("2612.28759", "en", "https://openpick.dev/papers/", { "2612.28759": true }), "https://openpick.dev/papers/p/2612.28759/en/");
  assert.strictEqual(P.paperShareUrl("2612.99999", "ko", "https://openpick.dev/papers/", { "2612.28759": true }), "https://openpick.dev/papers/#p=2612.99999");
  assert.strictEqual(P.paperShareUrl("2612.99999", "en", "https://openpick.dev/papers/", {}), "https://openpick.dev/papers/?lang=en#p=2612.99999");
  const manifest = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "..", "papers", "p", "manifest.json"), "utf8"));
  assert.ok(manifest.posts && manifest.posts["2612.28759"], "manifest includes 2612.28759");
  assert.ok(Object.keys(manifest.posts).length >= 42, "all 42 papers in manifest");
});

t("Round 3: one visible paper hides the flank arrows, axis chips share labels across list / carousel, 0-count axis chips are disabled, empty state names the axis", () => {
  const fs3 = require("fs"), path3 = require("path"); const src = fs3.readFileSync(path3.join(__dirname, "../papers/papers.js"), "utf8"), css = fs3.readFileSync(path3.join(__dirname, "../papers/papers.css"), "utf8");
  assert.strictEqual(src.split("n <= 1 ? " + String.fromCharCode(34) + " hidden" + String.fromCharCode(34)).length - 1, 2, "both flank arrows hidden at 1 / 1");
  assert.ok(/querySelectorAll\("\.ps-side"\)\.forEach\(\(b\) => \{ b\.hidden = n <= 1; \}\)/.test(src), "resync keeps the flank arrows hidden / shown with the list size");
  assert.ok(/\.ps-side\[hidden\] \{ display: none !important; \}/.test(css));
  assert.ok(!/\.pp-car-mode \.pp-chips \.pp-cl \{ display: none/.test(css), "carousel no longer forces the short axis names");
  assert.ok(/const off = g\.k !== "all" && !c\[g\.k\] && on !== g\.k;/.test(src) && /\$\{off \? " disabled" : ""\}/.test(src), "0-count axis chip disabled unless active");
  assert.ok(/\.pp-chip\.zero, \.pp-chip:disabled \{ opacity: \.4;/.test(css), "dimmed");
  for (const s of ['emAxisT: (a) => `No ${a} papers to see right now`', 'emAxisT: (a) => `‘${a}’에 지금 볼 논문이 없어`', "t.viewHidden(c.hidden)"]) assert.ok(src.includes(s), s);
  assert.ok(!src.includes("숨기기") && !css.includes("숨기기"));
});
