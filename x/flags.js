/* open-pick X: feature flags (public vs preview). Pure logic, no DOM; works in the browser and in node.
 *
 * Every feature that is not ready for everyone is registered below with stage "preview". A preview feature is on only
 * when ALL of these hold:
 *   1. the signed-in user is an admin (server says so: public.is_admin(); the app calls Flags.setAdmin(true, userId)),
 *   2. the admin's master "Preview features" switch is on (stored in this browser),
 *   3. this flag's own toggle is not switched off (all preview flags default to on).
 * "public" features are always on. Nobody else ever sees preview code paths or the preview panel.
 * ?preview=0 in the URL forces the master switch off (and keeps it off until you switch it on again in the panel).
 * ?preview=1 switches the master switch on (it still only takes effect for a signed-in admin).
 *
 * Note: this is a UI gate, not a security boundary. A preview feature that reads or writes data must also be guarded
 * on the server (e.g. a Supabase RLS policy using public.is_admin()).
 *
 * HOW TO SHIP A NEW FEATURE BEHIND A PREVIEW FLAG
 *   1. Add an entry to REGISTRY below:  "my-feature": { stage: "preview", ko: "이름", en: "Name", desc_ko: "...", desc_en: "..." }
 *   2. Gate the code:      if (Flags.on("my-feature")) { ...new behaviour... }
 *      or gate CSS:        body.flag-my-feature .thing { ... }      (the app adds body.flag-<name> while a flag is on)
 *      and react live:     Flags.subscribe(() => applyMyFeature());
 *   3. Deploy. Only admins with the master switch on see it (Sync dialog > Preview features).
 *
 * HOW TO PROMOTE IT TO EVERYONE
 *   Change  stage: "preview"  to  stage: "public"  (Flags.on() is then always true), deploy, and later delete the flag and
 *   its  if (Flags.on(...))  checks. To pull it back, set the stage to "preview" again.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Flags = factory(root);
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  var STORE_KEY = "openpick-x-preview";   // { master: bool, off: { name: true } }
  var ADMIN_KEY = "openpick-x-admin";     // user id of the last signed-in admin (first-paint cache; re-checked on every session)

  var REGISTRY = {
    // harmless sample: shows a thin "PREVIEW" tab at the top edge so you can see the switch working
    "preview-badge-demo": {
      stage: "preview",
      ko: "프리뷰 표시 데모", en: "Preview marker demo",
      desc_ko: "화면 위쪽에 작은 PREVIEW 표시를 띄워. 켜졌는지 확인용이야.",
      desc_en: "Shows a small PREVIEW tab at the top edge, to check that the switch works."
    },
    // Papers page (/papers): agentic AI research papers from Hugging Face Daily Papers, arXiv and X
    // public since 2026-12-12: always on for everyone (promoted from preview; the entry can be deleted once nothing calls Flags.on("papers"))
    "papers": {
      stage: "public",
      ko: "논문 페이지", en: "Papers page",
      desc_ko: "/papers 에서 에이전틱 AI 연구 논문을 모아 봐. 홈 위쪽에 바로가기가 있어.",
      desc_en: "Agentic AI research papers at /papers, with a shortcut at the top of the home page."
    },
    // News feed (/news): high-traction AI news, launches, research, takes and tool lists from X (dataset subset news/).
    // Preview only: the section switcher lists News and /news/ shows the feed only while this flag is on.
    "newsFeed": {
      stage: "preview",
      ko: "News 피드", en: "News feed",
      desc_ko: "/news 에서 반응 터진 AI 소식(발표·연구·의견·툴 모음)을 모아 봐. 섹션 전환 메뉴에 News가 생겨.",
      desc_en: "High-traction AI news (launches, research, takes, tool lists) at /news, listed in the section switcher."
    },
    // Unified view (/all): News + Built + Papers in one stream with the same dock, filters, search, share and marks (NB-603).
    // Preview only: the section switcher lists 통합 / All and /all/ shows the stream only while this flag is on.
    "unifiedFeed": {
      stage: "preview",
      ko: "통합", en: "All",
      desc_ko: "/all 에서 News·Built·Papers를 한 흐름으로 모아 봐. 관심·북마크·숨김 표시는 각 섹션과 그대로 이어져. 섹션 전환 메뉴에 통합이 생겨.",
      desc_en: "News, Built and Papers in one stream at /all. Likes, saves and hidden marks stay shared with each section. Listed in the section switcher."
    },
  };

  var store = (function () {
    try { var s = root && root.localStorage; if (s) { s.setItem("__t", "1"); s.removeItem("__t"); return s; } } catch (e) { /* private mode */ }
    var mem = {};
    return { getItem: function (k) { return k in mem ? mem[k] : null; }, setItem: function (k, v) { mem[k] = String(v); }, removeItem: function (k) { delete mem[k]; } };
  })();

  var state = { admin: false, uid: "", master: false, off: {} };
  var listeners = [];

  function read() {
    try {
      var s = JSON.parse(store.getItem(STORE_KEY) || "{}") || {};
      state.master = s.master === true;
      state.off = s.off && typeof s.off === "object" ? s.off : {};
    } catch (e) { state.master = false; state.off = {}; }
  }
  function write() { try { store.setItem(STORE_KEY, JSON.stringify({ master: state.master, off: state.off })); } catch (e) { /* ignore */ } }
  function emit() { listeners.slice().forEach(function (fn) { try { fn(); } catch (e) { /* a bad listener must not break the others */ } }); }

  function stageOf(name) { var f = REGISTRY[name]; return f ? f.stage : null; }

  var Flags = {
    REGISTRY: REGISTRY,
    // is this feature on right now?
    on: function (name) {
      var st = stageOf(name);
      if (st === "public") return true;
      if (st !== "preview") return false;            // unknown flags are off
      return state.admin && state.master && state.off[name] !== true;
    },
    isAdmin: function () { return state.admin; },
    master: function () { return state.master; },
    // is the flag's own toggle on (regardless of admin / master)?
    flagOn: function (name) { return state.off[name] !== true; },
    // the preview flags, for the admin panel
    list: function () {
      return Object.keys(REGISTRY).filter(function (n) { return REGISTRY[n].stage === "preview"; }).map(function (n) {
        var f = REGISTRY[n]; return { name: n, ko: f.ko, en: f.en, desc_ko: f.desc_ko, desc_en: f.desc_en, enabled: state.off[n] !== true, active: Flags.on(n) };
      });
    },
    // called by the app after the server answered public.is_admin() (or on sign-out with false)
    setAdmin: function (isAdmin, uid) {
      var a = isAdmin === true;
      if (state.admin === a && (!a || state.uid === (uid || ""))) return;
      state.admin = a; state.uid = a ? (uid || "") : "";
      try { if (a) store.setItem(ADMIN_KEY, state.uid); else store.removeItem(ADMIN_KEY); } catch (e) { /* ignore */ }
      emit();
    },
    setMaster: function (v) { state.master = v === true; write(); emit(); },
    setFlag: function (name, v) {
      if (!REGISTRY[name]) return;
      if (v === true) delete state.off[name]; else state.off[name] = true;
      write(); emit();
    },
    subscribe: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; },
    // first-paint hint from the cache of the last admin session on this browser (the app still verifies with the server)
    init: function (search, cachedAdminOk) {
      read();
      try { var uid = store.getItem(ADMIN_KEY); if (uid && cachedAdminOk !== false) { state.admin = true; state.uid = uid; } } catch (e) { /* ignore */ }
      try {
        var q = new URLSearchParams(search != null ? search : (root && root.location ? root.location.search : ""));
        if (q.get("preview") === "0") { state.master = false; write(); }
        else if (q.get("preview") === "1") { state.master = true; write(); }
      } catch (e) { /* ignore */ }
    },
    _reset: function () { try { store.removeItem(STORE_KEY); store.removeItem(ADMIN_KEY); } catch (e) { /* ignore */ } state = { admin: false, uid: "", master: false, off: {} }; listeners = []; }
  };
  return Flags;
});
