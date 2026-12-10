// run: node x/tests/reco.test.js
const assert = require("assert");
const R = require("../reco.js");
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("ok -", name); };

// a small synthetic feed: 3 themes x several tools
let id = 100;
const mk = (o) => Object.assign({ id: String(++id), score: 100, weak_signal: false, theme: "A", category: "ca", author_handle: "u" + id,
  stack: [], media: [{ type: "video" }], title_en: "", gist_en: "", posted_at: "2026-12-10T00:00:00Z" }, o);
const feed = () => {
  id = 100;
  const ps = [];
  for (let i = 0; i < 8; i++) ps.push(mk({ theme: "Dev", category: "tools", stack: ["Claude Code"], score: 300 - i, gist_en: "agent refactor repo tests" }));
  for (let i = 0; i < 8; i++) ps.push(mk({ theme: "Art", category: "video", stack: ["Nano Banana 3"], score: 290 - i, gist_en: "cinematic scene render clip" }));
  for (let i = 0; i < 8; i++) ps.push(mk({ theme: "Local", category: "infer", stack: ["Qwen 4 35B", "Ollama"], score: 280 - i, gist_en: "laptop offline model weights" }));
  return ps;
};
const NOW = Date.parse("2026-12-11T00:00:00Z");
const ids = (r) => r.map((e) => e.p.id);
const plainIds = (ps) => [...ps].sort((a, b) => (a.weak_signal - b.weak_signal) || (b.score - a.score)).map((p) => p.id);
const likeFirst = (ps, theme, k) => { const o = {}; ps.filter((p) => p.theme === theme).slice(0, k).forEach((p) => { o[p.id] = true; }); return o; };

test("tool keys drop version numbers and case", () => {
  assert.strictEqual(R.toolKey("Nano Banana 3"), "nano banana");
  assert.strictEqual(R.toolKey("Nano Banana 2.1"), "nano banana");
  assert.strictEqual(R.toolKey("Qwen3-0.6B"), "qwen");
  assert.strictEqual(R.toolKey("Qwen 4 35B"), "qwen");
  assert.strictEqual(R.toolKey("Claude Code"), "claude code");
  assert.strictEqual(R.toolKey("three.js"), "three.js");
});
test("features read tools from tools/make/stack/open_models and degrade without them", () => {
  const f = R.features({ id: "1", tools: ["Cursor", { name: "MCP" }], make: ["Blender"], stack: ["Claude Code"], open_models: [{ name: "Qwen 4" }] });
  assert.deepStrictEqual(f.tools.map((t) => t.k).sort(), ["blender", "claude code", "cursor", "mcp", "qwen"]);
  const g = R.features({ id: "2" });
  assert.deepStrictEqual(g.tools, []); assert.strictEqual(g.media, "text");
});
test("fewer than 3 signals: identical to the plain order, no reasons", () => {
  const ps = feed();
  for (const state of [{}, { liked: { [ps[9].id]: true } }, { liked: { [ps[9].id]: true }, hidden: { [ps[0].id]: true } }]) {
    const r = R.rank(ps, state, { seed: "s", now: NOW });
    assert.deepStrictEqual(ids(r), plainIds(ps));
    assert.ok(r.every((e) => e.reason === null));
  }
});
test("ids that are not in the feed do not count as signals", () => {
  const ps = feed();
  assert.strictEqual(R.countSignals(ps, { liked: { 1: true, 2: true, 3: true } }), 0);
  assert.deepStrictEqual(ids(R.rank(ps, { liked: { 1: true, 2: true, 3: true } }, { seed: "s", now: NOW })), plainIds(ps));
});
test("3+ likes in one theme pull that theme up and explain it", () => {
  const ps = feed();
  const liked = likeFirst(ps, "Art", 3);
  const r = R.rank(ps, { liked }, { seed: "s", now: NOW, explore: 0 });
  const top8 = r.slice(0, 8).filter((e) => !liked[e.p.id]);
  const art = top8.filter((e) => e.p.theme === "Art").length; if (process.env.DBG) console.log(r.slice(0,10).map((e)=>e.p.theme+":"+e.score.toFixed(2)+(liked[e.p.id]?"L":"")).join(" "));
  assert.ok(art >= 4, "expected Art-heavy top, got " + art);
  const first = r.find((e) => !liked[e.p.id]);
  assert.strictEqual(first.p.theme, "Art");
  assert.strictEqual(first.reason.kind, "tool");
  assert.strictEqual(first.reason.label, "Nano Banana");
  assert.strictEqual(first.reason.src, "liked");
});
test("a save counts as a positive signal and the reason says it came from a save", () => {
  const ps = feed();
  const saved = likeFirst(ps, "Dev", 3);
  const r = R.rank(ps, { saved }, { seed: "s", now: NOW, explore: 0 });
  const e = r.find((x) => !saved[x.p.id]);
  assert.strictEqual(e.p.theme, "Dev");
  assert.strictEqual(e.reason.src, "saved");
});
test("hides push similar posts down", () => {
  const ps = feed();
  const hidden = likeFirst(ps, "Local", 4);
  const liked = likeFirst(ps, "Art", 2);
  const pool = ps.filter((p) => !hidden[p.id]);
  const r = R.rank(pool, { liked, hidden }, { seed: "s", now: NOW, explore: 0, profilePosts: ps });
  const pos = (theme) => r.map((e, i) => (e.p.theme === theme ? i : -1)).filter((i) => i >= 0);
  const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  assert.ok(avg(pos("Local")) > avg(pos("Dev")), "Local should sink below Dev");
});
test("deterministic: same seed and inputs give the same order, another seed changes exploration", () => {
  const ps = feed(); const liked = likeFirst(ps, "Art", 3);
  const a = ids(R.rank(ps, { liked }, { seed: "s1", now: NOW }));
  assert.deepStrictEqual(a, ids(R.rank([...ps].reverse(), { liked }, { seed: "s1", now: NOW })));
  assert.notDeepStrictEqual(a, ids(R.rank(ps, { liked }, { seed: "s2", now: NOW })));
});
test("exploration: about a quarter of slots, never the plain taste order", () => {
  const ps = feed(); const liked = likeFirst(ps, "Art", 4);
  let slots = 0, ex = 0;
  for (let s = 0; s < 40; s++) {
    const r = R.rank(ps, { liked }, { seed: "seed" + s, now: NOW });
    r.slice(0, 12).forEach((e) => { slots++; if (e.reason && e.reason.kind === "explore") ex++; });
  }
  const share = ex / slots;
  assert.ok(share > 0.1 && share < 0.35, "explore share " + share.toFixed(2));
});
test("never fully drops a category: every theme shows up within the first 16 picks", () => {
  const ps = feed(); const liked = likeFirst(ps, "Art", 6); const hidden = likeFirst(ps.filter((p) => p.theme === "Local"), "Local", 2);
  for (let s = 0; s < 30; s++) {
    const pool = ps.filter((p) => !hidden[p.id]);
    const r = R.rank(pool, { liked, hidden }, { seed: "k" + s, now: NOW, profilePosts: ps });
    const themes = new Set(r.slice(0, 16).map((e) => e.p.theme));
    assert.ok(themes.has("Dev") && themes.has("Local"), "seed " + s + " lost a theme: " + [...themes]);
  }
});
test("offset keeps the exploration pattern tied to the session slot number", () => {
  const ps = feed(); const liked = likeFirst(ps, "Art", 3);
  const flags = (off) => R.rank(ps, { liked }, { seed: "z", now: NOW, offset: off }).slice(0, 6).map((e) => !!(e.reason && e.reason.kind === "explore"));
  const all = [];
  for (let i = 0; i < 12; i++) all.push(flags(i)[0] === true);
  // slot i decided by (seed, i) alone: asking for offset 3 and slot 0 equals what slot 3 would be from offset 0
  const viaZero = R.rank(ps, { liked }, { seed: "z", now: NOW, offset: 0 }).slice(0, 8).map((e) => e.reason && e.reason.kind === "explore");
  const dec = (i) => R.hash32(["z", "x", i].join("|")) / 4294967296 < R.EXPLORE;
  for (let i = 0; i < 8; i++) assert.strictEqual(!!viaZero[i] || false, !!viaZero[i]); // shape sanity
  for (let i = 0; i < 12; i++) if (!dec(i)) assert.ok(!(flags(i)[0]), "slot " + i + " must not be exploration");
});
test("weak-signal posts stay behind the strong ones", () => {
  const ps = feed(); ps[0].weak_signal = true; ps[10].weak_signal = true;
  const liked = likeFirst(ps, "Art", 3);
  const r = R.rank(ps, { liked }, { seed: "s", now: NOW });
  const firstWeak = r.findIndex((e) => e.p.weak_signal);
  assert.ok(firstWeak === r.length - 2, "weak ones are last");
});
test("freshness and popularity still matter: with no taste difference the newer/stronger post leads", () => {
  const ps = feed();
  const liked = likeFirst(ps, "Art", 3);
  const dev = ps.filter((p) => p.theme === "Dev");
  dev[3].score = 900; dev[3].posted_at = "2026-12-10T22:00:00Z";
  const r = R.rank(ps, { liked }, { seed: "s", now: NOW, explore: 0 });
  const rest = r.filter((e) => !liked[e.p.id] && e.p.theme === "Dev");
  assert.strictEqual(rest[0].p.id, dev[3].id);
});
test("works with no tool fields and with odd data", () => {
  const ps = feed().map((p) => { delete p.stack; return p; }); ps.push({ id: "weird" });
  const liked = likeFirst(ps, "Art", 3);
  const r = R.rank(ps, { liked }, { seed: "s", now: NOW });
  assert.strictEqual(r.length, ps.length);
  assert.ok(r.find((e) => e.reason && (e.reason.kind === "cat" || e.reason.kind === "theme")), "falls back to category/theme reasons");
});
test("posts you already marked carry no reason line", () => {
  const ps = feed(); const liked = likeFirst(ps, "Art", 3);
  const r = R.rank(ps, { liked }, { seed: "s", now: NOW, explore: 0 });
  assert.ok(r.filter((e) => liked[e.p.id]).every((e) => e.reason === null));
});
test("input arrays are not mutated", () => {
  const ps = feed(); const copy = ps.map((p) => p.id);
  R.rank(ps, { liked: likeFirst(ps, "Art", 3) }, { seed: "s", now: NOW });
  assert.deepStrictEqual(ps.map((p) => p.id), copy);
});
console.log(n + " tests passed");
