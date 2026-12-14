/* open-pick: remember the last view a signed-in visitor used, and open it first on the next visit to bare "/" (NB-610).
 *
 * Views: home (/), built (/built/), papers (/papers/), news (/news/, preview), all (/all/, preview). Picking Home counts too.
 * Stored in the account's synced settings: public.user_state.state.prefs.lastView (+ prefs.fts.lastView, last write wins), the same
 * document and table Home uses for its synced speed. sync-core.js keeps the field through merges. A local copy
 * (localStorage "openpick-last-view" = { uid, view, at }) makes the redirect on "/" instant, before anything is painted.
 * Only a bare landing on "/" (or /en/) redirects: any hash, an auth return (?code=), a link to "/" clicked inside the site,
 * and Back/Forward never redirect. Explicit view paths and deep links always win. Signed-out visitors are unchanged.
 * Runs in <head>, before first paint. Pure helpers are exported for the node tests. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(null);
  else factory(root);
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  var VIEWS = { home: "/", built: "/built/", papers: "/papers/", news: "/news/", all: "/all/" };
  var PREVIEW = { news: "newsFeed", all: "unifiedFeed" };
  var LOCAL_KEY = "openpick-last-view";
  var STAY_KEY = "openpick-last-view-stay";   // sessionStorage: an in-site link to "/" was clicked
  var SYNC_KEY = "openpick-x-sync-v1";        // Home/Built's local copy of the synced document
  var AUTH_KEY = "sb-mbubqlrthckqmqmulpfr-auth-token";
  var ADMIN_KEY = "openpick-x-admin", PREVIEW_KEY = "openpick-x-preview";
  var SB_URL = "https://mbubqlrthckqmqmulpfr.supabase.co";
  var SB_KEY = "sb_publishable_jBC_t5VhX4nm-__C1LXF_w_W9Hb2Ifv"; // public publishable key
  var PUSH_DELAY = 2500;

  function isView(v) { return typeof v === "string" && Object.prototype.hasOwnProperty.call(VIEWS, v); }
  // which view a path is; null for pages that are not a view (share pages, privacy, ...)
  function viewOf(path) {
    var p = String(path || "/").replace(/^\/open-pick\/x(?=\/|$)/, "");
    if (p === "" || p === "/" || p === "/index.html" || p === "/en" || p === "/en/" || p === "/en/index.html") return "home";
    var m = p.match(/^\/(built|papers|news|all)(?:\/(?:index\.html)?)?$/);
    return m ? m[1] : null;
  }
  function isLandingPath(path) { return viewOf(path) === "home"; }

  // should this load of "/" send the visitor to the saved view? o: { path, search, hash, signedIn, stay, navType, saved, previewOk(view) }
  function target(o) {
    if (!isLandingPath(o.path)) return null;
    if (o.hash) return null;                                   // deep link (#p=..., #liked, ...)
    var q = new URLSearchParams(o.search || "");
    if (q.has("code") || q.has("error") || q.has("error_description") || q.has("access_token")) return null; // sign-in return
    if (!o.signedIn) return null;
    if (o.stay) return null;                                   // in-site click to Home
    if (o.navType === "back_forward") return null;             // Back / Forward shows what was there
    var v = o.saved;
    if (!isView(v) || v === "home") return null;
    if (PREVIEW[v] && !(o.previewOk && o.previewOk(v))) return null; // no preview access: stay on Home
    return VIEWS[v];
  }

  // the saved view: the newer of the local copy and the account's synced value (same device: local; other device: synced)
  function pick(local, synced) {
    var l = local && isView(local.view) ? local : null, s = synced && isView(synced.view) ? synced : null;
    if (l && s) return (s.at || 0) > (l.at || 0) ? s.view : l.view;
    return l ? l.view : s ? s.view : null;
  }
  function syncedOf(doc) {
    var p = doc && doc.prefs; if (!p || !isView(p.lastView)) return null;
    return { view: p.lastView, at: (p.fts && typeof p.fts.lastView === "number" && p.fts.lastView) || 0 };
  }
  // write lastView into a synced document without touching anything else; false when the document already has a newer value
  function putDoc(doc, view, at) {
    if (!doc || typeof doc !== "object" || !isView(view)) return false;
    if (!doc.prefs || typeof doc.prefs !== "object") doc.prefs = { ts: 0, fts: {} };
    var p = doc.prefs; if (!p.fts || typeof p.fts !== "object") p.fts = {};
    var had = typeof p.fts.lastView === "number" ? p.fts.lastView : 0;
    if (p.lastView !== undefined && had >= at) return false;
    if (p.lastView === view && had >= at) return false;
    p.lastView = view; p.fts.lastView = at; p.ts = Math.max(typeof p.ts === "number" ? p.ts : 0, at);
    return true;
  }

  var api = { VIEWS: VIEWS, LOCAL_KEY: LOCAL_KEY, STAY_KEY: STAY_KEY, viewOf: viewOf, target: target, pick: pick, syncedOf: syncedOf, putDoc: putDoc, isView: isView };
  if (!root || !root.document) return api;

  var ls = function (k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { root.localStorage.setItem(k, v); } catch (e) { /* private mode */ } };
  var json = function (s) { try { return JSON.parse(s); } catch (e) { return null; } };

  function session() {
    var s = json(ls(AUTH_KEY));
    if (!s && root.localStorage) { // chunked storage (sb-...-auth-token.0, .1)
      var parts = [], i = 0, c; while ((c = ls(AUTH_KEY + "." + i)) != null) { parts.push(c); i++; }
      if (parts.length) s = json(parts.join(""));
    }
    if (s && s.currentSession) s = s.currentSession;
    return s && s.access_token && s.user && s.user.id ? s : null;
  }
  function localOf(uid) { var l = json(ls(LOCAL_KEY)); return l && l.uid === uid ? l : null; }
  function syncDoc() { var m = json(ls(SYNC_KEY)); return m && m.doc ? m : null; }
  function previewOk(uid, view) {
    if (!PREVIEW[view]) return true;
    try {
      if (ls(ADMIN_KEY) !== uid) return false;
      var s = json(ls(PREVIEW_KEY)) || {};
      return s.master === true && !(s.off && s.off[PREVIEW[view]] === true);
    } catch (e) { return false; }
  }
  function navType() { try { return (root.performance.getEntriesByType("navigation")[0] || {}).type || ""; } catch (e) { return ""; } }

  var L = root.location, view = viewOf(L.pathname);
  var stay = false;
  try { stay = root.sessionStorage.getItem(STAY_KEY) === "1"; root.sessionStorage.removeItem(STAY_KEY); } catch (e) { /* ignore */ }

  // in-site links to Home ("/", the logo, the section menu's Built entry): remember the click so "/" is shown, not redirected
  root.document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null; if (!a) return;
    if (a.target && a.target !== "_self") return;
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    try {
      var u = new URL(a.getAttribute("href"), L.href);
      if (u.origin === L.origin && isLandingPath(u.pathname)) root.sessionStorage.setItem(STAY_KEY, "1");
    } catch (x) { /* ignore */ }
  }, true);

  var sess = session();
  if (!sess) return api; // signed out: nothing changes
  var uid = sess.user.id;

  // 1) landing on bare "/": go to the saved view before the page paints
  if (view === "home") {
    var m = syncDoc();
    var saved = pick(localOf(uid), m ? syncedOf(m.doc) : null);
    var to = target({ path: L.pathname, search: L.search, hash: L.hash, signedIn: true, stay: stay, navType: navType(), saved: saved, previewOk: function (v) { return previewOk(uid, v); } });
    if (to) { try { L.replace(to + L.search); } catch (e) { /* stay */ } return api; }
  }
  if (!view) return api;

  // 2) record this view (local copy at once; the account a moment later)
  var now = Date.now();
  var cur = localOf(uid);
  if (!cur || cur.view !== view) lsSet(LOCAL_KEY, JSON.stringify({ uid: uid, view: view, at: now }));
  var m2 = syncDoc();
  if (m2) { var s0 = syncedOf(m2.doc); if (!s0 || s0.view !== view) { if (putDoc(m2.doc, view, now)) lsSet(SYNC_KEY, JSON.stringify(m2)); } }

  var pushTimer = 0, tries = 0;
  function headers(extra) {
    var h = { apikey: SB_KEY, Authorization: "Bearer " + sess.access_token, "Content-Type": "application/json" };
    for (var k in extra) h[k] = extra[k];
    return h;
  }
  function push() {
    var s = session(); if (!s || s.user.id !== uid) return; // signed out meanwhile
    sess = s;
    var base = SB_URL + "/rest/v1/user_state";
    root.fetch(base + "?select=state,updated_at&user_id=eq." + encodeURIComponent(uid), { headers: headers(), cache: "no-store" }).then(function (r) {
      if (r.status === 401 && tries++ < 1) { pushTimer = setTimeout(push, 6000); return null; } // token may be refreshing
      return r.ok ? r.json() : null;
    }).then(function (rows) {
      if (!rows) return;
      var row = rows[0], at = Date.now();
      var mine = localOf(uid); if (!mine) return;
      if (!row) {
        var doc = { version: 1, items: {}, prefs: { ts: 0, fts: {} } }; putDoc(doc, mine.view, mine.at);
        return root.fetch(base, { method: "POST", headers: headers({ Prefer: "return=minimal" }), body: JSON.stringify({ user_id: uid, state: doc }) });
      }
      var st = row.state && typeof row.state === "object" ? row.state : {};
      var have = syncedOf(st);
      if (have && have.view === mine.view) return;            // already recorded
      if (have && have.at > mine.at) {                        // another device used a view later: adopt it locally
        lsSet(LOCAL_KEY, JSON.stringify({ uid: uid, view: have.view, at: have.at })); return;
      }
      putDoc(st, mine.view, mine.at);
      return root.fetch(base + "?user_id=eq." + encodeURIComponent(uid) + "&updated_at=eq." + encodeURIComponent(row.updated_at), {
        method: "PATCH", headers: headers({ Prefer: "return=representation" }), body: JSON.stringify({ state: st })
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (out) {
        if (Array.isArray(out) && !out.length && tries++ < 3) pushTimer = setTimeout(push, 1500); // someone wrote in between: read again
      });
    }).catch(function () { /* offline: the local copy still works on this device */ });
  }
  function schedule() { clearTimeout(pushTimer); tries = 0; pushTimer = setTimeout(push, PUSH_DELAY); }
  var known = m2 ? syncedOf(m2.doc) : null;
  if (!cur || cur.view !== view || !known || known.view !== view) schedule();
  // the page's own sync may pull a newer value from another device; keep the local copy in step for the next visit
  root.addEventListener("pagehide", function () {
    var mm = syncDoc(), sv = mm ? syncedOf(mm.doc) : null, lc = localOf(uid);
    if (sv && lc && sv.at > lc.at && sv.view !== lc.view) lsSet(LOCAL_KEY, JSON.stringify({ uid: uid, view: sv.view, at: sv.at }));
  });
  return api;
});
