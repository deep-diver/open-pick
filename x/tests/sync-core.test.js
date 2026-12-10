// run: node x/tests/sync-core.test.js
const assert = require("assert");
const S = require("../sync-core.js");
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("ok -", name); };
const view = (o) => Object.assign({ liked: {}, saved: {}, hidden: {}, seen: {}, speed: "5" }, o);

// a "device" keeps its own document and applies its own clicks
const device = () => ({ doc: S.emptyDoc(), mark(v, t) { this.doc = S.applyLocal(this.doc, view(v), t).doc; } });

test("mark in A, unmark in B later: tombstone wins", () => {
  const A = device(), B = device();
  A.mark({ saved: { 1: true } }, 100);
  B.doc = S.merge(B.doc, A.doc);               // B pulls A
  B.mark({}, 200);                             // B un-bookmarks
  A.doc = S.merge(A.doc, B.doc);               // A pulls B
  assert.deepStrictEqual(S.project(A.doc).saved, {});
  assert.deepStrictEqual(S.project(S.merge(A.doc, B.doc)).saved, {});
  assert.strictEqual(A.doc.items[1].bookmark, false);
});
test("unmark older than the mark: mark wins", () => {
  const A = device(), B = device();
  A.mark({ saved: { 1: true } }, 300);
  B.mark({ saved: { 1: true } }, 100); B.mark({}, 200);
  const m = S.merge(A.doc, B.doc);
  assert.deepStrictEqual(S.project(m).saved, { 1: true });
});
test("different fields on the same post from two devices both survive", () => {
  const A = device(), B = device();
  A.mark({ saved: { 7: true } }, 100);
  B.mark({ liked: { 7: true } }, 150);
  const p = S.project(S.merge(A.doc, B.doc));
  assert.deepStrictEqual([p.saved[7], p.liked[7]], [true, true]);
});
test("merge is commutative, associative and idempotent", () => {
  const A = device(), B = device(), C = device();
  A.mark({ saved: { 1: true }, liked: { 2: true }, seen: { 1: true } }, 100);
  B.mark({ hidden: { 1: true }, seen: { 3: true } }, 200);
  C.mark({ liked: { 2: true } }, 150); C.mark({}, 160);
  const ab = S.merge(A.doc, B.doc), ba = S.merge(B.doc, A.doc);
  assert.ok(S.same(ab, ba));
  assert.ok(S.same(S.merge(ab, C.doc), S.merge(A.doc, S.merge(B.doc, C.doc))));
  assert.ok(S.same(S.merge(ab, ab), ab));
});
test("bookmark and hidden stay exclusive, newest wins", () => {
  const A = device(), B = device();
  A.mark({ saved: { 5: true } }, 100);
  B.mark({ hidden: { 5: true } }, 200);
  const p = S.project(S.merge(A.doc, B.doc));
  assert.deepStrictEqual([!!p.saved[5], !!p.hidden[5]], [false, true]);
});
test("first sign-in: local marks merge into remote, nothing is lost", () => {
  const remote = device(); remote.mark({ saved: { 1: true }, liked: { 9: true } }, 500);
  const local = device(); local.mark({ saved: { 2: true } }, 600);
  const p = S.project(S.merge(remote.doc, local.doc));
  assert.deepStrictEqual(p.saved, { 1: true, 2: true });
  assert.deepStrictEqual(p.liked, { 9: true });
});
test("legacy marks (pre-sync) lose to a real remote unmark but survive an empty remote", () => {
  let legacy = S.applyLocal(S.emptyDoc(), view({ saved: { 1: true } }), 9999, { legacy: true }).doc;
  assert.deepStrictEqual(S.project(S.merge(legacy, S.emptyDoc())).saved, { 1: true });
  const B = device(); B.mark({ saved: { 1: true } }, 50); B.mark({}, 60);
  assert.deepStrictEqual(S.project(S.merge(legacy, B.doc)).saved, {});
});
test("prefs: last write wins per pref", () => {
  const A = device(), B = device();
  A.mark({ speed: "3" }, 100);
  B.mark({ speed: "8" }, 200);
  assert.strictEqual(S.project(S.merge(A.doc, B.doc)).speed, "8");
  const A2 = S.applyLocal(A.doc, view({ speed: "3", lang: "en" }), 300).doc;
  const m = S.project(S.merge(A2, B.doc));
  assert.deepStrictEqual([m.speed, m.lang], ["8", "en"]);
});
test("equal-time text prefs converge to the same value on both sides", () => {
  const a = S.applyLocal(S.emptyDoc(), view({ speed: "3" }), 1, { legacy: true }).doc;
  const b = S.applyLocal(S.emptyDoc(), view({ speed: "8" }), 1, { legacy: true }).doc;
  assert.strictEqual(S.project(S.merge(a, b)).speed, S.project(S.merge(b, a)).speed);
});
test("applyLocal only stamps what changed", () => {
  const d1 = S.applyLocal(S.emptyDoc(), view({ saved: { 1: true }, seen: { 1: true } }), 100).doc;
  const r = S.applyLocal(d1, view({ saved: { 1: true }, seen: { 1: true } }), 999);
  assert.strictEqual(r.changed, false);
  const r2 = S.applyLocal(r.doc, view({ saved: { 1: true }, seen: { 1: true } }), 1500);
  assert.strictEqual(r2.changed, false);
  assert.strictEqual(r2.doc.items[1].fts.bookmark, 100);
});
test("prune drops old tombstones, keeps marks", () => {
  const A = device(); const day = 86400e3;
  A.mark({ saved: { 1: true }, liked: { 2: true } }, 1000); A.mark({ liked: { 2: true } }, 2000);
  const pruned = S.prune(A.doc, 2000 + 61 * day);
  assert.ok(!pruned.items[1]); assert.ok(pruned.items[2]);
});
test("normalize survives junk and unknown versions", () => {
  assert.deepStrictEqual(S.project(null).saved, {});
  assert.deepStrictEqual(S.project({ items: { 1: "x", 2: { bookmark: true, ts: 5 } } }).saved, { 2: true });
});
test("filter pref: last write wins, an empty string is a real value, undefined never writes", () => {
  const A = device(), B = device();
  A.mark({ filter: "liked,saved" }, 100);
  B.mark({ filter: "unseen" }, 200);
  assert.strictEqual(S.project(S.merge(A.doc, B.doc)).filter, "unseen");
  // B resets to the default view later: "" beats the older selection
  B.mark({ filter: "" }, 300);
  assert.strictEqual(S.project(S.merge(A.doc, B.doc)).filter, "");
  // a device that never touched the filter (undefined) keeps what the document has
  const C = S.applyLocal(A.doc, view({ filter: undefined }), 400);
  assert.strictEqual(C.changed, false);
  assert.strictEqual(S.project(C.doc).filter, "liked,saved");
  // normalize drops non-string junk
  assert.strictEqual(S.project({ prefs: { filter: 5, fts: {} } }).filter, undefined);
});
console.log(`\n${n} tests passed`);
