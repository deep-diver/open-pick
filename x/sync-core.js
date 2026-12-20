/* open-pick X: pure sync logic (no DOM, no network). Works in the browser and in node.
 *
 * Document shape (versioned):
 *   { version: 1,
 *     items: { "<postId>": { interest, bookmark, hidden, seen, ts, fts: { interest, bookmark, hidden, seen } } },
 *     prefs: { speed, lang, ts, fts: { speed, lang } } }
 *
 * Every field carries its own write time (fts). The record time (ts) is the newest of them.
 * Merge is last-write-wins per field. Un-bookmark and undo-hide are real writes (false at a new time),
 * so they act as tombstones and beat an older true coming from another device.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.OpenPickSync = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const VERSION = 1;
  const ITEM_FIELDS = ["interest", "bookmark", "hidden", "seen"];
  const PREF_FIELDS = ["speed", "lang", "filter", "reco", "lastView"]; // lastView: the last view a signed-in visitor used (lastview.js writes it; kept here so merges never drop it) // filter: comma list of unseen,liked,saved,hidden ("" = default view); reco: "on" | "off" (taste-based ordering)
  const LEGACY_TS = 1; // marks that existed before sync was added lose to any real write
  const TOMBSTONE_TTL = 60 * 86400 * 1000;
  const SEEN_TTL = 180 * 86400 * 1000;

  // duplicate posts that were removed in favor of another post: the dropped id's marks fold into the kept id.
  // Add an entry per future dedup; nothing else needs to change.
  const ALIASES = { "2130906505679384953": "2130236664102502465" };
  function canonicalId(id) {
    let cur = String(id);
    for (let hops = 0; Object.prototype.hasOwnProperty.call(ALIASES, cur) && hops < 8; hops++) cur = String(ALIASES[cur]);
    return cur;
  }

  const emptyDoc = () => ({ version: VERSION, items: {}, prefs: { ts: 0, fts: {} } });
  const num = (v) => (typeof v === "number" && isFinite(v) ? v : 0);

  // coerce anything (remote json, old data) into a clean document
  function normalize(doc) {
    const out = emptyDoc();
    if (!doc || typeof doc !== "object") return out;
    const items = doc.items && typeof doc.items === "object" ? doc.items : {};
    for (const id of Object.keys(items)) {
      const r = items[id];
      if (!r || typeof r !== "object") continue;
      const rec = { ts: num(r.ts), fts: {} };
      for (const f of ITEM_FIELDS) {
        rec[f] = r[f] === true;
        const ft = r.fts && r.fts[f];
        rec.fts[f] = typeof ft === "number" ? ft : f in r ? num(r.ts) : 0;
      }
      rec.ts = Math.max(rec.ts, ...ITEM_FIELDS.map((f) => rec.fts[f]));
      // a dropped duplicate folds into the kept post with the per-field merge (newer fts wins per flag)
      const to = canonicalId(id);
      if (Object.prototype.hasOwnProperty.call(out.items, to)) out.items[to] = settleExclusive(mergeRecord(out.items[to], rec, ITEM_FIELDS));
      else if (to !== id) out.items[to] = settleExclusive(rec);
      else out.items[to] = rec;
    }
    const p = doc.prefs && typeof doc.prefs === "object" ? doc.prefs : {};
    out.prefs.ts = num(p.ts);
    for (const f of PREF_FIELDS) {
      if (typeof p[f] === "string") { out.prefs[f] = p[f]; const ft = p.fts && p.fts[f]; out.prefs.fts[f] = typeof ft === "number" ? ft : num(p.ts); }
    }
    out.prefs.ts = Math.max(out.prefs.ts, ...PREF_FIELDS.map((f) => num(out.prefs.fts[f])));
    return out;
  }

  // bookmark and hidden exclude each other: the newer write wins, the other side is cleared
  function settleExclusive(rec) {
    if (rec.bookmark && rec.hidden) {
      const keepBookmark = rec.fts.bookmark >= rec.fts.hidden;
      const loser = keepBookmark ? "hidden" : "bookmark";
      rec[loser] = false;
      rec.fts[loser] = Math.max(rec.fts.bookmark, rec.fts.hidden);
    }
    rec.ts = Math.max(rec.ts, ...ITEM_FIELDS.map((f) => rec.fts[f]));
    return rec;
  }

  function mergeRecord(a, b, fields) {
    const out = { fts: {} };
    for (const f of fields) {
      const ta = num(a && a.fts && a.fts[f]), tb = num(b && b.fts && b.fts[f]);
      const va = a ? a[f] : undefined, vb = b ? b[f] : undefined;
      let v, t;
      if (!a || va === undefined) { v = vb; t = tb; }
      else if (!b || vb === undefined) { v = va; t = ta; }
      else if (ta > tb) { v = va; t = ta; }
      else if (tb > ta) { v = vb; t = tb; }
      else { v = typeof va === "boolean" ? va || vb : String(va) >= String(vb) ? va : vb; t = ta; } // tie: keep the mark; text values pick the same side on every device
      if (v !== undefined) { out[f] = v; out.fts[f] = t; }
    }
    out.ts = Math.max(0, ...fields.map((f) => num(out.fts[f])));
    return out;
  }

  function merge(x, y) {
    const A = normalize(x), B = normalize(y);
    const out = emptyDoc();
    const ids = new Set([...Object.keys(A.items), ...Object.keys(B.items)]);
    for (const id of ids) {
      const rec = mergeRecord(A.items[id], B.items[id], ITEM_FIELDS);
      // seen can only turn on, so keep it on whenever either side has it
      if ((A.items[id] && A.items[id].seen) || (B.items[id] && B.items[id].seen)) rec.seen = true;
      out.items[id] = settleExclusive(rec);
    }
    out.prefs = mergeRecord(A.prefs, B.prefs, PREF_FIELDS);
    return out;
  }

  // the flat view the app uses: sets of ids per flag, plus prefs
  function project(doc) {
    const d = normalize(doc);
    const v = { liked: {}, saved: {}, hidden: {}, seen: {}, speed: d.prefs.speed, lang: d.prefs.lang, filter: d.prefs.filter, reco: d.prefs.reco };
    for (const id of Object.keys(d.items)) {
      const r = d.items[id];
      if (r.interest) v.liked[id] = true;
      if (r.bookmark) v.saved[id] = true;
      if (r.hidden) v.hidden[id] = true;
      if (r.seen) v.seen[id] = true;
    }
    return v;
  }

  // Record what changed locally. `view` is the app's flat state ({liked,saved,hidden,seen,speed,lang}).
  // A field that differs from the document gets a fresh write time. Returns { doc, changed }.
  // opts.legacy: first run with pre-sync data, stamp new marks with the legacy time instead of now.
  // the app's flat state ({liked, saved, hidden, seen} maps of ids): move a dropped duplicate's marks onto the kept id,
  // in place, so the device never writes the dropped id back into the document
  function foldView(view) {
    if (!view || typeof view !== "object") return view;
    for (const k of ["liked", "saved", "hidden", "seen"]) {
      const m = view[k];
      if (!m || typeof m !== "object") continue;
      for (const id of Object.keys(m)) {
        const to = canonicalId(id);
        if (to === id) continue;
        if (m[id]) m[to] = true;
        delete m[id];
      }
    }
    return view;
  }

  function applyLocal(doc, view, now, opts) {
    const d = normalize(doc);
    const stamp = opts && opts.legacy ? LEGACY_TS : now;
    let changed = false;
    foldView(view);
    const flags = { interest: view.liked || {}, bookmark: view.saved || {}, hidden: view.hidden || {}, seen: view.seen || {} };
    const ids = new Set(Object.keys(d.items));
    for (const f of ITEM_FIELDS) for (const id of Object.keys(flags[f])) if (flags[f][id]) ids.add(id);
    for (const id of ids) {
      let rec = d.items[id];
      for (const f of ITEM_FIELDS) {
        const want = !!flags[f][id];
        const have = rec ? rec[f] === true : false;
        if (want === have && rec) continue;
        if (want === have && !rec) continue;
        if (!rec) rec = d.items[id] = { interest: false, bookmark: false, hidden: false, seen: false, ts: 0, fts: { interest: 0, bookmark: 0, hidden: 0, seen: 0 } };
        rec[f] = want; rec.fts[f] = stamp; rec.ts = Math.max(rec.ts, stamp); changed = true;
      }
    }
    const prefView = { speed: view.speed, lang: view.lang, filter: view.filter, reco: view.reco };
    for (const f of PREF_FIELDS) {
      const want = typeof prefView[f] === "string" ? prefView[f] : undefined;
      if (want === undefined || d.prefs[f] === want) continue;
      d.prefs[f] = want; d.prefs.fts[f] = stamp; d.prefs.ts = Math.max(d.prefs.ts, stamp); changed = true;
    }
    return { doc: d, changed };
  }

  // drop old all-false tombstones and old seen-only records so the document stays small
  function prune(doc, now) {
    const d = normalize(doc);
    for (const id of Object.keys(d.items)) {
      const r = d.items[id];
      const marked = r.interest || r.bookmark || r.hidden;
      if (marked) continue;
      const age = now - r.ts;
      if ((!r.seen && age > TOMBSTONE_TTL) || (r.seen && age > SEEN_TTL)) delete d.items[id];
    }
    return d;
  }

  // compare by content, not by key order: the server stores state as jsonb, which reorders object keys,
  // so a plain JSON.stringify comparison called an unchanged document "different" and rewrote it on every cycle
  // (each write came back through realtime and started the next cycle: an endless "syncing / synced" loop)
  const stable = (v) => (v && typeof v === "object" && !Array.isArray(v))
    ? "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + stable(v[k])).join(",") + "}"
    : JSON.stringify(v);
  const same = (a, b) => stable(normalize(a)) === stable(normalize(b));
  // a realtime payload whose new row already equals this device's document needs no pull and no write
  const isEcho = (payload, doc) => !!(payload && payload.new && payload.new.state && doc && same(payload.new.state, doc));

  // ----- 24h auto-hide of unseen items (Built, News, Papers, All) -----
  // Age counts from when the item reached open-pick: first_seen_at for Built / News posts, collected_at for papers,
  // so a newly collected older X post or arXiv paper still stays visible for a full day.
  const AUTO_HIDE_MS = 24 * 60 * 60 * 1000;
  const PAPERS_BATCH_MS = 2 * 60 * 60 * 1000; // exempt latest daily Papers batch from 24h auto-hide
  function arrivalOf(row, src) {
    if (!row || typeof row !== "object") return 0;
    const v = src === "papers" ? row.collected_at : (row.first_seen_at || row.posted_at);
    const t = typeof v === "number" ? v : Date.parse(v || "");
    return isFinite(t) && t > 0 ? t : 0;
  }
  // A manual unhide is a real write of hidden=false, kept in the section's sync document as a tombstone with its time.
  // If that unhide happened when the item was already older than 24h, the user brought an old item back on purpose,
  // so auto-hide leaves it alone (on every device, since the sync document syncs). An unhide made while the item was
  // younger than 24h (e.g. undoing "hide all unseen") does not exempt it later.
  function keptBack(doc, id, arrived) {
    const items = doc && typeof doc === "object" && doc.items && typeof doc.items === "object" ? doc.items : null;
    if (!items || !arrived) return false;
    const r = items[canonicalId(id)] || items[String(id)];
    if (!r || typeof r !== "object" || r.hidden === true) return false;
    const ft = r.fts && typeof r.fts.hidden === "number" ? r.fts.hidden : 0;
    return ft > 0 && ft >= arrived + AUTO_HIDE_MS;
  }
  // ids to auto-hide: unseen (not liked, saved or hidden), arrived >= 24h ago, not manually brought back when old.
  // rows: dataset rows; marks: { liked, saved, hidden } maps; doc: the section's sync document ({ doc } wrapper ok).
  function autoHideIds(rows, marks, doc, now, src) {
    const m = marks || {}, out = [];
    const d = doc && doc.doc && !doc.items ? doc.doc : doc;
    let newestPaperAt = 0;
    if (src === "papers") {
      for (const row of rows || []) {
        const at = arrivalOf(row, "papers");
        if (at > newestPaperAt) newestPaperAt = at;
      }
    }
    for (const row of rows || []) {
      if (!row || row.id == null) continue;
      const id = String(row.id);
      if ((m.hidden && m.hidden[id]) || (m.liked && m.liked[id]) || (m.saved && m.saved[id])) continue;
      const at = arrivalOf(row, src);
      if (!at || now - at < AUTO_HIDE_MS) continue;
      if (src === "papers" && newestPaperAt > 0 && at >= newestPaperAt - PAPERS_BATCH_MS) continue;
      if (keptBack(d, id, at)) continue;
      out.push(id);
    }
    return out;
  }

  return { VERSION, ITEM_FIELDS, PREF_FIELDS, LEGACY_TS, ALIASES, canonicalId, foldView, emptyDoc, normalize, merge, project, applyLocal, prune, same, isEcho, AUTO_HIDE_MS, PAPERS_BATCH_MS, arrivalOf, keptBack, autoHideIds };
});
