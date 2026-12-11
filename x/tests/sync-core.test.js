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
// duplicate post 2130906505679384953 was removed in favor of 2130236664102502465
const DROP = "2130906505679384953", KEEP = "2130236664102502465";
const rec = (o, t) => { const r = { interest: false, bookmark: false, hidden: false, seen: false, ts: t, fts: {} }; for (const f of S.ITEM_FIELDS) { if (o[f]) r[f] = true; r.fts[f] = o[f + "At"] !== undefined ? o[f + "At"] : o[f] ? t : 0; } return r; };
test("alias: the dropped post's record folds into the kept post and the dropped key goes away", () => {
  const doc = { version: 1, items: { [DROP]: rec({ interest: true }, 100), [KEEP]: rec({ bookmark: true }, 150) }, prefs: {} };
  const d = S.normalize(doc);
  assert.ok(!(DROP in d.items));
  assert.strictEqual(d.items[KEEP].interest, true);
  assert.strictEqual(d.items[KEEP].bookmark, true);
});
test("alias: newer fts wins per flag when the two records disagree", () => {
  // dropped says liked at 300, kept says not liked at 200 -> liked; dropped says saved at 100, kept says un-saved at 400 -> not saved
  const doc = { version: 1, items: {
    [DROP]: rec({ interest: true, bookmark: true, bookmarkAt: 100 }, 300),
    [KEEP]: rec({ interest: false, interestAt: 200, bookmark: false, bookmarkAt: 400 }, 400) }, prefs: {} };
  const d = S.normalize(doc);
  assert.strictEqual(d.items[KEEP].interest, true);
  assert.strictEqual(d.items[KEEP].bookmark, false);
  // the other way round: newer un-like on the dropped id beats the older like on the kept id
  const doc2 = { version: 1, items: {
    [DROP]: rec({ interest: false, interestAt: 500 }, 500),
    [KEEP]: rec({ interest: true, interestAt: 100 }, 100) }, prefs: {} };
  assert.strictEqual(S.normalize(doc2).items[KEEP].interest, false);
});
test("alias: the dropped key never comes back from a device's flat state or an old remote row", () => {
  // device still has the dropped id in its flat localStorage state
  const flat = { liked: { [DROP]: true }, saved: {}, hidden: { [DROP]: true }, seen: {} };
  S.foldView(flat);
  assert.deepStrictEqual([flat.liked, flat.hidden], [{ [KEEP]: true }, { [KEEP]: true }]);
  const r = S.applyLocal(S.emptyDoc(), { liked: { [DROP]: true }, saved: {}, hidden: {}, seen: {} }, 1000);
  assert.ok(!(DROP in r.doc.items)); assert.strictEqual(r.doc.items[KEEP].interest, true);
  // server row still carries the dropped id, local doc doesn't: merge drops it
  const remote = { version: 1, items: { [DROP]: rec({ bookmark: true }, 50) }, prefs: {} };
  const m = S.merge(S.emptyDoc(), remote);
  assert.ok(!(DROP in m.items)); assert.strictEqual(m.items[KEEP].bookmark, true);
  // and a second round trip keeps it gone
  const again = S.merge(m, { version: 1, items: { [DROP]: rec({ bookmark: true }, 50) }, prefs: {} });
  assert.ok(!(DROP in again.items));
  assert.ok(!(DROP in S.project(again).saved));
});
test("reco pref: off/on syncs last-write-wins and an untouched device never writes it", () => {
  const A = device(), B = device();
  A.mark({ reco: "off" }, 100);
  B.mark({ reco: "on" }, 200);
  assert.strictEqual(S.project(S.merge(A.doc, B.doc)).reco, "on");
  const C = S.applyLocal(A.doc, view({ reco: undefined }), 300);
  assert.strictEqual(C.changed, false);
  assert.strictEqual(S.project(C.doc).reco, "off");
  assert.strictEqual(S.project({ prefs: { reco: 1, fts: {} } }).reco, undefined);
});
test("same(): key order, missing vs false/0 fields and undefined do not make two equal documents differ", () => {
  const A = device(); A.mark({ liked: { 1: true, 22: true }, seen: { 3: true } }, 100); A.mark({ speed: "10", lang: "ko" }, 200);
  const rev = (o) => Array.isArray(o) ? o.map(rev) : (o && typeof o === "object") ? Object.fromEntries(Object.keys(o).reverse().map((k) => [k, rev(o[k])])) : o;
  assert.ok(S.same(A.doc, rev(A.doc)));
  assert.ok(S.same(A.doc, JSON.parse(JSON.stringify(rev(A.doc)))));
  // a record with explicit false flags equals one that leaves them out; undefined keys are ignored
  const x = { version: 1, items: { 5: { interest: true, ts: 9, fts: { interest: 9 } } }, prefs: {} };
  const y = { version: 1, items: { 5: { interest: true, bookmark: false, hidden: false, seen: false, ts: 9, fts: { interest: 9, bookmark: 0, hidden: 0, seen: 0 }, extra: undefined } }, prefs: { ts: 0, fts: {} } };
  assert.ok(S.same(x, y));
  // but a real difference still shows
  assert.ok(!S.same(x, { version: 1, items: { 5: { interest: false, ts: 10, fts: { interest: 10 } } }, prefs: {} }));
  assert.ok(!S.same(A.doc, S.emptyDoc()));
  assert.ok(S.same(null, S.emptyDoc()));
});
test("merge of a jsonb-reordered server row with the local doc is already equal to the row (no rewrite)", () => {
  const A = device(); A.mark({ liked: { 7: true, 1500: true, 2: true }, saved: { 9: true }, seen: { 7: true, 31: true } }, 100);
  const byLen = (o) => Array.isArray(o) ? o.map(byLen) : (o && typeof o === "object") ? Object.fromEntries(Object.keys(o).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map((k) => [k, byLen(o[k])])) : o;
  const row = byLen(A.doc);
  assert.ok(S.same(S.prune(S.merge(A.doc, row), 200), row));
});
test("isEcho(): a realtime row equal to the local doc is skipped, a different one is not", () => {
  const A = device(); A.mark({ liked: { 4: true } }, 100);
  const rev = (o) => Array.isArray(o) ? o.map(rev) : (o && typeof o === "object") ? Object.fromEntries(Object.keys(o).reverse().map((k) => [k, rev(o[k])])) : o;
  assert.strictEqual(S.isEcho({ new: { state: rev(A.doc) } }, A.doc), true);
  const B = device(); B.mark({ liked: { 4: true, 5: true } }, 300);
  assert.strictEqual(S.isEcho({ new: { state: B.doc } }, A.doc), false);
  assert.strictEqual(S.isEcho({}, A.doc), false);
  assert.strictEqual(S.isEcho({ new: {} }, A.doc), false);
  assert.strictEqual(S.isEcho(null, A.doc), false);
});
console.log(`\n${n} tests passed`);
