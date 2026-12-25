// 24h auto-hide of unseen items (every view): unseen = not liked, saved or hidden; age from arrival on open-pick
// (first_seen_at for Built / News, collected_at for Papers); a manual unhide made when the item was already old sticks.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const C = require("../sync-core.js");
const rd = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };

const H = 3600 * 1000, NOW = Date.parse("2026-12-18T00:00:00Z");
const iso = (ms) => new Date(ms).toISOString();
const none = { liked: {}, saved: {}, hidden: {} };

t("cutoff is exactly 24h", () => { assert.strictEqual(C.AUTO_HIDE_MS, 24 * H); });

t("Built / News: arrival is first_seen_at (not the older X posted_at); < 24h stays, >= 24h hides", () => {
  const rows = [
    { id: "fresh", first_seen_at: iso(NOW - 23 * H), posted_at: iso(NOW - 200 * H) }, // collected recently, posted long ago: stays
    { id: "edge", first_seen_at: iso(NOW - 24 * H) },
    { id: "old", first_seen_at: iso(NOW - 30 * H), posted_at: iso(NOW - 31 * H) },
    { id: "nofirst", posted_at: iso(NOW - 40 * H) }, // fallback posted_at
    { id: "nodate" },
  ];
  assert.deepStrictEqual(C.autoHideIds(rows, none, null, NOW, "built"), ["edge", "old", "nofirst"]);
  assert.deepStrictEqual(C.autoHideIds(rows, none, null, NOW, "news"), ["edge", "old", "nofirst"]);
  assert.deepStrictEqual(C.autoHideIds(rows, none, null, NOW - 2 * H, "built"), ["old", "nofirst"]);
});

t("Papers latest-batch retention: papers within 2h of the newest collected_at stay visible even past 24h; older batches still auto-hide", () => {
  assert.strictEqual(C.PAPERS_BATCH_MS, 2 * H);
  const rows = [
    { id: "2612.30001", collected_at: iso(NOW - 30 * H) }, // newest batch (30h old, past 24h) -> kept!
    { id: "2612.30002", collected_at: iso(NOW - 31 * H) }, // same latest batch (within 2h of newest) -> kept!
    { id: "2612.20001", collected_at: iso(NOW - 33 * H) }, // older batch (>2h before newest & >24h old) -> auto-hidden
    { id: "2612.10001", collected_at: iso(NOW - 54 * H) }, // much older batch -> auto-hidden
  ];
  assert.deepStrictEqual(C.autoHideIds(rows, none, null, NOW, "papers"), ["2612.20001", "2612.10001"]);
  // Built and News do NOT exempt their newest batch past 24h
  const bRows = [
    { id: "b1", first_seen_at: iso(NOW - 30 * H) },
    { id: "b2", first_seen_at: iso(NOW - 54 * H) },
  ];
  assert.deepStrictEqual(C.autoHideIds(bRows, none, null, NOW, "built"), ["b1", "b2"]);
  assert.deepStrictEqual(C.autoHideIds(bRows, none, null, NOW, "news"), ["b1", "b2"]);
});

t("Papers: arrival is collected_at, so today's newly collected older papers stay a full 24h", () => {
  const rows = [
    { id: "2612.00001", collected_at: iso(NOW - 2 * H), published: "2026-11-18", hf_daily_date: "2026-11-30" },
    { id: "2612.00002", collected_at: iso(NOW - 25 * H), published: "2026-12-17" },
    { id: "2612.00003", published: "2026-11-01" }, // no collected_at: never hidden on a guess
  ];
  assert.deepStrictEqual(C.autoHideIds(rows, none, null, NOW, "papers"), ["2612.00002"]);
});

t("liked, saved or already hidden items are never auto-hidden", () => {
  const rows = ["a", "b", "c", "d"].map((id) => ({ id, first_seen_at: iso(NOW - 72 * H) }));
  const m = { liked: { a: true }, saved: { b: true }, hidden: { c: 123 } };
  assert.deepStrictEqual(C.autoHideIds(rows, m, null, NOW, "built"), ["d"]);
});

// simulate the sync document a section keeps: hide at t1, unhide at t2
function docAfter(id, steps) {
  let doc = C.emptyDoc();
  for (const [view, at] of steps) doc = C.applyLocal(doc, { liked: {}, saved: {}, hidden: view.hidden ? { [id]: true } : {}, seen: {} }, at).doc;
  return doc;
}

t("manual unhide of an old item sticks; an unhide made while the item was young does not exempt it later", () => {
  const arrived = NOW - 72 * H;
  const rows = [{ id: "x", first_seen_at: iso(arrived) }];
  const back = docAfter("x", [[{ hidden: true }, arrived + 48 * H], [{ hidden: false }, arrived + 50 * H]]); // auto-hidden, then brought back when old
  assert.strictEqual(back.items.x.hidden, false);
  assert.deepStrictEqual(C.autoHideIds(rows, none, back, NOW, "built"), []);
  assert.deepStrictEqual(C.autoHideIds(rows, none, { doc: back }, NOW, "built"), [], "{ doc } wrapper accepted");
  const young = docAfter("x", [[{ hidden: true }, arrived + 2 * H], [{ hidden: false }, arrived + 3 * H]]); // e.g. undo of hide-all-unseen on day 1
  assert.deepStrictEqual(C.autoHideIds(rows, none, young, NOW, "built"), ["x"]);
  const rehidden = docAfter("x", [[{ hidden: true }, arrived + 48 * H], [{ hidden: false }, arrived + 50 * H], [{ hidden: true }, arrived + 60 * H]]);
  assert.deepStrictEqual(C.autoHideIds(rows, { liked: {}, saved: {}, hidden: { x: true } }, rehidden, NOW, "built"), []);
  // merged from another device: the remote unhide tombstone wins over an older hide and is respected here
  const other = docAfter("x", [[{ hidden: true }, arrived + 48 * H]]);
  const merged = C.merge(other, back);
  assert.deepStrictEqual(C.autoHideIds(rows, none, merged, NOW, "built"), []);
});

const APP = rd("app.js"), PAP = rd("papers", "papers.js"), ALL = rd("all.js");

t("every view runs the shared rule and writes the usual hidden mark through its own store", () => {
  assert.ok(APP.includes("Core.autoHideIds(POSTS, S, sync.doc, Date.now(), FEED.id)"), "Built + News (app.js shell)");
  assert.ok(APP.includes('S.hidden[id] = FEED.id === "news" ? now : true;'));
  assert.ok(PAP.includes('SyncCore.autoHideIds(st.rows, mk, ahDoc(), Date.now(), "papers")'));
  assert.ok(PAP.includes("ids.forEach((id) => { mk.hidden[id] = true; });\n    marksStore();"));
  assert.ok(ALL.includes("Core.autoHideIds(rows, marksOf(store, src), ahDoc(src), now, src)"));
  assert.ok(ALL.includes("writeMarks(store, src, id, { liked: !!M.liked[id], saved: !!M.saved[id], hidden: true }, now, Core)"));
  for (const src of [APP, PAP, ALL]) assert.ok(src.includes("setInterval(autoHideOld, 60 * 1000)"), "periodic check while the page stays open");
});

t("runs right after data loads", () => {
  assert.ok(/ahStart\(\);\n\s+if \(WALL\) WALL\.mount/.test(APP));
  assert.ok(PAP.includes(".finally(() => { st.loading = false; render(); ahStart(); });"));
  assert.ok(ALL.includes("st.M = readAllMarks(store);\n    paintHeader(); render();\n    ahStart();"));
});

t("signed in: waits for the first sync so remote likes / saves protect items; re-checks after merges", () => {
  assert.ok(APP.includes('if (AH_SYNCED && (hasSession || q.has("code"))) ahHold = true;'));
  assert.ok(APP.includes('const AH_SYNCED = FEED.remoteSync !== false;'), "News marks never sync: no wait");
  assert.ok(APP.includes("ahRelease(); // first sync of this visit done"));
  assert.ok(APP.includes("else ahRelease(); // the stored session is gone"));
  assert.ok(PAP.includes("ahHold = true; // auto-hide waits for the session and its first sync"));
  assert.ok(PAP.includes("ahRelease(); // first sync of this visit done"));
  assert.ok(PAP.includes("else ahRelease(); // the stored session is gone"));
  assert.ok(ALL.includes("ahHold = true; // auto-hide of Built / Papers waits"));
  assert.ok(ALL.includes("if (ahHold && HOME[src].table) return;"), "All: News does not wait");
  assert.ok(ALL.includes("ahRelease(); // first sync of this visit done"));
  for (const src of [APP, PAP]) assert.ok(src.includes("if (ahHold ||"), "held while waiting");
});

t("no schema change and no new storage key", () => {
  for (const src of [APP, PAP, ALL]) assert.ok(!/openpick-[a-z-]*auto/i.test(src));
});

t("existing hide-all-unseen sweep untouched", () => {
  for (const src of [APP, PAP, ALL]) assert.ok(src.includes("function hideAllUnseen()"));
});

t("assets bumped", () => {
  for (const f of ["index.html", "built/index.html", "news/index.html"]) assert.ok(rd(f).includes("app.js?v=89") && rd(f).includes("sync-core.js?v=25"), f);
  assert.ok(rd("papers/index.html").includes("papers.js?v=59") && rd("papers/index.html").includes("sync-core.js?v=25"));
  assert.ok(rd("all/index.html").includes("/all.js?v=25") && rd("all/index.html").includes("sync-core.js?v=25"));
});

console.log("auto-hide: " + n + " tests passed");
