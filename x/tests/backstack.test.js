// node x/tests/backstack.test.js
// NB-609: the back-button stack (backstack.js) with a tiny fake window / history.
const assert = require("assert");
const fs = require("fs"), path = require("path");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };
const X = path.join(__dirname, ".."), rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");

function world(url, navType) {
  const listeners = [], entries = [{ url, state: null }]; let i = 0; const q = [];
  const L = { get hash() { const u = entries[i].url; return u.includes("#") ? u.slice(u.indexOf("#")) : ""; }, get pathname() { return entries[i].url.split(/[?#]/)[0]; }, get search() { const m = entries[i].url.match(/\?[^#]*/); return m ? m[0] : ""; }, get href() { return entries[i].url; } };
  const H = {
    get state() { return entries[i].state; }, get length() { return entries.length; },
    pushState(s, _t, u) { entries.splice(i + 1); entries.push({ url: u, state: s }); i++; },
    replaceState(s, _t, u) { entries[i] = { url: u, state: s }; },
    back() { if (i > 0) q.push(-1); }, forward() { if (i < entries.length - 1) q.push(1); },
  };
  const W = { location: L, history: H, performance: { getEntriesByType: () => [{ type: navType || "navigate" }] }, addEventListener(ev, f) { if (ev === "popstate") listeners.push(f); } };
  const settle = () => { while (q.length) { i += q.shift(); listeners.forEach((f) => f()); } };
  return { W, entries, idx: () => i, settle, userBack: () => { H.back(); settle(); } };
}
const load = (w) => { delete require.cache[require.resolve("../backstack.js")]; const g = global; g.window = undefined; const src = fs.readFileSync(path.join(X, "backstack.js"), "utf8"); const f = new Function("window", "module", src.replace("typeof window !== \"undefined\" ? window : null", "window")); const m = { exports: {} }; f(w.W, m); return m.exports; };

t("open pushes one same-URL entry; Back closes only that overlay", () => {
  const w = world("/built/"); const B = load(w); let closed = 0;
  assert.ok(B.open("share", () => { closed++; }));
  assert.strictEqual(w.entries.length, 2); assert.strictEqual(w.entries[1].url, "/built/");
  w.userBack(); assert.strictEqual(closed, 1); assert.strictEqual(w.idx(), 0); assert.strictEqual(B.depth(), 0);
});
t("closing with the overlay's own control pops its entry (no stray entry), and Back is not reported twice", () => {
  const w = world("/built/"); const B = load(w); let closed = 0;
  B.open("sync", () => { closed++; }); B.closed("sync"); w.settle();
  assert.strictEqual(w.idx(), 0); assert.strictEqual(closed, 0); assert.strictEqual(B.depth(), 0);
});
t("nested overlays close top first; a buried one closed early goes with the one above it", () => {
  const w = world("/x/"); const B = load(w); const log = [];
  B.open("a", () => log.push("a")); B.open("b", () => log.push("b"));
  w.userBack(); assert.deepStrictEqual(log, ["b"]); assert.strictEqual(w.idx(), 1);
  B.open("c", () => log.push("c")); B.closed("a"); // a is under c
  w.userBack(); assert.deepStrictEqual(log, ["b", "c"]); assert.strictEqual(w.idx(), 0, "a's entry was swept too");
});
t("an overlay opened right after another closed waits for the pop to settle", () => {
  const w = world("/x/"); const B = load(w);
  B.open("a", () => {}); B.closed("a"); B.open("b", () => {});
  assert.strictEqual(w.entries.length, 2, "b not pushed yet");
  w.settle(); assert.strictEqual(w.entries.length, 2); assert.strictEqual(w.idx(), 1); assert.strictEqual(B.depth(), 1);
  let ran = 0; B.closed("b"); B.after(() => ran++); assert.strictEqual(ran, 0); w.settle(); assert.strictEqual(ran, 1);
});
t("seed: a deep link gets the bare view behind it; reload / back-forward is left alone", () => {
  const w = world("/news/#n=123"); const B = load(w);
  assert.strictEqual(B.seed(/^#n=/), true);
  assert.deepStrictEqual(w.entries.map((e) => e.url), ["/news/", "/news/#n=123"]);
  const r = world("/news/#n=123", "reload"); assert.strictEqual(load(r).seed(/^#n=/), false); assert.strictEqual(r.entries.length, 1);
  const o = world("/news/"); assert.strictEqual(load(o).seed(/^#n=/), false);
});
t("adopt: the overlay that owns the seeded entry closes with Back and with its own control", () => {
  const w = world("/all/#p=built:1"); const B = load(w); B.seed(/^#p=/); let c = 0; B.adopt("detail", () => { c++; });
  w.userBack(); assert.strictEqual(c, 1); assert.strictEqual(w.entries[w.idx()].url, "/all/");
  const w2 = world("/all/#p=built:1"); const B2 = load(w2); B2.seed(/^#p=/); B2.adopt("detail", () => {}); B2.closed("detail"); w2.settle();
  assert.strictEqual(w2.entries[w2.idx()].url, "/all/");
});
t("drop forgets an overlay without touching history", () => {
  const w = world("/p/"); const B = load(w); B.open("ovl", () => {}); const len = w.entries.length; B.drop("ovl"); w.settle();
  assert.strictEqual(w.entries.length, len); assert.strictEqual(B.depth(), 0);
});
t("top() names the topmost live overlay (NB-615: the pull-down tells a detail from a sheet on it)", () => {
  const w = world("/p/"); const B = load(w); assert.strictEqual(B.top(), "");
  B.open("detail", () => {}); assert.strictEqual(B.top(), "detail"); B.open("share", () => {}); assert.strictEqual(B.top(), "share");
  B.closed("detail"); assert.strictEqual(B.top(), "share"); // the detail was closed from underneath: dead, skipped
});
t("every page loads backstack.js before advance.js and the views register their overlays", () => {
  for (const f of ["index.html", "built/index.html", "news/index.html", "papers/index.html", "all/index.html"]) {
    const h = rd(f); const a = h.search(/backstack\.js\?v=\d+/), b = h.search(/advance\.js\?v=\d+/); assert.ok(a > 0 && a < b, f);
  }
  const need = { "app.js": ['Back.open("share"', 'Back.open("sync"', 'Back.open("guide"', 'Back.open("settings"', "Back.seed(/^#p=\\d"], "news.js": ['Back.open("search"', 'Back.open("pop"', "Back.seed(/^#n=/"], "all.js": ['Back.open("find"', 'Back.open("share"', 'Back.open("sync"', 'Back.open("guide"', 'Back.open("detail"', "Back.adopt("], "papers/papers.js": ['Back.open("ovl"', 'Back.open("share"', 'Back.open("sheet"', 'Back.open("find"', 'Back.open("guide"', 'Back.open("sync"', 'Back.open("dock"', "Back.seed(/^#(car|paper|p)=/"], "advance.js": ['OpenPickBack.open("pace"'] };
  for (const f in need) for (const k of need[f]) assert.ok(rd(f).includes(k), f + ": " + k);
});
console.log("backstack: " + n + " tests passed");
