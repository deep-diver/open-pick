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
console.log(`papers: ${n} tests passed`);
