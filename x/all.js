/* open-pick All (/all/, NB-603): News + Built + Papers in ONE stream, public since 2026-12-14.
 *
 * - Data: the exact dataset files the three sections read (posts.jsonl, papers/papers.jsonl, news/posts.jsonl), fetched in parallel and
 *   normalized into one card model { key: "<source>:<id>", src, id, ts, eng, title, summary, why, thumb, media, tags, hay, raw }.
 * - Marks are SHARED with the home sections: this page reads and writes the very same localStorage keys (Built openpick-x-v1 +
 *   openpick-x-sync-v1, News openpick-news-v1 + openpick-news-sync-v1, Papers openpick-papers-marks-v1 + openpick-papers-sync-v1) and stamps each
 *   change into that section's sync document with sync-core.js, so a like here is a like on /, /papers/ or /news/ and the other way round.
 *   Signed in, Built marks sync through public.user_state and Papers marks through public.paper_state exactly like the home pages (News stays on
 *   this device while it is a preview).
 * - Trending blends the sources fairly: each item's engagement becomes a percentile rank INSIDE its own source (Built score, News score, Papers
 *   traction), mixed with recency, so a paper with 50 upvotes is not buried under a viral X post. Latest is pure posted time.
 * Pure helpers are exported for node tests (x/tests/all.test.js); the page itself boots on <body data-page="all"> and on the recap view
 * (<body data-page="recap"> at /recap/ and /recap/<YYYY-MM-DD>/). Recap reuses this carousel and keeps every manifest item in video order. */
(function (root, factory) {
  var core = factory(root);
  if (typeof module === "object" && module.exports) module.exports = core;
  else root.OpenPickAll = core;
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";

  // ======================================================================
  // pure helpers
  // ======================================================================
  var REPO = "https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/";
  var SOURCES = ["news", "built", "papers"];
  var FLAG = "unifiedFeed";
  var DATA = { built: REPO + "posts.jsonl", news: REPO + "news/posts.jsonl", papers: REPO + "papers/papers.jsonl" };
  // each source's home keys (the same ones app.js / papers.js use) and how it stores a mark
  var HOME = {
    built: { state: "openpick-x-v1", sync: "openpick-x-sync-v1", table: "user_state", ts: false, seen: true, path: "/" },
    news: { state: "openpick-news-v1", sync: "openpick-news-sync-v1", table: "", ts: true, seen: true, path: "/news/" },
    papers: { state: "openpick-papers-marks-v1", sync: "openpick-papers-sync-v1", table: "paper_state", ts: false, seen: false, path: "/papers/" }
  };
  var SRC_ACC = { news: "#7cc8ff", built: "#34f5c5", papers: "#c59bff" };
  var SRC_LABEL = { news: "News", built: "Built", papers: "Papers" };
  var THEME_ACC = { "모델·제품 발표": "#8f98ff", "연구·벤치마크": "#34f5c5", "연구자 의견·논쟁": "#ff5fa2", "업계 동향": "#7cc8ff", "툴·리소스 모음": "#ffbd4a",
    "로컬·오픈소스 추론": "#34f5c5", "게임·3D·영상 창작": "#ff5fa2", "개발 도구·에이전트": "#8f98ff", "생활·개인 도구": "#ffbd4a", "트레이딩/홍보성": "#a0a6ba" };
  var AXES = { "research-agent": ["리서치 에이전트", "Research agents"], "eval-methodology": ["평가·벤치마크", "Evaluation"], "rsi": ["자가개선(RSI)", "RSI"] };
  var MARK_FIELDS = { like: "liked", save: "saved", hide: "hidden" };
  var FKEYS = ["unseen", "liked", "saved", "hidden"];
  var AUTO_MS = 10000, UNDO_MS = 4000, TOAST_MS = 2400;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function exact(v) { var n = Number(v || 0); return (isFinite(n) ? n : 0).toLocaleString("en-US"); }
  // same rules as app.js / news.js (NB-595): < 1000 exact; uppercase K / M / B with one decimal, ".0" trimmed; promotes on rounding
  function fmtCompact(v) {
    var n = Number(v || 0); if (!isFinite(n)) n = 0;
    var sign = n < 0 ? "-" : "", a = Math.abs(n);
    if (Math.round(a) < 1000) return sign + String(Math.round(a));
    var one = function (x) { var r = Math.round(x * 10) / 10; return r % 1 === 0 ? String(r) : r.toFixed(1); };
    var units = [[1e3, "K", 1e6], [1e6, "M", 1e9], [1e9, "B", Infinity]];
    for (var i = 0; i < units.length; i++) {
      var div = units[i][0], suf = units[i][1], next = units[i][2];
      if (a < next || next === Infinity) { var r = Math.round((a / div) * 10) / 10; if (r < 1000 || next === Infinity) return sign + one(a / div) + suf; a = r * div; }
    }
    return sign + String(a);
  }
  function agoText(ms, now, lang) {
    if (!ms) return "";
    var h = Math.max(0, Math.round((now - ms) / 3600e3)), d = Math.round(h / 24);
    if (lang === "en") return h < 1 ? "just now" : h < 24 ? h + "h ago" : d + "d ago";
    return h < 1 ? "방금" : h < 24 ? h + "시간 전" : d + "일 전";
  }
  function hf(p) { return p ? REPO + String(p).split("/").map(encodeURIComponent).join("/") : ""; }
  function str(v) { return typeof v === "string" ? v.trim() : ""; }
  function L2(ko, en) { ko = str(ko); en = str(en); return { ko: ko || en, en: en || ko }; }
  function pick(o, lang) { return o ? (lang === "en" ? o.en || o.ko : o.ko || o.en) || "" : ""; }
  function parseJSONL(text) {
    var out = [], seen = {};
    String(text || "").split("\n").forEach(function (line) {
      var s = line.trim(); if (!s) return;
      var r; try { r = JSON.parse(s); } catch (e) { return; }
      if (!r || (typeof r.id !== "string" && typeof r.id !== "number")) return;
      var id = String(r.id); if (seen[id]) return; seen[id] = 1; r.id = id; out.push(r);
    });
    return out;
  }
  function tagsOf(r, max) {
    var out = [], seen = {};
    [].concat(r.stack || [], r.open_models || [], r.open_source_projects || []).forEach(function (x) {
      var v = str(String(x == null ? "" : x)), k = v.toLowerCase();
      if (v && v.length <= 26 && !seen[k]) { seen[k] = 1; out.push(v); }
    });
    return out.slice(0, max || 8);
  }
  // the picture a card shows: a still for videos / gifs, the image itself otherwise; ultra-skinny slices are skipped
  function thumbOf(media) {
    var list = Array.isArray(media) ? media : [];
    for (var i = 0; i < list.length; i++) {
      var m = list[i] || {}, w = +m.width || 0, h = +m.height || 0;
      if (w && h && (w / h < 0.34 || h / w > 3)) continue;
      if (m.type === "video" || m.type === "gif") { var pv = m.poster_hf_path ? hf(m.poster_hf_path) : m.poster_x_url || ""; if (pv) return pv; }
      else if (m.hf_path) return hf(m.hf_path);
      else if (m.x_url) return m.x_url;
    }
    return "";
  }
  function xMetrics(r) { var m = (r && r.metrics) || {}; return { likes: +m.likes || 0, bookmarks: +m.bookmarks || 0, reposts: +m.reposts || 0, replies: +m.replies || 0 }; }
  function lowerHay(parts) { return parts.filter(Boolean).join(" \n ").toLowerCase(); }
  function flatInsights(r) {
    var out = [];
    ["ko", "en"].forEach(function (l) {
      (r["facts_" + l] || []).forEach(function (f) { if (f) out.push(f.label, f.value); });
      (r["insights_" + l] || []).forEach(function (x) { if (x) out.push(x.head, x.body); });
      (r["caveats_" + l] || []).forEach(function (c) { out.push(c); });
    });
    return out.filter(function (s) { return typeof s === "string"; });
  }
  function normX(r, src) {
    var mt = xMetrics(r), tags = tagsOf(r, 8);
    var it = {
      key: src + ":" + r.id, src: src, id: r.id, ts: Date.parse(r.posted_at || "") || 0,
      eng: Number(r.score) || (mt.likes + 2 * mt.bookmarks), metrics: mt,
      title: L2(r.title_ko || r.gist_ko, r.title_en || r.gist_en), summary: L2(r.gist_ko, r.gist_en), why: L2(r.why_ko, r.why_en),
      author: str(r.author_name) || str(r.author_handle), handle: str(r.author_handle), url: str(r.url),
      thumb: thumbOf(r.media), video: (r.media || []).some(function (m) { return m && (m.type === "video" || m.type === "gif"); }),
      tags: tags, theme: str(r.theme), weak: !!r.weak_signal, raw: r
    };
    it.hay = lowerHay([it.title.ko, it.title.en, it.summary.ko, it.summary.en, it.why.ko, it.why.en, it.author, it.handle, it.theme, r.category, r.said_ko, r.said_en]
      .concat(tags, (r.tools || []).map(function (t) { return t && t.name; }), flatInsights(r), ((r.make || {}).steps_ko || []), ((r.make || {}).steps_en || [])));
    return it;
  }
  function normBuilt(r) { return normX(r, "built"); }
  function normNews(r) { return normX(r, "news"); }
  function normPaper(r) {
    var P = r.poster || {}, sm = r.summary || {}, kp = r.key_points || {}, med = r.media || {}, fig = med.fig1 || null;
    var authors = Array.isArray(r.authors) ? r.authors : [];
    var oneliner = P.oneliner ? L2(P.oneliner.ko, P.oneliner.en) : L2((kp.ko || [])[0], (kp.en || [])[0]);
    var axes = Array.isArray(r.axes) ? r.axes : [];
    var it = {
      key: "papers:" + r.id, src: "papers", id: r.id, ts: Date.parse(r.hf_daily_date || r.published || "") || 0,
      eng: Number(r.traction) || 0, metrics: { upvotes: +r.hf_upvotes || 0, likes: +r.x_likes || 0, stars: +r.github_stars || 0 },
      title: L2(r.title, r.title), summary: L2(sm.ko || r.abstract, sm.en || r.abstract), why: oneliner,
      author: authors.length ? authors[0] + (authors.length > 1 ? " +" + (authors.length - 1) : "") : "", handle: (r.affiliations || [])[0] || "",
      url: str((r.links || {}).hf) || str((r.links || {}).arxiv), thumb: (fig && fig.url) || str(r.thumbnail), video: false,
      tags: axes.map(function (a) { return a; }), axes: axes, theme: axes[0] || "", weak: false, raw: r
    };
    it.hay = lowerHay([r.title, sm.ko, sm.en, r.abstract, oneliner.ko, oneliner.en, r.id].concat(authors, r.affiliations || [], kp.ko || [], kp.en || [], r.subtags || [],
      axes.map(function (a) { return (AXES[a] || [a]).join(" "); }), (r.claims || []).map(function (c) { return (c && (c.en || "") + " " + (c.ko || "")) || ""; })));
    return it;
  }
  function normalizeAll(d) {
    d = d || {};
    return [].concat((d.news || []).map(normNews), (d.built || []).map(normBuilt), (d.papers || []).map(normPaper));
  }
  // percentile of each item's engagement inside its own source (top = 1, bottom = 0; ties share the mean rank; a lone item = 1)
  function percentiles(items) {
    var out = {}, by = {};
    items.forEach(function (it) { (by[it.src] = by[it.src] || []).push(it); });
    Object.keys(by).forEach(function (s) {
      var a = by[s].slice().sort(function (x, y) { return x.eng - y.eng; }), n = a.length, i = 0;
      while (i < n) {
        var j = i; while (j + 1 < n && a[j + 1].eng === a[i].eng) j++;
        var p = n > 1 ? ((i + j) / 2) / (n - 1) : 1;
        for (var k = i; k <= j; k++) out[a[k].key] = p;
        i = j + 1;
      }
    });
    return out;
  }
  // cross-source trending: 60% rank inside its source + 40% freshness (half weight after ~4 days); weak-signal Built posts sink a little
  function trendScore(it, pct, now) {
    var age = Math.max(0, ((now || Date.now()) - (it.ts || 0)) / 864e5), fresh = 1 / (1 + age / 4);
    return 0.6 * (pct == null ? 0 : pct) + 0.4 * fresh - (it.weak ? 0.12 : 0);
  }
  function sortItems(list, mode, now, pcts) {
    var a = list.slice();
    if (mode === "new") a.sort(function (x, y) { return (y.ts - x.ts) || (y.eng - x.eng) || (x.key < y.key ? -1 : 1); });
    else {
      var P = pcts || percentiles(list), sc = {};
      a.forEach(function (it) { sc[it.key] = trendScore(it, P[it.key], now); });
      a.sort(function (x, y) { return (sc[y.key] - sc[x.key]) || (y.ts - x.ts) || (x.key < y.key ? -1 : 1); });
    }
    return a;
  }

  // ---- marks (shared with the home sections) ----
  var emptyM = function () { return { liked: {}, saved: {}, hidden: {} }; };
  // the All carousel takes turns: Built -> Paper -> News wall -> Built ..., each source in its own order; a source that runs out drops out of the turn
  var TURN = ["built", "papers", "news"];
  function rotate(list) {
    var q = {}, out = [];
    list.forEach(function (it) { (q[it.src] = q[it.src] || []).push(it); });
    var order = TURN.filter(function (s) { return q[s]; }).concat(Object.keys(q).filter(function (s) { return TURN.indexOf(s) < 0; })), used = {};
    while (out.length < list.length) order.forEach(function (s) { var a = q[s], i = used[s] || 0; if (i < a.length) { out.push(a[i]); used[s] = i + 1; } });
    return out;
  }
  function maxRun(list) { var m = 0, r = 0; list.forEach(function (it, i) { r = i && list[i - 1].src === it.src ? r + 1 : 1; if (r > m) m = r; }); return m; }
  function readJSON(store, k) { try { var v = JSON.parse(store.getItem(k) || "null"); return v && typeof v === "object" ? v : null; } catch (e) { return null; } }
  function readState(store, src) {
    var s = readJSON(store, HOME[src].state) || {};
    ["liked", "saved", "hidden"].concat(HOME[src].seen ? ["seen"] : []).forEach(function (k) { if (!s[k] || typeof s[k] !== "object" || Array.isArray(s[k])) s[k] = {}; });
    return s;
  }
  function marksOf(store, src) {
    var s = readState(store, src), m = emptyM();
    ["liked", "saved", "hidden"].forEach(function (f) { Object.keys(s[f]).forEach(function (id) { if (s[f][id]) m[f][id] = true; }); });
    Object.keys(m.saved).forEach(function (id) { if (m.hidden[id]) delete m.saved[id]; });
    return m;
  }
  function readAllMarks(store) { var o = {}; SOURCES.forEach(function (s) { o[s] = marksOf(store, s); }); return o; }
  function markOf(M, it) { var m = (M && M[it.src]) || emptyM(); return { liked: !!m.liked[it.id], saved: !!m.saved[it.id], hidden: !!m.hidden[it.id] }; }
  function viewOf(s, src) { return { liked: s.liked, saved: s.saved, hidden: s.hidden, seen: HOME[src].seen ? s.seen || {} : {} }; }
  // set one item's three marks in its home section: the flat state that page reads, plus its sync document (so its next sync uploads it)
  function writeMarks(store, src, id, want, now, Core) {
    var H = HOME[src], s = readState(store, src), before = JSON.parse(JSON.stringify(viewOf(s, src)));
    ["liked", "saved", "hidden"].forEach(function (f) { if (want[f]) { if (!s[f][id]) s[f][id] = H.ts ? now : true; } else delete s[f][id]; });
    store.setItem(H.state, JSON.stringify(s));
    if (Core) {
      var meta = readJSON(store, H.sync), doc = meta && meta.doc ? Core.normalize(meta.doc) : Core.applyLocal(Core.emptyDoc(), before, now, { legacy: true }).doc;
      doc = Core.applyLocal(doc, viewOf(s, src), now).doc;
      store.setItem(H.sync, JSON.stringify({ doc: doc, lastSync: (meta && meta.lastSync) || 0 }));
    }
    return { liked: !!s.liked[id], saved: !!s.saved[id], hidden: !!s.hidden[id] };
  }
  // toggle like / save / hide (save and hide exclude each other, like every section); returns { on, prev, now: marks }
  function applyMark(store, src, id, kind, now, Core) {
    var f = MARK_FIELDS[kind]; if (!f || !HOME[src]) return null;
    var M = marksOf(store, src), prev = { liked: !!M.liked[id], saved: !!M.saved[id], hidden: !!M.hidden[id] }, want = { liked: prev.liked, saved: prev.saved, hidden: prev.hidden };
    var on = !prev[f]; want[f] = on;
    if (on && kind === "save") want.hidden = false;
    if (on && kind === "hide") want.saved = false;
    return { on: on, prev: prev, marks: writeMarks(store, src, id, want, now || Date.now(), Core) };
  }
  // ---- status filter (same model as Built / Papers / News): any of unseen / liked / saved / hidden, OR-ed; [] = default view (hidden left out) ----
  function parseFlt(v) { var a = Array.isArray(v) ? v : typeof v === "string" && v ? v.split(",") : []; return FKEYS.filter(function (k) { return a.indexOf(k) >= 0; }); }
  function toggleFlt(sel, k) { var a = parseFlt(sel); return parseFlt(a.indexOf(k) >= 0 ? a.filter(function (x) { return x !== k; }) : a.concat([k])); }
  function fMatch(m, sel) {
    if (m.hidden) return sel.indexOf("hidden") >= 0;
    if (!sel.length) return true;
    return (sel.indexOf("unseen") >= 0 && !m.liked && !m.saved) || (sel.indexOf("liked") >= 0 && m.liked) || (sel.indexOf("saved") >= 0 && m.saved);
  }
  function markCounts(items, M) {
    var c = { unseen: 0, liked: 0, saved: 0, hidden: 0 };
    items.forEach(function (it) { var m = markOf(M, it); if (m.hidden) { c.hidden++; return; } if (!m.liked && !m.saved) c.unseen++; if (m.liked) c.liked++; if (m.saved) c.saved++; });
    return c;
  }
  function tokens(q) { return String(q || "").toLowerCase().split(/\s+/).filter(Boolean); }
  function matchQuery(it, q) { var t = tokens(q); return t.every(function (w) { return it.hay.indexOf(w) >= 0; }); }
  // items that pass everything but the source pill (for the pill counts), then the source pill
  function baseFilter(items, f, M, keep) {
    f = f || {}; var sel = parseFlt(f.marks);
    return items.filter(function (it) { return (fMatch(markOf(M, it), sel) || (keep && keep[it.key])) && (!f.q || matchQuery(it, f.q)); });
  }
  function srcCounts(list) { var c = { all: list.length, news: 0, built: 0, papers: 0 }; list.forEach(function (it) { c[it.src]++; }); return c; }
  function filterItems(items, f, M, keep) { f = f || {}; return baseFilter(items, f, M, keep).filter(function (it) { return !f.src || f.src === "all" || it.src === f.src; }); }
  // ---- permalinks: /all/[?lang=en]#p=<source>:<id> ----
  function parseHash(h) { var m = String(h || "").match(/^#p=(news|built|papers):([\w.\-]+)$/); return m ? { src: m[1], id: decodeURIComponent(m[2]), key: m[1] + ":" + decodeURIComponent(m[2]) } : null; }
  function shareUrl(it, lang, origin) { return (origin || "") + "/all/" + (lang === "en" ? "?lang=en" : "") + "#p=" + it.src + ":" + encodeURIComponent(it.id); }
  function allowed(Flags) { try { return !!(Flags && Flags.on(FLAG)); } catch (e) { return false; } }

  // ---- daily 1-minute recap: /recap/<YYYY-MM-DD>/ reads recaps/<date>.json from the same public dataset ----
  var RECAP_DIR = REPO + "recaps/";
  var RECAP_TREE = "https://huggingface.co/api/datasets/chansung/open-pick-media/tree/main/recaps";
  var RECAP_KINDS = { built: 1, news: 1, papers: 1 };
  function recapDateOk(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return false;
    var d = new Date(s + "T00:00:00Z");
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }
  // path /recap/YYYY-MM-DD/ wins; ?date= is the fallback when a host cannot rewrite the dated path
  function parseRecapDate(path, search) {
    var p = String(path || "").replace(/^\/open-pick\/x(?=\/|$)/, "");
    var m = p.match(/^\/recap\/(\d{4}-\d{2}-\d{2})(?:\/index\.html)?\/?$/);
    if (m && recapDateOk(m[1])) return m[1];
    try {
      var q = new URLSearchParams(search || "").get("date");
      if (q && recapDateOk(q)) return q;
    } catch (e) { /* ignore */ }
    return null;
  }
  function recapManifestUrl(date) { return recapDateOk(date) ? RECAP_DIR + date + ".json" : ""; }
  function parseRecapManifest(raw) {
    var o = raw;
    if (typeof raw === "string") { try { o = JSON.parse(raw); } catch (e) { return null; } }
    if (!o || typeof o !== "object" || !Array.isArray(o.items)) return null;
    var items = [];
    o.items.forEach(function (it) {
      if (!it || typeof it !== "object") return;
      var kind = it.kind, id = it.id == null ? "" : String(it.id).trim();
      if (RECAP_KINDS[kind] && id) items.push({ kind: kind, id: id });
    });
    return { date: typeof o.date === "string" ? o.date : "", format: typeof o.format === "string" ? o.format : "", items: items };
  }
  // manifest order, missing ids skipped; hide / unseen / sort never drop or reorder a found item
  function recapPick(allItems, manifest) {
    var by = {}, out = [];
    (allItems || []).forEach(function (it) { if (it && it.key) by[it.key] = it; });
    ((manifest && manifest.items) || []).forEach(function (row) {
      var it = by[row.kind + ":" + row.id];
      if (it) out.push(it);
    });
    return out;
  }
  function newestRecapDate(tree) {
    var dates = [];
    (Array.isArray(tree) ? tree : []).forEach(function (f) {
      var p = f && (f.path || f.rfilename || "");
      var m = String(p).match(/(?:^|\/)(\d{4}-\d{2}-\d{2})\.json$/);
      if (m && recapDateOk(m[1])) dates.push(m[1]);
    });
    dates.sort();
    return dates.length ? dates[dates.length - 1] : null;
  }
  var RECAP_I18N = {
    ko: {
      docTitle: "open-pick 리캡", h1: function (date, n) { return (date ? date + " · " : "") + "1분 리캡에 나온 " + n + "개"; },
      loading: "리캡을 불러오는 중…", missing: "이 날짜의 리캡을 찾지 못했어.", none: "아직 올라온 리캡이 없어.",
      empty: "이 리캡에 보여 줄 항목이 없어.", all: "All로 가기", carL: "1분 리캡에 나온 항목"
    },
    en: {
      docTitle: "open-pick recap", h1: function (date, n) { return (date ? date + " · " : "") + n + (n === 1 ? " pick" : " picks") + " from the 1-minute recap"; },
      loading: "Loading the recap…", missing: "No recap was found for this date.", none: "No recap is available yet.",
      empty: "This recap has no items to show.", all: "Open All", carL: "Items from the 1-minute recap"
    }
  };

  // ---- "?" doodle guide geometry (the same engine as /papers/: rough boxes, arrows, and a no-overlap note placement search) ----
  var GD_COL = { y: "#ffe14d", p: "#ff7ab8", m: "#5ff5cc" };
  function gdSeeded(seed) { var a = seed >>> 0; return function () { a = (a + 0x6d2b79f5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  var gdF1 = function (n) { return Math.round(n * 10) / 10; };
  function gdRoughBox(r, seed) {
    var R = gdSeeded(seed), j = function (m) { return (R() * 2 - 1) * m; }, out = [];
    for (var pass = 0; pass < 2; pass++) {
      var k = pass ? 2.6 : 1.6;
      var P = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]].map(function (q) { return [q[0] + j(3 * k), q[1] + j(3 * k)]; });
      var s = pass ? 2 : 0, d = "M" + gdF1(P[s][0] - 5) + " " + gdF1(P[s][1] + j(2));
      for (var i = 0; i < 4; i++) {
        var a = P[(s + i) % 4], b = P[(s + i + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
        var b1 = j(Math.min(5, 1.5 + len * 0.02) * k), b2 = j(Math.min(5, 1.5 + len * 0.02) * k);
        var end = i === 3 ? [b[0] + dx / len * 9, b[1] + dy / len * 9] : b;
        d += " C" + gdF1(a[0] + dx / 3 + nx * b1) + " " + gdF1(a[1] + dy / 3 + ny * b1) + " " + gdF1(a[0] + dx * 2 / 3 + nx * b2) + " " + gdF1(a[1] + dy * 2 / 3 + ny * b2) + " " + gdF1(end[0]) + " " + gdF1(end[1]);
      }
      out.push(d);
    }
    return out;
  }
  function gdRoughArrow(a, b, seed) {
    var R = gdSeeded(seed), dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    var bend = (R() < .5 ? -1 : 1) * Math.min(46, len * .25);
    var c1 = [a.x + dx * .3 + nx * bend, a.y + dy * .3 + ny * bend], c2 = [a.x + dx * .72 + nx * bend * .7, a.y + dy * .72 + ny * bend * .7];
    var tx = b.x - c2[0], ty = b.y - c2[1], tl = Math.hypot(tx, ty) || 1, ux = tx / tl, uy = ty / tl;
    var head = function (ang, hl) { var c = Math.cos(ang), s = Math.sin(ang); return [b.x - (ux * c - uy * s) * hl, b.y - (ux * s + uy * c) * hl]; };
    var h1 = head(.5 + (R() - .5) * .2, 17), h2 = head(-.5 + (R() - .5) * .2, 15);
    return "M" + gdF1(a.x) + " " + gdF1(a.y) + " C" + gdF1(c1[0]) + " " + gdF1(c1[1]) + " " + gdF1(c2[0]) + " " + gdF1(c2[1]) + " " + gdF1(b.x) + " " + gdF1(b.y) + " M" + gdF1(h1[0]) + " " + gdF1(h1[1]) + " L" + gdF1(b.x) + " " + gdF1(b.y) + " L" + gdF1(h2[0]) + " " + gdF1(h2[1]);
  }
  function gdUnion(rs) { var l = Math.min.apply(null, rs.map(function (r) { return r.x; })), t = Math.min.apply(null, rs.map(function (r) { return r.y; })), rt = Math.max.apply(null, rs.map(function (r) { return r.x + r.w; })), b = Math.max.apply(null, rs.map(function (r) { return r.y + r.h; })); return { x: l, y: t, w: rt - l, h: b - t }; }
  function gdPad(r, p) { return { x: r.x - p, y: r.y - p, w: r.w + p * 2, h: r.h + p * 2 }; }
  function gdOverlap(a, b, m) { m = m || 0; return Math.max(0, Math.min(a.x + a.w + m, b.x + b.w) - Math.max(a.x - m, b.x)) * Math.max(0, Math.min(a.y + a.h + m, b.y + b.h) - Math.max(a.y - m, b.y)); }
  function gdPlace(specs, o) {
    var W = o.W, H = o.H, M = o.M || 10, base = (o.placed || []).slice(), memo = {};
    var measure = function (text, maxW) { var k = maxW + "|" + text; return memo[k] || (memo[k] = o.measure(text, maxW)); };
    var clampv = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
    var holes = []; specs.forEach(function (sp) { sp.boxes.forEach(function (b) { holes.push(gdPad(b.rect, b.pad)); }); });
    var info = specs.map(function (sp) {
      var u = gdUnion(sp.boxes.map(function (b) { return b.rect; })), own = sp.boxes.map(function (b) { return gdPad(b.rect, b.pad); });
      var up = gdPad(u, Math.max.apply(null, sp.boxes.map(function (b) { return b.pad; }))), mw = Math.min(sp.mw || 320, W - 2 * M - 18);
      var otherHoles = holes.filter(function (h) { return !own.some(function (q) { return q.x === h.x && q.y === h.y && q.w === h.w && q.h === h.h; }); }), cands = [];
      [1, .86, .72, .58, .46, .36].forEach(function (wf, wi) {
        var m = measure(sp.note, Math.round(mw * wf)), w = m.w, h = m.h;
        sp.sides.concat(["below", "above", "right", "left"].filter(function (q) { return sp.sides.indexOf(q) < 0; })).forEach(function (side, sdi) {
          [24, 34, 52, 78, 110, 150, 200].forEach(function (gap) { ["c", "s", "e"].forEach(function (al) {
            var x, y;
            if (side === "below" || side === "above") { x = al === "c" ? up.x + up.w / 2 - w / 2 : al === "s" ? up.x : up.x + up.w - w; y = side === "below" ? up.y + up.h + gap : up.y - gap - h; }
            else { y = al === "c" ? up.y + up.h / 2 - h / 2 : al === "s" ? up.y : up.y + up.h - h; x = side === "right" ? up.x + up.w + gap : up.x - gap - w; }
            var e = Math.ceil(w * .032) + 1;
            x = clampv(x, M, W - M - w); y = clampv(y, M + e, H - M - h - e);
            var nr = { x: x, y: y, w: w, h: h }, ir = { x: x, y: y - e, w: w, h: h + 2 * e };
            if (own.some(function (q) { return gdOverlap(ir, q, 8) > 0; }) || base.some(function (q) { return gdOverlap(ir, q, 16) > 0; })) return;
            var hit = otherHoles.reduce(function (acc, q) { return acc + gdOverlap(ir, q); }, 0);
            cands.push({ nr: nr, ir: ir, side: side, hit: hit, cost: sdi * 70 + wi * 18 + gap * .15 + (al === "c" ? 0 : 6) + (hit ? 2000 + hit / 12 : 0) });
          }); });
        });
      });
      cands.sort(function (a, b) { return a.cost - b.cost; });
      var keep = [], seen = {};
      cands.forEach(function (c) { var k = Math.round(c.nr.x / 40) + "," + Math.round(c.nr.y / 40) + "," + Math.round(c.nr.w / 40); if (seen[k]) return; seen[k] = 1; if (c.hit ? keep.filter(function (q) { return q.hit; }).length < 3 : keep.filter(function (q) { return !q.hit && q.side === c.side; }).length < 8) keep.push(c); });
      return { sp: sp, u: u, own: own, mw: mw, cands: keep };
    });
    var best = null, nodes = 0, allowFar = false, pk = new Array(info.length);
    var far = function (it, placed) {
      var m = measure(it.sp.note, Math.round(it.mw * .7)), w = m.w, h = m.h, x = clampv(it.u.x, M, W - M - w), y = H - M - h - (o.barH ? o.barH + 14 : 0);
      while (y - 12 >= M && placed.some(function (q) { return gdOverlap({ x: x, y: y, w: w, h: h }, q, 16) > 0; })) y -= 12;
      var e = Math.ceil(w * .032) + 1; return { nr: { x: x, y: y, w: w, h: h }, ir: { x: x, y: y - e, w: w, h: h + 2 * e }, side: "far", cost: 100000 };
    };
    var rec = function (placed, left, cost) {
      if (best && cost >= best.cost) return;
      if (!left.length) { best = { cost: cost, pick: pk.slice() }; return; }
      var mi = -1, mf = null;
      for (var li = 0; li < left.length; li++) {
        var si = left[li], fl = info[si].cands.filter(function (c) { return !placed.some(function (q) { return gdOverlap(c.ir, q, 16) > 0; }); });
        if (!fl.length) { if (!allowFar) return; var fr = far(info[si], placed); pk[si] = fr; placed.push(fr.ir); rec(placed, left.filter(function (x) { return x !== si; }), cost + fr.cost); placed.pop(); return; }
        if (!mf || fl.length < mf.length) { mi = si; mf = fl; }
      }
      for (var ci = 0; ci < mf.length; ci++) { if (++nodes > 12000) return; pk[mi] = mf[ci]; placed.push(mf[ci].ir); rec(placed, left.filter(function (x) { return x !== mi; }), cost + mf[ci].cost); placed.pop(); }
    };
    var all = info.map(function (_, i) { return i; });
    rec(base.slice(), all, 0);
    if (!best) { allowFar = true; nodes = 0; rec(base.slice(), all, 0); }
    return { notes: info.map(function (it, si) { return { sp: it.sp, si: si, nr: best.pick[si].nr, side: best.pick[si].side, u: it.u, own: it.own }; }), holes: holes };
  }

  // ---- copy ----
  var I18N = {
    ko: {
      docTitle: "open-pick All · News·Built·Papers 한 번에", h1: "News·Built·Papers를 한 흐름으로",
      all: "전체", srcL: "소스로 골라 보기", dockL: "All 보기 도구", markDock: "상태로 골라 보기 (여러 개 가능)",
      marks: { unseen: "안 본 것", liked: "관심", saved: "북마크", hidden: "숨김" },
      markTip: { unseen: "안 본 것: 아직 표시 안 한 글만 보기", liked: "관심: 관심 표시한 글만 보기", saved: "북마크: 북마크한 글만 보기", hidden: "숨김: 숨긴 글과, 도착 후 24시간이 지나 자동으로 보관된 안 본 글" },
      hidNote: "도착 후 24시간이 지난 안 본 글은 자동으로 여기 보관돼요. 관심·북마크한 글은 그대로 유지돼요.",
      reset: "기본 보기로", sortTrend: "트렌딩", sortNew: "최신", sortTip: { trend: "트렌딩: 소스마다 반응 순위 + 최신도로 섞어서 보기 (눌러서 최신순)", "new": "최신: 올라온 시간순으로 보기 (눌러서 트렌딩)" },
      find: "검색", findPh: "제목·요약·작성자·태그·모델·인사이트 검색", findN: function (n) { return n + "개 찾음"; }, findClear: "검색 지우기", close: "닫기",
      like: "관심", save: "북마크", saveOn: "북마크됨", hide: "숨김", hideOn: "숨김 해제", share: "공유", actsL: "표시",
      why: "왜 중요해", take: "한 줄 요약", undo: "되돌리기", huBtn: "안 본 것 모두 숨김", huNone: "숨길 안 본 글이 없어", huDone: function (n) { return "안 본 글 " + n + "개를 숨겼어"; }, toastLiked: "관심 표시했어", toastUnliked: "관심을 풀었어", toastSaved: "북마크했어", toastUnsaved: "북마크를 풀었어", toastHidden: "숨겼어", toastRestored: "숨김을 풀었어",
      huEmptyH: "지금은 볼 게 없어", huEmptyP: "새 글이 오면 여기 뜰 거야. 숨긴 글은 숨김 필터에서 다시 볼 수 있어.", viewHidden: function (n) { return "숨긴 글 보기 (" + n + ")"; }, fltEmptyH: "고른 조건에 맞는 글이 없어", fltEmptyP: "아래 필터에서 다른 상태를 켜거나 꺼 봐. 아니면 기본 보기로 돌아갈 수도 있어.", fltEmptyPRail: "왼쪽 필터에서 다른 상태를 켜거나 꺼 봐. 아니면 기본 보기로 돌아갈 수도 있어.",
      loading: "세 섹션을 불러오는 중…", loadFail: "불러오지 못한 소스가 있어: ", dataNote: function (n) { return n + "개 모음"; },
      openX: "X에서 원문 보기", orig: "원문 각색", srcLinks: "출처 링크", made: "어떻게 만들었나", stack: "쓴 도구·모델", eng: "반응",
      likes: "좋아요", bookmarks: "북마크", reposts: "리포스트", repliesN: "댓글", upvotes: "HF 추천", xlikes: "X 좋아요", stars: "GitHub 스타",
      takeaways: "핵심 주장", evidence: "원문 근거", evalChk: "평가 현실 체크", limits: "한계", authors: "저자", links: "링크", kp: "핵심 포인트", page: function (p) { return "p." + p; },
      prev: "이전", next: "다음", pos: function (i, n) { return i + " / " + n; },
      more: "자세히", secL: "포스터 섹션", carL: "News·Built·Papers 섞어 보기", autoOn: "자동 넘김 멈추기 (스페이스)", autoOff: "자동 넘김 다시 켜기 (스페이스)", secs: function (n) { return n + "초"; }, paused: "멈춤", goSrc: function (s) { return s + " 전용 보기로 가기"; }, claimsN: "핵심 주장", upv: "HF 추천", starsS: "GitHub 별",
      shTitle: "이 글 공유하기", shMaking: "카드 만드는 중…", shNative: "공유하기", shCopy: "링크 복사", shCopied: "복사했어", shX: "X에 공유", shSave: "카드 이미지 저장", shSaved: "이미지를 저장했어.",
      shFail: "카드를 만들지 못했어. 잠시 뒤 다시 해봐.", shCopyFail: "복사가 안 됐어. 주소창의 링크를 직접 복사해줘.",
      bmc: "커피 한 잔 사주기", bmcShort: "커피 한 잔", bmcLead: "open-pick이 유용했다면", helpBtn: "사용법 보기", privacy: "개인정보처리방침", terms: "이용약관", footNav: "사이트 정보",
      gate: { eyebrow: "PREVIEW", title: "All 보기는 아직 프리뷰야", body: "News·Built·Papers를 한 흐름으로 모아 보는 새 보기야. 지금은 프리뷰를 켠 관리자 계정에서만 보여.",
        how: "동기화 창에서 관리자 계정으로 로그인하고 '프리뷰 기능'과 All을 켜면 바로 열려.", enable: "프리뷰 켜기", openSync: "동기화 창 열기", back: "Built로 돌아가기" },
      gd: { title: "All 보기 사용법", next: "다음", done: "알겠어", sw: "섹션 전환: Built·Papers·News로 바로 가", src: "소스 고르기: 전체 또는 News·Built·Papers만", car: "가만히 두면 10초마다 넘어가. 멈춤·◀ ▶·스와이프로 직접 넘겨도 돼", carD: "10초마다 자동 넘김. 멈춤·◀ ▶는 물론 키보드 j/k(←/→) 이동 · o 열기 · l/s/x 분류 · z 되돌리기", acts: "관심·북마크·숨김은 각 섹션과 그대로 이어져",
        marks: "상태 필터: 여러 개 같이 켜져", tools: "트렌딩/최신 정렬과 검색 (/)", dock: "아래 독: 상태 필터, 정렬, 검색", sync: "로그인하면 기기끼리 이어져" }
    },
    en: {
      docTitle: "open-pick All · News, Built & Papers together", h1: "News, Built and Papers in one stream",
      all: "All", srcL: "Filter by source", dockL: "Unified view tools", markDock: "Filter by status (pick several)",
      marks: { unseen: "Unseen", liked: "Liked", saved: "Saved", hidden: "Hidden" },
      markTip: { unseen: "Unseen: only posts you haven't marked yet", liked: "Liked: only posts you liked", saved: "Saved: only posts you saved", hidden: "Hidden: posts you hid, plus unseen posts auto-hidden after 24h" },
      hidNote: "Unseen items older than 24h move here automatically. Liked and saved items stay.",
      reset: "Back to default", sortTrend: "Trending", sortNew: "Latest", sortTip: { trend: "Trending: rank within each source + freshness (tap for Latest)", "new": "Latest: newest first (tap for Trending)" },
      find: "Search", findPh: "Search titles, summaries, authors, tags, models, insights", findN: function (n) { return n + (n === 1 ? " match" : " matches"); }, findClear: "Clear search", close: "Close",
      like: "Like", save: "Save", saveOn: "Saved", hide: "Hide", hideOn: "Unhide", share: "Share", actsL: "Marks",
      why: "Why it matters", take: "In one line", undo: "Undo", huBtn: "Hide all unseen", huNone: "Nothing unseen to hide", huDone: function (n) { return "Hid " + n + " unseen " + (n === 1 ? "item" : "items"); }, toastLiked: "Liked", toastUnliked: "Like removed", toastSaved: "Saved", toastUnsaved: "Removed from Saved", toastHidden: "Hidden", toastRestored: "Back in view",
      huEmptyH: "Nothing to see right now", huEmptyP: "New posts will show up here. Hidden ones stay under the Hidden filter.", viewHidden: function (n) { return "View hidden (" + n + ")"; }, fltEmptyH: "No posts match this filter", fltEmptyP: "Turn other statuses on or off in the filter below, or go back to the default view.", fltEmptyPRail: "Toggle another status in the left filter, or jump back to the default view.",
      loading: "Loading all three sections…", loadFail: "Couldn't load: ", dataNote: function (n) { return n + " items"; },
      openX: "Open on X", orig: "Adapted from the original post", srcLinks: "Sources", made: "How it was made", stack: "Tools & models", eng: "Traction",
      likes: "Likes", bookmarks: "Bookmarks", reposts: "Reposts", repliesN: "Replies", upvotes: "HF upvotes", xlikes: "X likes", stars: "GitHub stars",
      takeaways: "Key claims", evidence: "From the paper", evalChk: "Eval reality check", limits: "Limitations", authors: "Authors", links: "Links", kp: "Key points", page: function (p) { return "p." + p; },
      prev: "Previous", next: "Next", pos: function (i, n) { return i + " / " + n; },
      more: "Details", secL: "Poster sections", carL: "News, Built and Papers, mixed", autoOn: "Pause auto-advance (Space)", autoOff: "Resume auto-advance (Space)", secs: function (n) { return n + "s"; }, paused: "Paused", goSrc: function (s) { return "Open the " + s + " view"; }, claimsN: "Key claims", upv: "HF upvotes", starsS: "GitHub stars",
      shTitle: "Share this post", shMaking: "Making the card…", shNative: "Share…", shCopy: "Copy link", shCopied: "Copied", shX: "Share on X", shSave: "Save card image", shSaved: "Image saved.",
      shFail: "Couldn't make the card. Please try again in a moment.", shCopyFail: "Couldn't copy. Please copy the link from the address bar.",
      bmc: "Buy me a coffee", bmcShort: "Coffee", bmcLead: "If open-pick helps you", helpBtn: "How to use", privacy: "Privacy", terms: "Terms", footNav: "Site info",
      gate: { eyebrow: "PREVIEW", title: "The unified view is still a preview", body: "A new view with News, Built and Papers in one stream. Right now it only shows for an admin account with preview on.",
        how: "Sign in with the admin account in the Sync dialog and switch on Preview features and All.", enable: "Turn on preview", openSync: "Open Sync", back: "Back to Built" },
      gd: { title: "How the unified view works", next: "Next", done: "Got it", sw: "Switch sections: Built, Papers, News", src: "Pick a source: everything, or just News, Built or Papers", car: "Sit back: it moves on every 10 seconds. Pause, use ◀ ▶ or swipe to step", carD: "Advances every 10s. Pause, use ◀ ▶, or keys: j/k (←/→) move · o open · l/s/x triage · z undo", acts: "Like, save and hide stay in sync with each section",
        marks: "Status filters: turn on several at once", tools: "Trending / Latest and search (/)", dock: "Bottom dock: status filters, sort, search", sync: "Sign in to carry marks across devices" }
    }
  };

  // ---- screen wake lock for hands-free auto-advance (same helper as /papers/; injectable navigator / document, so it is node-tested; every failure is swallowed) ----
  // set(true) asks for the lock while the page is visible; set(false) releases it. A request the browser rejects (e.g. before any gesture) is retried by onGesture();
  // a lock the browser drops when the tab is hidden is requested again by onVisibility() once the page is visible, as long as it is still wanted.
  function createWakeLock(nav, doc) {
    const api = nav && nav.wakeLock && typeof nav.wakeLock.request === "function" ? nav.wakeLock : null;
    const s = { want: false, lock: null, busy: false, rejected: false };
    const visible = () => !doc || doc.visibilityState === "visible";
    const drop = (l) => { try { const p = l && l.release && l.release(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ } };
    function release() { const l = s.lock; s.lock = null; if (l) drop(l); }
    async function acquire() {
      if (!api || !s.want || s.lock || s.busy || !visible()) return;
      s.busy = true;
      try {
        const l = await api.request("screen");
        if (!s.want || !visible()) drop(l);
        else {
          s.lock = l; s.rejected = false;
          if (l && l.addEventListener) l.addEventListener("release", () => { if (s.lock === l) s.lock = null; });
        }
      } catch (e) { s.rejected = true; } finally { s.busy = false; }
      if (s.want && !s.lock && !s.rejected && visible()) acquire();
    }
    return {
      supported: !!api,
      set(want) { s.want = !!want; if (s.want) acquire(); else { s.rejected = false; release(); } },
      onVisibility() { if (!visible()) release(); else if (s.want) acquire(); },
      onGesture() { if (s.want && !s.lock && s.rejected) acquire(); },
      state() { return { want: s.want, held: !!s.lock, rejected: s.rejected }; },
    };
  }
  var core = { rotate: rotate, maxRun: maxRun, AUTO_MS: AUTO_MS, REPO: REPO, SOURCES: SOURCES, FLAG: FLAG, DATA: DATA, HOME: HOME, SRC_ACC: SRC_ACC, SRC_LABEL: SRC_LABEL, AXES: AXES, MARK_FIELDS: MARK_FIELDS, FKEYS: FKEYS, UNDO_MS: UNDO_MS, TOAST_MS: TOAST_MS, I18N: I18N,
    esc: esc, exact: exact, fmtCompact: fmtCompact, agoText: agoText, hf: hf, pick: pick, parseJSONL: parseJSONL, thumbOf: thumbOf, tagsOf: tagsOf,
    normBuilt: normBuilt, normNews: normNews, normPaper: normPaper, normalizeAll: normalizeAll, percentiles: percentiles, trendScore: trendScore, sortItems: sortItems,
    readState: readState, marksOf: marksOf, readAllMarks: readAllMarks, markOf: markOf, writeMarks: writeMarks, applyMark: applyMark,
    parseFlt: parseFlt, toggleFlt: toggleFlt, fMatch: fMatch, markCounts: markCounts, tokens: tokens, matchQuery: matchQuery, baseFilter: baseFilter, srcCounts: srcCounts, filterItems: filterItems,
    parseHash: parseHash, shareUrl: shareUrl, allowed: allowed, GD_COL: GD_COL, gdPlace: gdPlace, gdOverlap: gdOverlap, gdUnion: gdUnion, gdPad: gdPad, gdRoughBox: gdRoughBox, gdRoughArrow: gdRoughArrow, createWakeLock: createWakeLock,
    RECAP_DIR: RECAP_DIR, RECAP_TREE: RECAP_TREE, RECAP_I18N: RECAP_I18N, recapDateOk: recapDateOk, parseRecapDate: parseRecapDate, recapManifestUrl: recapManifestUrl, parseRecapManifest: parseRecapManifest, recapPick: recapPick, newestRecapDate: newestRecapDate };
  var PAGE = root && root.document && root.document.body ? root.document.body.getAttribute("data-page") : "";
  if (!root || !root.document || !root.document.body || (PAGE !== "all" && PAGE !== "recap")) return core;

  // ======================================================================
  // the page
  // ======================================================================
  var doc = root.document, body = doc.body;
  var Back = root.OpenPickBack || { open: function () {}, adopt: function () {}, closed: function () {}, back: function () { root.history.back(); }, after: function (f) { f(); }, seed: function () { return false; }, depth: function () { return 0; } };
  var Core = root.OpenPickSync || null, SyncUI = root.OpenPickSyncUI || null, Flags = root.Flags || null, Card = root.OpenPickCard || null;
  var NewsCore = root.OpenPickNewsWall || null;
  var LANG_KEY = "openpick-x-lang", UI_KEY = "openpick-all-ui-v1", GUIDE_KEY = "openpick-all-guide", GUIDE_SITE_KEY = "openpick-guide-seen", RET_KEY = "openpick-all-return";
  var SB_URL = "https://mbubqlrthckqmqmulpfr.supabase.co", SB_KEY = "sb_publishable_jBC_t5VhX4nm-__C1LXF_w_W9Hb2Ifv";
  var SB_LIB = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js", SB_SRI = "sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV";
  var SB_AUTH_KEY = "sb-mbubqlrthckqmqmulpfr-auth-token";
  var store = (function () { try { var s = root.localStorage; s.setItem("__t", "1"); s.removeItem("__t"); return s; } catch (e) { var m = {}; return { getItem: function (k) { return k in m ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } }; } })();
  var $ = function (s, r) { return (r || doc).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };
  var RECAP = PAGE === "recap";
  var LANG = (function () {
    try { var q = new URLSearchParams(location.search).get("lang"); if (q === "ko" || q === "en") { store.setItem(LANG_KEY, q); return q; } } catch (e) { /* ignore */ }
    var s = store.getItem(LANG_KEY); if (s === "ko" || s === "en") return s;
    return doc.documentElement.lang === "en" ? "en" : "ko";
  })();
  var T = function () { return I18N[LANG]; };
  var ui = (function () { var u = readJSON(store, UI_KEY) || {}; return { src: "all", marks: parseFlt(u.marks), sort: "new" }; })(); // NB-623: Latest is the default on every load; Trending stays as a toggle for this visit
  var st = { items: [], by: {}, pcts: {}, M: readAllMarks(store), q: "", keep: {}, list: [], slides: [], tiers: {}, maxT: 1, gate: "wait", loaded: false, fails: [], openKey: "", now: Date.now(), recapDate: "", recapErr: "" };
  function saveUi() { try { store.setItem(UI_KEY, JSON.stringify({ src: ui.src, marks: ui.marks, sort: ui.sort })); } catch (e) { /* ignore */ } }
  var reduced = function () { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
  var railQ = null;
  function railOn() { try { if (!railQ) railQ = matchMedia("(min-width: 1180px) and (not (any-pointer: coarse))"); return railQ.matches; } catch (e) { return false; } }

  // ---------- icons ----------
  var svg = function (d, x) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" ' + (x || "") + ">" + d + "</svg>"; };
  var dsvg = function (d) { return '<svg class="dk-svg" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>"; };
  var IC = {
    heart: svg('<path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.6 4.5 7.1 4.5c2 0 3.5 1.1 4.9 2.9 1.4-1.8 2.9-2.9 4.9-2.9 3.5 0 5.7 3.5 4.4 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"/>'),
    bm: svg('<path d="M6.5 3.5h11a1 1 0 0 1 1 1v16l-6.5-4.2-6.5 4.2v-16a1 1 0 0 1 1-1z"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
    eyeoff: svg('<path d="M3.5 3.5l17 17M10.4 6.1A9.6 9.6 0 0 1 12 6c5 0 8.4 4 9.5 6-.5 1-1.4 2.3-2.7 3.5M6.4 7.7C4.5 9 3.1 10.8 2.5 12c1.1 2 4.5 6 9.5 6 1.4 0 2.7-.3 3.8-.8M9.9 9.9a3 3 0 0 0 4.2 4.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'),
    share: svg('<path d="M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    link: svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    dl: svg('<path d="M12 4v11M7.5 11L12 15.5 16.5 11M5 19.5h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    xlogo: svg('<path d="M17.8 3h3.1l-6.7 7.7L22 21h-6.2l-4.8-6.3L5.4 21H2.3l7.2-8.2L2 3h6.3l4.3 5.8L17.8 3zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5z"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'),
    prev: svg('<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    next: svg('<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    ext: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    play: svg('<path d="M8 5.5v13l11-6.5z"/>'),
    up: svg('<path d="M12 19V6M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    star: svg('<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'),
    repost: svg('<path d="M7 7h10l-2.5-2.5M17 17H7l2.5 2.5M4 12V9.5A2.5 2.5 0 0 1 6.5 7M20 12v2.5A2.5 2.5 0 0 1 17.5 17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>')
  };
  var DK_IC = {
    unseen: dsvg('<path d="M11 3.6l1.9 5.4 5.4 1.9-5.4 1.9L11 18.2l-1.9-5.4L3.7 10.9 9.1 9z"/><path d="M19 15.3l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z"/>'),
    liked: dsvg('<path d="M12 20.3s-7.3-4.5-9.1-9C1.7 8.2 3.8 4.8 7.2 4.8c1.9 0 3.4 1 4.8 2.8 1.4-1.8 2.9-2.8 4.8-2.8 3.4 0 5.5 3.4 4.3 6.5-1.8 4.5-9.1 9-9.1 9z"/>'),
    saved: dsvg('<path d="M6.8 3.8h10.4a1 1 0 0 1 1 1v15.6l-6.2-4-6.2 4V4.8a1 1 0 0 1 1-1z"/>'),
    hidden: dsvg('<path d="M3.5 3.5l17 17"/><path d="M10.4 6.1A9.6 9.6 0 0 1 12 6c5 0 8.4 4 9.5 6-.5 1-1.4 2.3-2.7 3.5M6.4 7.7C4.5 9 3.1 10.8 2.5 12c1.1 2 4.5 6 9.5 6 1.4 0 2.7-.3 3.8-.8"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
    trend: dsvg('<path d="M12 21c-3.6 0-6.5-2.6-6.5-6.2 0-3.3 2.4-5.2 3.6-7.8.4 1.8 1.4 3 2.6 3.6-.2-2.9.9-5.7 3.3-7.6-.1 3.3 4.5 5.6 4.5 11.4C19.5 18.2 16 21 12 21z"/>'),
    "new": dsvg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    find: dsvg('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/>')
  };

  // ---------- items ----------
  var curItems = function () { return st.items; };
  function recompute() {
    var W = NW();
    if (RECAP) {
      // video order, one item per slide; hide state, 24h auto-hide, Latest / Trending and the status filter never change this list
      st.base = curItems().slice();
      st.slides = st.base.map(function (it) { return { kind: it.src, src: it.src, key: it.key, items: [it], ts: it.ts }; });
    } else {
    var f = { src: ui.src, marks: ui.marks, q: st.q };
    st.base = baseFilter(curItems(), f, st.M, st.keep);
    var sorted = sortItems(st.base, ui.sort, st.now, st.pcts);
    st.slides = buildSlides(sorted);
    }
    st.list = [].concat.apply([], st.slides.map(function (sl) { return sl.items; }));
    var nraw = st.list.filter(function (it) { return it.src === "news"; }).map(function (it) { return it.raw; });
    var npool = st.items.filter(function (it) { return it.src === "news" && !((st.M.news || emptyM()).hidden[it.id]); }).map(function (it) { return it.raw; });
    st.tiers = W && W.heatTiers ? W.heatTiers(npool) : {};
    st.maxT = W && W.traction && nraw.length ? Math.max.apply(null, nraw.map(W.traction)) : 1;
    carSync();
  }
  var title = function (it) { return pick(it.title, LANG) || pick(it.summary, LANG) || it.id; };
  var accOf = function (it) { return SRC_ACC[it.src]; };
  var themeAcc = function (it) { return it.src === "papers" ? SRC_ACC.papers : THEME_ACC[it.theme] || SRC_ACC[it.src]; };
  function engHTML(it, big) {
    var m = it.metrics, t = T(), parts = [];
    var one = function (ic, v, lab) { return '<span class="al-eng-i" title="' + esc(lab + " " + exact(v)) + '">' + ic + "<b>" + esc(fmtCompact(v)) + "</b>" + (big ? "<small>" + esc(lab) + "</small>" : "") + "</span>"; };
    if (it.src === "papers") { parts.push(one(IC.up, m.upvotes, t.upvotes)); if (m.likes) parts.push(one(IC.heart, m.likes, t.xlikes)); if (big && m.stars) parts.push(one(IC.star, m.stars, t.stars)); }
    else { parts.push(one(IC.heart, m.likes, t.likes)); parts.push(one(IC.bm, m.bookmarks, t.bookmarks)); if (big) { parts.push(one(IC.repost, m.reposts, t.reposts)); } }
    return parts.join("");
  }
  function actBtn(it, k, m, cls) {
    var t = T(), on = k === "like" ? m.liked : k === "save" ? m.saved : m.hidden;
    var lab = k === "like" ? t.like : k === "save" ? (on ? t.saveOn : t.save) : (on ? t.hideOn : t.hide);
    var ic = k === "like" ? IC.heart : k === "save" ? IC.bm : IC.eyeoff;
    return '<button type="button" class="al-act a-' + k + (on ? " on" : "") + (cls ? " " + cls : "") + '" data-al="mark" data-k="' + k + '" data-key="' + esc(it.key) + '" aria-pressed="' + on + '" aria-label="' + esc(lab) + '" title="' + esc(lab) + '">' + ic + "<span>" + esc(lab) + "</span></button>";
  }
  function actsHTML(it, extra) {
    var m = markOf(st.M, it), t = T();
    return '<div class="al-acts" role="group" aria-label="' + esc(t.actsL) + '">' + actBtn(it, "like", m) + actBtn(it, "save", m) + actBtn(it, "hide", m) +
      '<button type="button" class="al-act a-share" data-al="share" data-key="' + esc(it.key) + '" aria-label="' + esc(t.share) + '" title="' + esc(t.share) + '">' + IC.share + "<span>" + esc(t.share) + "</span></button>" + (extra || "") + "</div>";
  }
  var SRC_PATH = { news: "/news/", built: "/built/", papers: "/papers/" };
  var srcHref = function (src) { return SRC_PATH[src] + (LANG === "en" ? "?lang=en" : ""); };
  function srcPill(it) { return srcLink(it); }
  function srcLink(it) { return '<a class="al-src s-' + it.src + '" href="' + esc(srcHref(it.src)) + '" title="' + esc(T().goSrc(SRC_LABEL[it.src])) + '">' + esc(SRC_LABEL[it.src]) + "</a>"; }
  function axisLabel(a) { return (AXES[a] || [a, a])[LANG === "en" ? 1 : 0]; }
  // left / top panel: the hero media for News and Built, an editorial panel for Papers (so all three share one frame)
  // ---------- native slides (NB-603): every source keeps its home view's own slide ----------
  // Built: the / carousel card · Papers: the /papers/ mini-poster with its section tabs · News: a /news/ 1-4 tile wall.
  // The renderers are verbatim copies in all-native.js; this file only feeds them data, marks and room.
  var NV = function () { return root.OpenPickAllNative || null; };
  var NW = function () { return root.OpenPickNewsWall || null; };
  var PAPER_STEP = 6000, PAPER_PHASES = 5;
  // make.js (Built's tool chips) reads the page through window.OPApp; /all/ lends it the Built posts and marks
  if (!root.OPApp) root.OPApp = {
    get lang() { return LANG; },
    get posts() { return st.items.filter(function (it) { return it.src === "built"; }).map(function (it) { return it.raw; }); },
    get S() { var m = st.M.built || emptyM(); return { liked: m.liked, saved: m.saved, hidden: m.hidden, flt: [] }; }
  };
  function nativeCtx() {
    var N = NV(); if (!N) return null;
    var bS = st.M.built || emptyM();
    N.built.set(LANG, { liked: bS.liked, saved: bS.saved, hidden: bS.hidden, seen: {}, flt: [] });
    N.news.set({ lang: function () { return LANG; }, S: st.M.news || emptyM(), visual: N.built.visual, hf: N.built.hf, kst: N.built.kst });
    return N;
  }
  function packNews(list) {
    var W = NW(), byId = {}, raws = list.map(function (it) { byId[it.id] = it; return it.raw; });
    var pool = st.items.filter(function (it) { return it.src === "news" && !((st.M.news || emptyM()).hidden[it.id]); }).map(function (it) { return it.raw; });
    var packs = W && W.packSlides ? W.packSlides(raws, { sort: ui.sort === "new" ? "new" : "heat", ref: pool }) : raws.map(function (p) { return { posts: [p] }; });
    return packs.map(function (sl) {
      var its = sl.posts.map(function (p) { return byId[p.id]; }).filter(Boolean);
      return its.length ? { kind: "news", src: "news", key: "news~" + its.map(function (x) { return x.id; }).join("."), items: its, ts: Math.max.apply(null, its.map(function (x) { return x.ts || 0; })), mega: !!sl.mega } : null;
    }).filter(Boolean);
  }
  // sorted items -> slides: one Built card / one paper per slide, News packed into its 1-4 tile walls
  function buildSlides(sorted) {
    var out = [], news = [];
    sorted.forEach(function (it) { if (it.src === "news") news.push(it); else out.push({ kind: it.src, src: it.src, key: it.key, items: [it], ts: it.ts }); });
    if (news.length) out = out.concat(packNews(news));
    if (ui.sort === "new") return out.map(function (s, i) { return [s, i]; }).sort(function (a, b) { return (b[0].ts - a[0].ts) || (a[1] - b[1]); }).map(function (x) { return x[0]; });
    return rotate(out);
  }
  function slideDur(sl) {
    if (!sl) return advMs();
    if (sl.kind === "papers") return paperStep() * PAPER_PHASES;
    if (sl.kind === "news") { var W = NW(); return W && W.slideDuration ? W.slideDuration(sl.items.length) : advMs(); }
    return advMs();
  }
  // the shared pace (advance.js): a slide lasts that long; a news wall and the paper's five-section walk scale from their 10 s defaults
  function ADV() { return typeof window !== "undefined" && window.OpenPickAdvance ? window.OpenPickAdvance : null; }
  function advMs() { var A = ADV(); return A ? A.ms() : AUTO_MS; }
  // NB-621: the paper title pops in grapheme by grapheme first; the section walk waits at the overview until the intro is over.
  // The intro is at most half the pace and the overview phase lasts 0.6 x pace, so the first section always gets its turn.
  var TP = function () { return typeof window !== "undefined" && window.OpenPickTitlePop ? window.OpenPickTitlePop : null; };
  function paperTitlePop() {
    var T_ = TP(), sl = st.slides[car.idx], art = $("#alSlot .ps-poster");
    car.tpIntro = 0;
    if (!T_ || !sl || sl.kind !== "papers" || !art) return;
    var d = reduced() ? 0 : 300; // let the slide's own entrance settle first
    var ms = T_.play(art, { pace: ADV() ? ADV().get() : 10, reduced: reduced(), delay: d });
    car.tpIntro = ms ? ms + d : 0; car.tpStart = performance.now();
  }
  function paperStep() { var A = ADV(); return Math.round(PAPER_STEP * (A ? A.scale() : 1)); }
  function paperSlideHTML(sl, N) {
    var it = sl.items[0], t = T(), steps = N.poster.steps(LANG);
    return '<div class="al-slide s-papers" data-key="' + esc(sl.key) + '" aria-roledescription="slide"><section class="ps-car al-pcar">' +
      '<div class="al-ptop"><div class="al-ptabs" role="group" aria-label="' + esc(t.secL) + '">' +
      steps.map(function (s, i) { return '<button type="button" class="al-ptab' + (i ? "" : " on") + '" data-al="psec" data-s="' + i + '" aria-pressed="' + !i + '">' + esc(s) + "</button>"; }).join("") + "</div>" +
      actsHTML(it, '<button type="button" class="al-act al-more" data-al="open" data-key="' + esc(it.key) + '"><span>' + esc(t.more) + "</span>" + IC.next + "</button>") + "</div>" +
      '<div class="ps-scroll al-pscroll">' + N.poster.render(it.raw, LANG) + "</div></section></div>";
  }
  function slideHTML(sl) {
    var N = nativeCtx();
    if (!sl || !N) return "";
    if (sl.kind === "built") return '<div class="al-slide s-built car-stage" data-key="' + esc(sl.key) + '" aria-roledescription="slide">' + N.built.cardHTML(sl.items[0].raw, "") + "</div>";
    if (sl.kind === "papers") return paperSlideHTML(sl, N);
    return '<div class="al-slide s-news" data-key="' + esc(sl.key) + '" aria-roledescription="slide"><div class="nw-stage al-nwstage"><div class="nw-slide on" data-nw-slide="0"></div></div></div>';
  }
  // the /news/ wall layout for one slide: the tiles' rectangles come from news.js, the tiles from its own markup
  function layoutNews() {
    var sl = st.slides[car.idx], host = $("#alSlot .al-nwstage"), W_ = NW(), N = nativeCtx();
    if (!sl || sl.kind !== "news" || !host || !W_ || !N) return;
    var W = Math.floor(host.clientWidth), H = Math.floor(host.clientHeight); if (!W || !H) return;
    var wide = W >= 600, G = W >= 1000 ? 12 : 10, posts = sl.items.map(function (x) { return x.raw; });
    var rects = W_.slideRects(posts.map(W_.traction), wide), html = "", acc = W_.THEME_ACC || {};
    posts.forEach(function (p, i) {
      var q = rects[i], x = Math.round(q.x * (W + G)), y = Math.round(q.y * (H + G)), w = Math.round((q.x + q.w) * (W + G)) - x - G, h = Math.round((q.y + q.h) * (H + G)) - y - G;
      var ti = st.tiers[p.id] || { rank: 0, tier: "quiet", heat: 0 }, inf = { rank: ti.rank, tier: ti.tier, heat: ti.heat, share: W_.traction(p) / (st.maxT || 1) };
      var sz = sl.mega && posts.length === 1 && w >= 600 && h >= 420 ? "hero" : W_.sizeClass(w, h), narrow = w < 300, short = !narrow && h < 300;
      html += '<div class="nw-tile t-' + inf.tier + " sz-" + sz + (narrow ? " nw-ar" : " nw-ac") + (short ? " nw-sh" : "") + (posts.length === 1 ? " nw-solo" : "") + '" style="left:' + x + "px;top:" + y + "px;width:" + w + "px;height:" + h + "px;--heat:" + (+inf.heat || 0).toFixed(3) + ";--tacc:" + (acc[p.theme] || "#8f98ff") + '">' +
        '<button type="button" class="nw-main" data-nw-id="' + esc(p.id) + '" aria-label="' + esc("@" + (p.author_handle || "") + " · " + title(sl.items[i])) + '">' + N.news.tileInner(p, inf, sz, narrow, short) + "</button>" + N.news.actsHTML(p) + "</div>";
    });
    host.firstChild.innerHTML = html;
    N.news.fitTiles(host);
  }
  // Papers: the section tabs spotlight one poster section (data-focus, as on /papers/) and glide it into view
  function psFocus(k, glide) {
    var art = $("#alSlot .ps-poster"), box = $("#alSlot .ps-scroll"); if (!art || !box) return;
    k = Math.max(0, Math.min(PAPER_PHASES - 1, k | 0)); car.ps = k; art.dataset.focus = String(k);
    $$("#alSlot .al-ptab").forEach(function (b) { var on = +b.dataset.s === k; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
    if (glide === false) return;
    var beh = reduced() ? "auto" : "smooth";
    if (!k) { box.scrollTo({ top: 0, behavior: beh }); return; }
    var el = art.querySelector('.ps-sec[data-ps-sec="' + k + '"]'); if (!el) return;
    box.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 10), behavior: beh });
  }
  // after a slide lands: let each native renderer fit itself to the stage
  function fitSlide() {
    var sl = st.slides[car.idx]; if (!sl) return;
    if (sl.kind === "built") { var N = nativeCtx(); if (N) N.built.fitText(); }
    else if (sl.kind === "news") layoutNews();
  }
  function fitStage() {
    var stage = $("#alStage"); if (!stage) return;
    var vh = root.visualViewport ? root.visualViewport.height : innerHeight, top = stage.getBoundingClientRect().top + (root.scrollY || 0), rail = railOn();
    var dockH = rail ? 0 : parseFloat(getComputedStyle(doc.documentElement).getPropertyValue("--al-dock-h")) || 76;
    var phone = innerWidth < 760, room = vh - top - (phone ? 52 : 58) - (rail ? 14 : dockH + 6);
    var h = Math.max(phone ? 470 : 460, Math.min(phone ? 780 : 740, Math.round(room)));
    if (car.h !== h) { car.h = h; stage.style.setProperty("--al-h", h + "px"); }
  }
  function refit() { fitStage(); fitSlide(); }
  function recapHeadHTML() {
    var R = RECAP_I18N[LANG], n = st.items.length;
    return '<p class="al-recap-h" id="recapHead">' + esc(R.h1(st.recapDate, n)) + "</p>";
  }
  function recapMsgHTML() {
    var R = RECAP_I18N[LANG], msg = st.recapErr === "none" ? R.none : R.missing;
    return '<div class="al-wrap"><div class="flt-empty glass al-empty"><h3>' + esc(msg) + '</h3><p><a href="/all/">' + esc(R.all) + "</a></p></div></div>";
  }
  function recapEmptyHTML() {
    var R = RECAP_I18N[LANG];
    return '<div class="flt-empty glass al-empty"><h3>' + esc(R.empty) + '</h3><p><a href="/all/">' + esc(R.all) + "</a></p></div>";
  }
  function emptyHTML() {
    var t = T();
    var cleared = !ui.marks.length && !st.q && st.items.length > 0 && st.items.every(function (it) { return markOf(st.M, it).hidden; });
    // Round 12: the Unseen view (default, or the Unseen filter alone) ran out while hidden items exist: offer a one-tap jump to Hidden
    var unseenView = !ui.marks.length || (ui.marks.length === 1 && ui.marks[0] === "unseen");
    var hid = unseenView ? baseFilter(curItems(), { q: st.q, marks: ["hidden"] }, st.M).filter(function (it) { return ui.src === "all" || it.src === ui.src; }).length : 0;
    var jump = hid ? '<button type="button" class="fe-go" data-al="hidden">' + esc(t.viewHidden(hid)) + "</button>" : "";
    if (cleared) return '<div class="flt-empty glass al-empty"><div class="es-ico">' + IC.check + '</div><h3>' + esc(t.huEmptyH) + '</h3><p>' + esc(t.huEmptyP) + '</p>' + jump + "</div>";
    return '<div class="flt-empty glass al-empty"><div class="es-ico">' + IC.check + "</div><h3>" + esc(t.fltEmptyH) + "</h3><p>" + esc(railOn() ? t.fltEmptyPRail : t.fltEmptyP) + '</p><div class="fe-btns">' + jump + '<button type="button" class="ghost-btn' + (jump ? " fe-alt" : "") + '" data-al="reset">' + esc(t.reset) + "</button></div></div>";
  }
  function srcBarHTML() {
    var t = T();
    return st.q ? '<button type="button" class="al-qchip" data-al="qclear" aria-label="' + esc(t.findClear) + '">' + DK_IC.find + "<span>" + esc(st.q) + "</span>" + IC.x + "</button>" : "";
  }
  // ---------- the outer carousel: one steady stage; each slide stays as long as its own view would keep it ----------
  var car = { idx: 0, key: "", anchor: "", paused: false, hover: false, focus: false, left: AUTO_MS, dur: AUTO_MS, ps: 0, h: 0, last: 0, timer: 0, sx: 0, sy: 0, swiped: 0, pid: null };
  function carSync() {
    var n = st.slides.length; if (!n) { car.idx = 0; car.key = ""; return; }
    var i = car.key ? st.slides.findIndex(function (s) { return s.key === car.key; }) : -1;
    var k = car.anchor || car.key;
    if (i < 0 && k) i = st.slides.findIndex(function (s) { return s.items.some(function (x) { return x.key === k; }); });
    car.idx = i >= 0 ? i : Math.min(car.idx, n - 1);
    var sl = st.slides[car.idx]; car.key = sl.key; car.anchor = sl.items[0].key; car.dur = slideDur(sl);
    if (car.left > car.dur) car.left = car.dur;
  }
  function carHTML() {
    var t = T(), sl = st.slides[car.idx];
    return '<section class="al-car" id="alCar" aria-roledescription="carousel" aria-label="' + esc(RECAP ? RECAP_I18N[LANG].carL : t.carL) + '">' +
      '<div class="al-stage" id="alStage"' + (car.h ? ' style="--al-h:' + car.h + 'px"' : "") + ">" +
      '<button type="button" class="al-nav al-prev" data-al="cprev" aria-label="' + esc(t.prev) + '" title="' + esc(t.prev) + ' (←)">' + IC.prev + "</button>" +
      '<div class="al-slot" id="alSlot">' + slideHTML(sl) + "</div>" +
      '<button type="button" class="al-nav al-next" data-al="cnext" aria-label="' + esc(t.next) + '" title="' + esc(t.next) + ' (→)">' + IC.next + "</button></div>" +
      '<div class="al-cbar">' +
      '<button type="button" class="al-cnav" data-al="cprev" aria-label="' + esc(t.prev) + '">' + IC.prev + "</button>" +
      '<span class="al-where" id="alWhere"></span>' +
      '<button type="button" class="al-auto" id="alAuto" data-al="auto"><svg class="al-ring" viewBox="0 0 36 36" aria-hidden="true"><circle class="bg" cx="18" cy="18" r="15.5"/><circle class="fg" cx="18" cy="18" r="15.5" pathLength="100"/></svg><span class="al-auto-ic"></span></button>' + (ADV() ? ADV().html({ lang: LANG, cls: "al-adv" }) : "") +
      '<span class="al-count" id="alCount" aria-live="polite"></span>' +
      '<span class="al-prog" aria-hidden="true"><i id="alProg"></i></span>' +
      '<button type="button" class="al-cnav" data-al="cnext" aria-label="' + esc(t.next) + '">' + IC.next + "</button></div></section>";
  }
  // Round 7: while the Hidden filter is on, a compact note above the carousel explains the 24h auto-hide of unseen items
  function syncHidNote(view) {
    var on = ui.marks.indexOf("hidden") >= 0;
    var el = doc.getElementById("hidNote");
    if (!on) { if (el) el.remove(); return; }
    if (!el) { el = doc.createElement("p"); el.id = "hidNote"; el.className = "hid-note"; el.setAttribute("role", "note"); }
    if (el.textContent !== T().hidNote) el.textContent = T().hidNote;
    if (view.firstElementChild !== el) view.insertBefore(el, view.firstChild);
  }
  function render() {
    var view = $("#view"); if (!view || st.gate !== "open") return;
    recompute();
    var t = T();
    if (!st.loaded) { view.innerHTML = '<div class="al-wrap"><p class="al-load">' + esc(RECAP ? RECAP_I18N[LANG].loading : t.loading) + "</p></div>"; return; }
    if (RECAP && st.recapErr) { view.innerHTML = recapMsgHTML(); return; }
    if (st.openKey && st.by[st.openKey] && st.by[st.openKey].src === "news") { renderDetail(true); return; }
    body.classList.remove("is-detail");
    view.innerHTML = '<div class="al-wrap">' +
      (RECAP ? recapHeadHTML() : "") +
      (!RECAP && st.q ? '<div class="al-bar" id="alSrc">' + srcBarHTML() + "</div>" : "") +
      (st.fails.length ? '<p class="al-fail">' + esc(t.loadFail + st.fails.join(", ")) + "</p>" : "") +
      (st.slides.length ? carHTML() : (RECAP ? recapEmptyHTML() : emptyHTML())) + "</div>";
    if (!RECAP) syncHidNote(view);
    car.ps = 0; bindCar(); bindSwipe(); bindWheel(); bindKeys(); paintDock(); dockLayout(); refit(); paintCar(); paperTitlePop();
    setTimeout(function () { var h = car.h; fitStage(); if (car.h !== h) fitSlide(); dockLayout(); }, 300);
  }
  function paintBar() { var b = $("#alSrc"); if (b) b.innerHTML = srcBarHTML(); }
  function carStep(d, user) {
    var n = st.slides.length; if (n < 1) return;
    car.idx = ((car.idx + d) % n + n) % n;
    var sl = st.slides[car.idx]; car.key = sl.key; car.anchor = sl.items[0].key; car.dur = slideDur(sl); car.left = car.dur; car.ps = 0;
    var slot = $("#alSlot"); if (!slot) return render();
    slot.innerHTML = slideHTML(sl); fitSlide(); paintCar(); paperTitlePop();
    var el = $(".al-slide", slot);
    if (el && !reduced() && el.animate) el.animate([{ opacity: 0, transform: "translateX(" + (d > 0 ? 18 : -18) + "px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" });
    if (user && car.focus) { var nb = $(d > 0 ? ".al-next" : ".al-prev"); if (nb && doc.activeElement !== nb) nb.focus({ preventScroll: true }); }
  }
  function carBlocked() { return car.paused || !!(ADV() && ADV().isOpen()) || car.hover || car.focus || !!st.openKey || sh.open || fd.open || gd.open || hd.open || doc.hidden || st.gate !== "open" || st.slides.length < 2; }
  var PAUSE_SVG = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="3.8" height="14" rx="1.2"/><rect x="13.7" y="5" width="3.8" height="14" rx="1.2"/></svg>';
  function paintCar() {
    wakeSync();
    var t = T(), n = st.slides.length, b = $("#alAuto"), c = $("#alCount"), p = $("#alProg"), w = $("#alWhere"), sl = st.slides[car.idx];
    if (c) c.textContent = n ? t.pos(car.idx + 1, n) : "";
    if (p) p.style.width = n ? ((car.idx + 1) / n * 100).toFixed(2) + "%" : "0";
    if (w && sl && w.dataset.src !== sl.src) { w.dataset.src = sl.src; w.innerHTML = srcLink(sl.items[0]); }
    if (!b) return;
    var blocked = carBlocked(), frac = Math.max(0, Math.min(1, car.left / (car.dur || AUTO_MS)));
    b.classList.toggle("off", car.paused); b.classList.toggle("hold", blocked && !car.paused);
    b.setAttribute("aria-pressed", String(!car.paused)); b.setAttribute("aria-label", car.paused ? t.autoOff : t.autoOn); b.title = car.paused ? t.autoOff : t.autoOn;
    var fg = $(".fg", b); if (fg) fg.style.strokeDashoffset = String(100 - frac * 100);
    $(".al-auto-ic", b).innerHTML = car.paused ? IC.play : PAUSE_SVG;
    // the Built card's own ring and progress bar follow the same clock
    var ring = $("#alSlot #ring"), pb = $("#alSlot #pauseBtn"), pi = $("#alSlot #pauseIco"), prog = $("#alSlot #prog");
    if (ring) ring.style.strokeDashoffset = String(119.38 * frac);
    if (prog) prog.style.width = ((1 - frac) * 100).toFixed(1) + "%";
    if (pb) pb.classList.toggle("paused", car.paused);
    if (pi && pi.dataset.p !== String(car.paused)) { pi.dataset.p = String(car.paused); var N = NV(); pi.innerHTML = car.paused ? IC.play : PAUSE_SVG; if (N && pb) pb.setAttribute("aria-label", car.paused ? t.autoOff : t.autoOn); }
  }
  // keep the screen awake while the All carousel is auto-advancing (incl. the Papers slide's 5-section walk): auto-play on, carousel shown,
  // no detail modal / share sheet / finder / guide / sync dialog holding it, visible tab. Hover and keyboard focus only hold the clock briefly,
  // so they keep the lock. Every paint re-syncs, and the 200ms tick repaints, so dialogs opening / closing are picked up right away.
  var wl = createWakeLock(typeof navigator !== "undefined" ? navigator : null, doc);
  function wakeWanted() { try { return !car.paused && st.gate === "open" && st.slides.length >= 2 && !!$("#alCar") && !st.openKey && !sh.open && !fd.open && !gd.open && !hd.open && doc.visibilityState === "visible"; } catch (e) { return false; } }
  function wakeSync() { try { wl.set(wakeWanted()); } catch (e) { /* ignore */ } }
  function carTick() {
    var now = performance.now(), dt = car.last ? now - car.last : 0; car.last = now;
    if (!$("#alCar")) return;
    if (!carBlocked()) {
      car.left -= Math.min(dt, 1000);
      if (car.left <= 0) carStep(1, false);
      else { var sl = st.slides[car.idx]; if (sl && sl.kind === "papers") { var ph = Math.min(PAPER_PHASES - 1, Math.floor((car.dur - car.left) / paperStep())); if (ph > 0 && car.tpIntro && performance.now() - car.tpStart < car.tpIntro) ph = 0; if (ph !== car.ps) psFocus(ph); } }
    }
    paintCar();
  }
  // a new pace restarts the current slide's timer (a paper goes back to its first section)
  function advChanged() {
    var sl = st.slides[car.idx]; if (!sl) return;
    car.dur = slideDur(sl); car.left = car.dur;
    if (sl.kind === "papers") { if (car.ps) psFocus(0); paperTitlePop(); } // the title intro starts again with the new timing
    paintCar();
  }
  function setPaused(v) { car.paused = !!v; if (!v && car.left < 1500) car.left = 1500; paintCar(); }
  function bindCar() {
    var stage = $("#alStage"), wrap = $("#alCar"); if (!stage || !wrap) return;
    if (!car.timer) car.timer = setInterval(carTick, 200);
    if (!bindCar.adv && ADV()) { bindCar.adv = true; ADV().on(advChanged); }
    stage.addEventListener("mouseenter", function () { car.hover = true; paintCar(); });
    stage.addEventListener("mouseleave", function () { car.hover = false; paintCar(); });
    wrap.addEventListener("focusin", function (e) { var fv = false; try { fv = e.target.matches(":focus-visible"); } catch (x) { fv = false; } car.focus = fv && e.target.id !== "alAuto"; paintCar(); });
    wrap.addEventListener("focusout", function (e) { if (!wrap.contains(e.relatedTarget)) { car.focus = false; paintCar(); } });
    // touch uses the shared finger-follow swipe (bindSwipe); pen keeps the simple release swipe
    stage.addEventListener("pointerdown", function (e) { if (e.pointerType !== "pen") return; car.pid = e.pointerId; car.sx = e.clientX; car.sy = e.clientY; });
    stage.addEventListener("pointerup", function (e) {
      if (car.pid !== e.pointerId) return; car.pid = null;
      var dx = e.clientX - car.sx, dy = e.clientY - car.sy;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) { car.swiped = Date.now(); carStep(dx < 0 ? 1 : -1, true); }
    });
    stage.addEventListener("pointercancel", function () { car.pid = null; });
    stage.addEventListener("click", function (e) { if (Date.now() - car.swiped < 400) { e.preventDefault(); e.stopPropagation(); return; } nativeClick(e); }, true);
    // a broken HF link falls back to the mirrored copy (data-fb), as on the home views
    stage.addEventListener("error", function (e) { var el = e.target; if (el && el.dataset && el.dataset.fb && el.getAttribute("src") !== el.dataset.fb) el.setAttribute("src", el.dataset.fb); }, true);
  }
  // Controls Round 1: same finger-follow + quick flick as Built / Papers, via the shared swipe.js (OPSwipe).
  // Bound once on #view (the stage is rebuilt on every render); the current .al-slide follows the finger.
  function bindSwipe() {
    var view = $("#view"), SW = root.OPSwipe;
    if (!view || view._alSwipe) return;
    view._alSwipe = true;
    if (!SW) {
      view.addEventListener("pointerdown", function (e) { if (e.pointerType !== "touch" || !e.target.closest("#alStage")) return; car.pid = e.pointerId; car.sx = e.clientX; car.sy = e.clientY; });
      return;
    }
    SW.bind(view, {
      stage: function (t) { return t.closest && st.slides.length > 1 ? t.closest("#alStage") : null; },
      card: function () { return $("#alSlot .al-slide"); },
      blocked: function () { return !!st.openKey || sh.open || fd.open || gd.open || hd.open || !!(ADV() && ADV().isOpen()) || !!doc.querySelector(".mk-root:not([hidden]), #brandSwMenu:not([hidden])"); },
      step: function (d) { car.swiped = Date.now(); carStep(d, true); },
      motionOK: function () { return !reduced(); }
    });
  }
  // Controls Round 2: horizontal two-finger trackpad swipe flips exactly one slide (shared swipe.js)
  function bindWheel() {
    if (bindWheel.done || !root.OPSwipe || !root.OPSwipe.bindWheel) return;
    bindWheel.done = true;
    root.OPSwipe.bindWheel({
      blocked: function () { return st.slides.length < 2 || !!st.openKey || sh.open || fd.open || gd.open || hd.open || !!(ADV() && ADV().isOpen()) || !!doc.querySelector(".mk-root:not([hidden]), #brandSwMenu:not([hidden])"); },
      step: function (d) { carStep(d, true); }
    });
  }
  // Controls Round 3, 4 & 5: j/k/l/s/x/o on carousel + j/k/l/s/x inside detail + z/u undo
  function bindKeys() {
    if (bindKeys.done || !root.OPSwipe || !root.OPSwipe.bindKeys) return;
    bindKeys.done = true;
    root.OPSwipe.bindKeys({
      ctx: function () {
        var free = st.gate === "open" && !sh.open && !fd.open && !gd.open && !hd.open && !(ADV() && ADV().isOpen()) && !doc.querySelector(".mk-root:not([hidden]), #brandSwMenu:not([hidden])");
        var sl = st.slides[car.idx], te = $("#toast");
        return { active: free && !!sl && !!$("#alCar") && !st.openKey, detail: free && !!st.openKey, multi: !!(sl && sl.kind === "news" && sl.items.length > 1), canUndo: free && !!(toastUndo && te && !te.hidden) };
      },
      run: function (a) {
        if (a === "undo") { if (toastUndo) { var f = toastUndo; hideToast(); f(); } return; }
        if (st.openKey) {
          if (a === "next") return stepDetail(1);
          if (a === "prev") return stepDetail(-1);
          if (a === "like" || a === "save" || a === "hide") return mark(st.openKey, a, null);
          return;
        }
        if (a === "next") return carStep(1, true);
        if (a === "prev") return carStep(-1, true);
        var sl = st.slides[car.idx]; if (!sl || !sl.items.length) return;
        if (sl.kind === "news" && sl.items.length > 1) return;
        var key = sl.items[0].key;
        if (a === "open") return openDetail(key);
        mark(key, a, null);
      }
    });
  }
  // clicks on the copied native markup: Built's data-a buttons, News' data-nw-* tile buttons
  function nativeClick(e) {
    var tg = e.target, sl = st.slides[car.idx]; if (!sl || !tg.closest) return;
    var stop = function () { e.preventDefault(); e.stopPropagation(); };
    var mk = tg.closest("[data-mk-tool]");
    if (mk) { stop(); var nm = mk.querySelector(".mk-cn"); st.q = nm ? nm.textContent : ""; render(); return; }
    if (tg.closest("[data-mk-detail]")) { stop(); openDetail(sl.items[0].key); return; }
    var a = tg.closest("[data-a]");
    if (a && sl.kind === "built") {
      var k = a.dataset.a, key = sl.items[0].key;
      if (k === "like" || k === "save" || k === "hide") { stop(); mark(key, k, a); }
      else if (k === "share") { stop(); openShare(key); }
      else if (k === "open" || k === "zoom") { stop(); openDetail(key); }
      else if (k === "prev" || k === "tap-prev") { stop(); carStep(-1, true); }
      else if (k === "next" || k === "tap-next") { stop(); carStep(1, true); }
      else if (k === "pause") { stop(); setPaused(!car.paused); }
      return;
    }
    if (sl.kind === "papers") {
      var sec = tg.closest(".ps-sec[data-ps-sec]");
      if (sec && !tg.closest("a, button, [data-pp]")) { var n = +sec.dataset.psSec || 0; if (n !== car.ps) { psFocus(n); car.left = (PAPER_PHASES - n) * paperStep(); paintCar(); } }
      return;
    }
    if (sl.kind !== "news") return;
    var act = tg.closest("[data-nw-act]");
    if (act) { stop(); mark("news:" + act.dataset.nwPid, act.dataset.nwAct === "liked" ? "like" : act.dataset.nwAct === "saved" ? "save" : "hide", act); return; }
    var shb = tg.closest("[data-nw-tshare]");
    if (shb) { stop(); openShare("news:" + shb.dataset.nwTshare); return; }
    var main = tg.closest("[data-nw-id]");
    if (main) { stop(); openDetail("news:" + main.dataset.nwId); }
  }
  doc.addEventListener("visibilitychange", function () { car.last = 0; try { wl.onVisibility(); } catch (e) { /* ignore */ } paintCar(); });
  doc.addEventListener("pointerdown", function () { try { wl.onGesture(); } catch (e) { /* ignore */ } }, { capture: true, passive: true });
  doc.addEventListener("keydown", function () { try { wl.onGesture(); } catch (e) { /* ignore */ } }, { capture: true, passive: true });
  // repaint one item's marks wherever its slide shows them (the /all/ act buttons, Built's card buttons, News' tile pill)
  function paintActs(key) {
    var it = st.by[key]; if (!it) return;
    var m = markOf(st.M, it), t = T();
    $$('.al-act[data-key="' + cssq(key) + '"][data-k]').forEach(function (b) {
      var k = b.dataset.k, on = k === "like" ? m.liked : k === "save" ? m.saved : m.hidden;
      var lab = k === "like" ? t.like : k === "save" ? (on ? t.saveOn : t.save) : (on ? t.hideOn : t.hide);
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); b.setAttribute("aria-label", lab); b.title = lab;
      var s = b.querySelector("span"); if (s) s.textContent = lab;
    });
    if (it.src === "built") {
      var card = $('#alSlot .car-card[data-id="' + cssq(it.id) + '"]');
      if (card) {
        [["like", m.liked], ["save", m.saved], ["hide", m.hidden]].forEach(function (x) { var b = $(".act." + x[0], card); if (b) { b.classList.toggle("on", x[1]); if (x[0] === "hide") { var sp = $("span", b); if (sp) sp.textContent = x[1] ? t.hideOn : t.hide; } } });
        var N = nativeCtx(), lb = $("#likeBadge", card);
        if (N && lb) { var tmp = doc.createElement("div"); tmp.innerHTML = N.built.cardHTML(it.raw, ""); var nb = $("#likeBadge", tmp); if (nb) lb.innerHTML = nb.innerHTML; }
      }
    }
    if (it.src === "news") $$('#alSlot .nw-a[data-nw-pid="' + cssq(it.id) + '"][data-nw-act]').forEach(function (b) {
      var on = b.dataset.nwAct === "liked" ? m.liked : b.dataset.nwAct === "saved" ? m.saved : m.hidden;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
    });
  }
  var cssq = function (s) { return String(s).replace(/["\\]/g, "\\$&"); };

  // ---------- marks ----------
  var toastT = 0, toastUndo = null;
  function toast(msg, undo, bad) {
    var el = $("#toast"); if (!el) return;
    toastUndo = undo || null;
    el.innerHTML = '<span class="t-ico">' + (bad ? IC.x : IC.check) + "</span><span>" + esc(msg) + "</span>" + (undo ? '<button type="button" data-al="undo">' + esc(T().undo) + "</button>" : "");
    el.hidden = false; el.classList.remove("toast"); void el.offsetWidth; el.classList.add("toast");
    clearTimeout(toastT); toastT = setTimeout(hideToast, undo ? UNDO_MS : TOAST_MS);
  }
  function hideToast() { clearTimeout(toastT); toastUndo = null; var el = $("#toast"); if (el) el.hidden = true; }
  // 24h auto-hide: an unseen item (not liked, saved or hidden) that reached open-pick 24h ago or earlier gets the usual hidden mark in its
  // home section's store (+ sync document), exactly as on Built / News / Papers: first_seen_at for Built and News posts, collected_at for
  // papers; a manual unhide of an already-old item is respected (sync-core keptBack). Signed in, Built and Papers wait for the first sync
  // of this visit so likes / saves from another device protect their items first; News marks never sync, so News runs at once.
  var ahHold = false, ahTimer = 0;
  function ahDoc(src) { var meta = readJSON(store, HOME[src].sync); return meta && meta.doc ? meta.doc : null; }
  function autoHideOld() {
    if (!Core || !Core.autoHideIds || !st.loaded) return 0;
    var now = Date.now(), n = 0, srcs = {};
    SOURCES.forEach(function (src) {
      if (ahHold && HOME[src].table) return;
      var rows = st.items.filter(function (it) { return it.src === src; }).map(function (it) { return it.raw; });
      var ids = Core.autoHideIds(rows, marksOf(store, src), ahDoc(src), now, src);
      ids.forEach(function (id) { var M = marksOf(store, src); writeMarks(store, src, id, { liked: !!M.liked[id], saved: !!M.saved[id], hidden: true }, now, Core); });
      if (ids.length) { srcs[src] = 1; n += ids.length; }
    });
    if (!n) return 0;
    SOURCES.forEach(function (src) { st.M[src] = marksOf(store, src); if (srcs[src]) syncSoon(src); });
    render();
    return n;
  }
  function ahRelease() { if (!ahHold) return; ahHold = false; autoHideOld(); }
  function ahStart() {
    if (!ahTimer) ahTimer = setInterval(autoHideOld, 60 * 1000); // a page left open still hides items as they pass 24h
    autoHideOld();
  }

  // "hide all unseen": every item with no reaction yet (not liked, saved or hidden), across Built / News / Papers. Writes the usual hidden mark into each source's own store (+ its sync document), so each section agrees.
  var HU_IC = '<svg class="dk-svg hu-svg" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6.5h16"/><path d="M6 12h8"/><path d="M7.5 17.5h5"/><path d="M15.5 15.5l5 5M20.5 15.5l-5 5"/></svg>';
  var huUndo = null;
  function hideAllUnseen() {
    var list = [];
    st.items.forEach(function (it) { var m = markOf(st.M, it); if (!m.hidden && !m.liked && !m.saved) list.push({ src: it.src, id: it.id }); });
    if (!list.length) { huUndo = null; toast(T().huNone); return; }
    var now = Date.now(), srcs = {};
    list.forEach(function (x) { var M = marksOf(store, x.src); writeMarks(store, x.src, x.id, { liked: !!M.liked[x.id], saved: !!M.saved[x.id], hidden: true }, now, Core); srcs[x.src] = 1; });
    SOURCES.forEach(function (src) { st.M[src] = marksOf(store, src); if (srcs[src]) syncSoon(src); });
    huUndo = list; st.keep = {};
    car.idx = 0; car.key = "";
    render();
    toast(T().huDone(list.length), undoHideAllUnseen, true);
    clearTimeout(toastT); toastT = setTimeout(hideToast, 6000);
  }
  function undoHideAllUnseen() {
    if (!huUndo) return;
    var now = Date.now(), srcs = {};
    huUndo.forEach(function (x) { var M = marksOf(store, x.src); writeMarks(store, x.src, x.id, { liked: !!M.liked[x.id], saved: !!M.saved[x.id], hidden: false }, now, Core); srcs[x.src] = 1; });
    huUndo = null;
    SOURCES.forEach(function (src) { st.M[src] = marksOf(store, src); if (srcs[src]) syncSoon(src); });
    hideToast(); render();
  }
  function mark(key, kind, from) {
    var it = st.by[key]; if (!it) return;
    var r = applyMark(store, it.src, it.id, kind, Date.now(), Core); if (!r) return;
    st.M[it.src] = marksOf(store, it.src);
    var t = T(), m = markOf(st.M, it), stays = fMatch(m, ui.marks);
    if (kind !== "hide" && !stays) st.keep[key] = 1; // a card you just liked / saved never vanishes under you; the next filter change settles it
    if (kind === "hide") delete st.keep[key];
    if (from && !reduced()) { from.classList.remove("pop"); void from.offsetWidth; from.classList.add("pop"); }
    syncSoon(it.src);
    var msg = kind === "like" ? (r.on ? t.toastLiked : t.toastUnliked) : kind === "save" ? (r.on ? t.toastSaved : t.toastUnsaved) : (r.on ? t.toastHidden : t.toastRestored);
    var leaving = !RECAP && kind === "hide" && !fMatch(m, ui.marks) && !st.keep[key];
    toast(msg, kind === "hide" && r.on ? function () { undoMark(it, r.prev); } : null, kind === "hide" && r.on);
    if (st.openKey) renderDetail(true);
    if (leaving && !st.openKey) leaveCard(key); else { paintActs(key); recompute(); paintBar(); paintDock(); paintCar(); }
  }
  function undoMark(it, prev) {
    writeMarks(store, it.src, it.id, prev, Date.now(), Core);
    st.M[it.src] = marksOf(store, it.src); syncSoon(it.src); hideToast();
    if (st.openKey) renderDetail(true);
    render();
  }
  function leaveCard(key) {
    var card = $('.al-slide[data-key="' + cssq(key) + '"]');
    if (!card || reduced() || !card.animate) { render(); return; }
    var a = card.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.94)" }], { duration: 180, easing: "ease-in", fill: "forwards" });
    var done = false, go = function () { if (done) return; done = true; render(); };
    a.finished.then(go, go); setTimeout(go, 400);
  }
  function setMarks(sel) { ui.marks = parseFlt(sel); st.keep = {}; saveUi(); hideToast(); render(); }
  function setSrc(s) { ui.src = s === "all" || SOURCES.indexOf(s) >= 0 ? s : "all"; st.keep = {}; saveUi(); render(); }
  // switching Latest <-> Trending starts the new order from its first slide (1 / N), not from wherever the previous slide landed
  function setSort(s) {
    var next = s === "new" ? "new" : "trend";
    if (next !== ui.sort) { car.idx = 0; car.key = ""; car.anchor = ""; car.left = Infinity; car.ps = 0; }
    ui.sort = next; saveUi(); render();
  }
  // another tab (or the home pages) changed marks: repaint, rebuild only when the visible list changed
  function marksChangedOutside() {
    st.M = readAllMarks(store);
    if (st.gate !== "open" || !st.loaded) return;
    var before = st.list.map(function (x) { return x.key; }).join(",");
    recompute();
    if (st.list.map(function (x) { return x.key; }).join(",") !== before) render();
    else { st.list.forEach(function (it) { paintActs(it.key); }); paintBar(); paintDock(); paintCar(); }
    if (st.openKey) renderDetail(true);
  }
  root.addEventListener("storage", function (e) { if (!e.key) return; for (var i = 0; i < SOURCES.length; i++) if (e.key === HOME[SOURCES[i]].state) { marksChangedOutside(); return; } });

  // ---------- dock (left rail >= 1180px with a mouse, bottom dock elsewhere) ----------
  var dk = { el: null, sig: "" };
  function dockBuild() {
    var t = T();
    dk.el.setAttribute("aria-label", t.dockL);
    dk.el.innerHTML = '<div class="dock-in">' +
      '<div class="dock-pill dock-filters al-dmarks" id="allDockMarks" role="group" aria-label="' + esc(t.markDock) + '">' +
      FKEYS.map(function (k) { return '<button type="button" class="dk dk-f f-' + k + '" data-al="dmark" data-k="' + k + '" aria-pressed="false" data-tip="' + esc(t.markTip[k]) + '">' + DK_IC[k] + '<span class="dk-l">' + esc(t.marks[k]) + '</span><b class="dk-n">0</b></button>'; }).join("") +
      '<button type="button" class="dk hu-btn" data-al="hu" aria-label="' + esc(t.huBtn) + '" data-tip="' + esc(t.huBtn) + '" title="' + esc(t.huBtn) + '">' + HU_IC + '</button>' +
      '<button type="button" class="dk-reset" data-al="reset" hidden data-tip="' + esc(t.reset) + '" aria-label="' + esc(t.reset) + '" title="' + esc(t.reset) + '">' + IC.x + "</button></div>" +
      '<div class="dock-pill al-dtools" id="allDockTools">' +
      '<button type="button" class="dk al-dsort" id="allSort" data-al="sort" data-tip=""><span class="al-sic"></span><span class="dk-l"></span></button>' +
      '<button type="button" class="dk dk-find al-dfind" id="allFind" data-al="find" data-tip="' + esc(t.find + " (/)") + '" aria-haspopup="dialog" aria-expanded="false">' + DK_IC.find + '<span class="dk-l">' + esc(t.find) + '</span><kbd aria-hidden="true">/</kbd></button>' +
      "</div></div>";
  }
  function paintDock() {
    if (st.gate !== "open") return;
    if (RECAP) {
      if (dk.el) { dk.el.remove(); dk.el = null; dk.sig = ""; }
      body.classList.remove("al-rail", "al-dockb");
      return;
    }
    if (!dk.el) {
      dk.el = doc.createElement("nav"); dk.el.className = "al-dock"; dk.el.id = "allDock";
      body.appendChild(dk.el); bindDockTips(dk.el);
    }
    var t = T();
    if (dk.sig !== LANG) { dockBuild(); dk.sig = LANG; }
    var pool = baseFilter(curItems(), { q: st.q, marks: ["unseen", "liked", "saved", "hidden"] }, st.M).filter(function (it) { return ui.src === "all" || it.src === ui.src; });
    var mc = markCounts(pool, st.M);
    $$("[data-al=dmark]", dk.el).forEach(function (b) {
      var k = b.dataset.k, on = ui.marks.indexOf(k) >= 0;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); b.title = t.markTip[k];
      b.setAttribute("aria-label", t.markTip[k] + " (" + mc[k] + ")"); b.setAttribute("data-tip", t.markTip[k]);
      b.querySelector(".dk-n").textContent = mc[k];
    });
    var rs = $("[data-al=reset]", dk.el); if (rs) rs.hidden = !ui.marks.length;
    // Round 9: "Hide all unseen" tooltip / aria-label carry the live unseen count (same set hideAllUnseen sweeps), refreshed on every dock paint
    var hub = $("[data-al=hu]", dk.el);
    if (hub) { var hn = st.items.filter(function (it) { var m = markOf(st.M, it); return !m.hidden && !m.liked && !m.saved; }).length, htip = t.huBtn + " (" + hn + ")"; hub.setAttribute("aria-label", htip); hub.setAttribute("data-tip", htip); if (hn) hub.title = htip; else hub.removeAttribute("title"); hub.classList.toggle("hu-none", !hn);
    // Round 12: once nothing unseen is left, drop focus from the button and take down any "(0)" tooltip it left over the empty card
    if (!hn) { if (doc.activeElement === hub) hub.blur(); if (tip.el && !tip.el.hidden && tip.el.textContent === htip) hideTip(true); } }
    var sb = $("#allSort");
    if (sb) {
      var nw = ui.sort === "new", lab = nw ? t.sortNew : t.sortTrend;
      sb.querySelector(".al-sic").innerHTML = nw ? DK_IC["new"] : DK_IC.trend; sb.querySelector(".dk-l").textContent = lab;
      sb.setAttribute("aria-label", lab + " · " + (nw ? t.sortTip["new"] : t.sortTip.trend)); sb.title = nw ? t.sortTip["new"] : t.sortTip.trend; sb.setAttribute("data-tip", sb.title);
      sb.classList.toggle("act", nw);
    }
    var ff = $("#allFind"); if (ff) { ff.title = t.find + " (/)"; ff.setAttribute("aria-label", t.find); ff.setAttribute("aria-expanded", String(fd.open)); ff.classList.toggle("act", !!st.q); }
    dockLayout();
  }
  var RAIL_EDGE = 12, RAIL_GAP = 22, RAIL_TOP = 24;
  function dockLayout() {
    if (!dk.el) return;
    var de = doc.documentElement, on = railOn(), inn = $(".dock-in", dk.el);
    body.classList.toggle("al-rail", on); body.classList.toggle("al-dockb", !on);
    if (!on) { de.style.removeProperty("--al-rail-pad"); var top = inn ? inn.getBoundingClientRect().top : 0; de.style.setProperty("--al-dock-h", (top > 0 ? Math.max(0, Math.round(innerHeight - top)) : 76) + "px"); return; }
    var wrap = $(".al-wrap") || $("main"); if (!wrap || !inn) return;
    var railW = Math.ceil(inn.getBoundingClientRect().width), need = RAIL_EDGE + railW + RAIL_GAP, pad = 0;
    var left = function () { return wrap.getBoundingClientRect().left; };
    de.style.setProperty("--al-rail-pad", "0px");
    for (var i = 0; i < 8; i++) { var l = left(); if (l >= need - 0.5) break; pad += Math.ceil(need - l); de.style.setProperty("--al-rail-pad", pad + "px"); }
    de.style.setProperty("--al-rail-left", Math.max(RAIL_EDGE, Math.round(left() - RAIL_GAP - railW)) + "px");
    var anchor = $("#alStage") || $("#view"), h = inn.getBoundingClientRect().height;
    var tp = Math.max(RAIL_TOP, anchor ? anchor.getBoundingClientRect().top : RAIL_TOP);
    tp = Math.min(tp, Math.max(RAIL_TOP, innerHeight - h - 16));
    de.style.setProperty("--al-rail-top", Math.round(tp) + "px");
  }
  // dock icon hints: press and hold (touch), hover (mouse), focus (keyboard) — the Built / Papers / News behaviour
  var tip = { el: null, hideT: 0, showT: 0, pressT: 0, pressed: false, swallow: 0, sx: 0, sy: 0, quiet: null };
  function tipEl() { if (!tip.el) { var el = doc.createElement("div"); el.className = "dock-tip al-dock-tip"; el.id = "allDockTip"; el.setAttribute("role", "tooltip"); el.hidden = true; body.appendChild(el); tip.el = el; } return tip.el; }
  function showTip(btn) {
    var text = btn && btn.getAttribute("data-tip"); if (!text) return;
    if (btn.classList.contains("hu-none")) return; // Round 12: "Hide all unseen (0)" never floats over the empty card
    if (tip.quiet && tip.quiet === btn) return; // just clicked: stay hidden until the pointer / focus leaves this button
    var el = tipEl(); clearTimeout(tip.hideT); clearTimeout(tip.showT);
    el.textContent = text; el.hidden = false; el.classList.remove("on");
    var r = btn.getBoundingClientRect(), vw = doc.documentElement.clientWidth, vh = innerHeight, w = el.offsetWidth, cx = r.left + r.width / 2;
    el.classList.remove("over");
    if (btn.id === "allSort") {
      // the sort hint stays on the dock itself, never over the card: under the button inside the left rail, or laid over the bottom dock band
      var hs = el.offsetHeight;
      el.classList.add("over");
      if (railOn()) {
        var rail = (btn.closest(".dock-pill") || btn).getBoundingClientRect();
        el.classList.remove("side"); el.style.bottom = "auto";
        el.style.left = Math.round(Math.max(8, rail.left)) + "px";
        var below = r.bottom + 8, top = below + hs <= vh - 8 ? below : Math.max(8, r.top - 8 - hs);
        el.style.top = Math.round(top) + "px";
      } else {
        el.classList.remove("side"); el.style.top = "";
        var band = (dk.el && $(".dock-in", dk.el)) || btn, br = band.getBoundingClientRect();
        var leftS = Math.max(8, Math.min(vw - w - 8, cx - w / 2));
        el.style.left = leftS + "px";
        var bTop = Math.max(br.top, Math.min(br.bottom - hs, br.top + (br.height - hs) / 2));
        el.style.bottom = Math.round(vh - (bTop + hs)) + "px";
      }
    } else if (railOn()) {
      var h = el.offsetHeight, cy = r.top + r.height / 2;
      el.classList.add("side"); el.style.left = Math.round(r.right + 12) + "px"; el.style.bottom = "auto";
      el.style.top = Math.round(Math.max(8, Math.min(vh - h - 8, cy - h / 2))) + "px"; el.style.setProperty("--ay", Math.round(cy - parseFloat(el.style.top)) + "px");
    } else {
      el.classList.remove("side"); el.style.top = "";
      var left = Math.max(8, Math.min(vw - w - 8, cx - w / 2));
      el.style.left = left + "px"; el.style.bottom = Math.round(vh - r.top + 10) + "px"; el.style.setProperty("--ax", Math.max(14, Math.min(w - 14, cx - left)) + "px");
    }
    requestAnimationFrame(function () { el.classList.add("on"); });
  }
  function hideTip(now) { var el = tip.el; clearTimeout(tip.hideT); clearTimeout(tip.showT); clearTimeout(tip.pressT); if (!el || el.hidden) return; el.classList.remove("on"); if (now) el.hidden = true; else tip.hideT = setTimeout(function () { el.hidden = true; }, 160); }
  function bindDockTips(dock) {
    dock.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse") return;
      var b = e.target.closest("[data-tip]"); if (!b) return;
      tip.sx = e.clientX; tip.sy = e.clientY; tip.pressed = false; clearTimeout(tip.pressT);
      tip.pressT = setTimeout(function () { tip.pressed = true; showTip(b); }, 450);
    });
    dock.addEventListener("pointermove", function (e) { if (Math.abs(e.clientX - tip.sx) > 10 || Math.abs(e.clientY - tip.sy) > 10) clearTimeout(tip.pressT); });
    var end = function () { clearTimeout(tip.pressT); if (tip.pressed) { tip.pressed = false; tip.swallow = performance.now() + 500; clearTimeout(tip.hideT); tip.hideT = setTimeout(function () { hideTip(); }, 2400); } };
    dock.addEventListener("pointerup", end); dock.addEventListener("pointercancel", end);
    dock.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    dock.addEventListener("pointerover", function (e) { if (e.pointerType !== "mouse") return; var b = e.target.closest("[data-tip]"); if (!b) return; clearTimeout(tip.showT); tip.showT = setTimeout(function () { showTip(b); }, 320); });
    dock.addEventListener("pointerout", function (e) { if (e.pointerType !== "mouse") return; var b = e.target.closest("[data-tip]"); if (b && !b.contains(e.relatedTarget)) { if (tip.quiet === b) tip.quiet = null; hideTip(); } });
    dock.addEventListener("pointerleave", function () { tip.quiet = null; });
    dock.addEventListener("focusin", function (e) { var b = e.target.closest("[data-tip]"); if (b && b.matches(":focus-visible")) showTip(b); });
    dock.addEventListener("focusout", function (e) { if (tip.quiet && e.target === tip.quiet) tip.quiet = null; hideTip(); });
    dock.addEventListener("click", function (e) { if (performance.now() < tip.swallow) { e.preventDefault(); e.stopPropagation(); } }, true);
    // a click acts on the button, so its hint goes away at once (no stale text left over the card) and stays away until the pointer or focus leaves
    dock.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-tip]"); if (!b || performance.now() < tip.swallow) return; tip.quiet = b; hideTip(true); }); // a long-press hint (touch) is not a click
    doc.addEventListener("pointerdown", function (e) { if (!e.target.closest("#allDock")) hideTip(true); }, true);
    root.addEventListener("scroll", function () { hideTip(true); }, { passive: true });
  }

  // ---------- search ----------
  var fd = { open: false, el: null, t: 0, last: null };
  function openFind() {
    if (fd.open) return;
    fd.open = true; fd.last = doc.activeElement; Back.open("find", function () { closeFind(false); });
    var t = T();
    if (!fd.el) {
      fd.el = doc.createElement("div"); fd.el.className = "al-find"; fd.el.id = "alFind"; fd.el.setAttribute("role", "dialog"); fd.el.setAttribute("aria-modal", "false");
      body.appendChild(fd.el);
      fd.el.addEventListener("input", function (e) { if (e.target.id !== "alFindIn") return; clearTimeout(fd.t); var v = e.target.value; fd.t = setTimeout(function () { st.q = v.trim(); st.keep = {}; render(); paintFindN(); }, 110); });
      fd.el.addEventListener("click", function (e) { var b = e.target.closest("[data-al]"); if (!b) return; if (b.dataset.al === "fclose") closeFind(true); else if (b.dataset.al === "fclear") { st.q = ""; var i = $("#alFindIn"); if (i) { i.value = ""; i.focus(); } render(); paintFindN(); } });
      fd.el.addEventListener("keydown", function (e) { if (e.key === "Escape" || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); closeFind(true); } });
    }
    fd.el.setAttribute("aria-label", t.find);
    fd.el.innerHTML = '<div class="al-find-in">' + DK_IC.find + '<input id="alFindIn" type="search" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="' + esc(t.findPh) + '" aria-label="' + esc(t.find) + '" value="' + esc(st.q) + '">' +
      '<span class="al-find-n" id="alFindN" aria-live="polite"></span><button type="button" class="al-ib al-fclear" data-al="fclear" aria-label="' + esc(t.close === "Close" ? "Clear" : "지우기") + '"><span>' + esc(t.close === "Close" ? "Clear" : "지우기") + '</span></button></div><button type="button" class="al-find-x" data-al="fclose">' + esc(t.close) + "</button>";
    fd.el.hidden = false; requestAnimationFrame(function () { fd.el.classList.add("on"); });
    var inp = $("#alFindIn"); if (inp) { inp.focus({ preventScroll: true }); inp.select(); }
    paintFindN(); paintDock();
  }
  function paintFindN() { var n = $("#alFindN"); if (n) n.textContent = st.q ? T().findN(st.list.length) : ""; }
  function closeFind(refocus) {
    if (!fd.open) return;
    fd.open = false; Back.closed("find"); if (fd.el) { fd.el.classList.remove("on"); fd.el.hidden = true; }
    paintDock();
    if (refocus) { var b = $("#allFind"); if (b) b.focus({ preventScroll: true }); }
  }

  // ---------- detail modal ----------
  var md = { el: null, last: null };
  // Round 14: link chips. Show x.com (never twitter.com), name the author of a related X post when the URL carries a
  // real handle, and give every link one canonical key so the same destination is listed once.
  const LINK_TRACKING = /^(utm_[a-z_]*|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igshid|ref_src|ref_url|si|_hs[a-z]*|yclid)$/i;
  const isXHost = (h) => /^(www\.|mobile\.)?(x|twitter)\.com$/.test(String(h || "").toLowerCase());
  function normHost(h) {
    h = String(h || "").trim().toLowerCase().replace(/^www\./, "");
    return h === "twitter.com" || h === "mobile.twitter.com" || h === "mobile.x.com" ? "x.com" : h;
  }
  function linkHost(u) { try { return normHost(new URL(String(u).trim()).hostname); } catch (e) { return ""; } }
  // host printed on a chip: the stored domain, read as x.com when it is twitter.com
  const chipHost = (l) => {
    const d = normHost(l && l.domain);
    return d || linkHost(l && l.url);
  };
  // shared canonical key: scheme dropped (http == https), host lowercased, www./mobile. stripped, twitter.com -> x.com,
  // trailing slashes, #hash and tracking parameters removed, remaining parameters sorted
  function canonLink(u) {
    try {
      const x = new URL(String(u).trim());
      const q = [];
      x.searchParams.forEach((v, k) => { if (!LINK_TRACKING.test(k)) q.push(k + "=" + v); });
      q.sort();
      return normHost(x.hostname) + (x.pathname.replace(/\/+$/, "") || "") + (q.length ? "?" + q.join("&") : "");
    } catch (e) { return String(u || "").trim().replace(/[#?].*$/, "").replace(/\/+$/, "").toLowerCase(); }
  }
  // { handle } for an X status URL; handle "" when the path has no real author handle
  // (/i/status, /i/web/status, a numeric segment, or a segment longer than 15 characters)
  function xStatusOf(u) {
    try {
      const x = new URL(String(u).trim());
      if (!isXHost(x.hostname)) return null;
      const m = x.pathname.replace(/^\/i\/web\/status\//, "/i/status/").match(/^\/([^/]+)\/status(?:es)?\/(\d+)/);
      if (!m) return null;
      const h = m[1];
      const real = /^[A-Za-z0-9_]{1,15}$/.test(h) && !/^(i|web)$/i.test(h) && !/^\d+$/.test(h);
      return { handle: real ? h : "" };
    } catch (e) { return null; }
  }
  const isGenericXLabel = (t) => /^(관련 X 글|related x posts?)$/i.test(String(t || "").trim());
  const isRawXLabel = (t) => /^(https?:\/\/)?(www\.|mobile\.)?(x|twitter)\.com(\/|$)/i.test(String(t || "").trim());
  // label for a link whose (localized) stored title is t; generic or raw-URL labels on X status links become
  // "@handle · <related>" (or plain <related> when the URL has no real handle). Other titles are kept.
  function xChipLabel(u, t, related) {
    const s = xStatusOf(u);
    if (!s) return t;
    const tt = String(t || "").trim();
    if (tt && !isGenericXLabel(tt) && !isRawXLabel(tt)) return t;
    return s.handle ? "@" + s.handle + " · " + related : related;
  }
  // collapse links that point to the same destination; keep the first slot and prefer an https URL
  function dedupeLinks(list) {
    const out = [], at = new Map();
    for (const l of list || []) {
      const u = typeof l === "string" ? l : l && l.url;
      if (!u) continue;
      const k = canonLink(u);
      if (!at.has(k)) { at.set(k, out.length); out.push(typeof l === "string" ? l : Object.assign({}, l)); continue; }
      if (typeof l !== "string") {
        const cur = out[at.get(k)];
        if (/^http:\/\//i.test(cur.url) && /^https:\/\//i.test(l.url)) cur.url = l.url;
      }
    }
    return out;
  }
  // Round 14: /all/ detail pills for Built and News links: x.com instead of twitter.com, @handle for X status links
  function xPillLabel(l) {
    var host = chipHost(l);
    var rel = LANG === "en" ? "Related X post" : "관련 X 글";
    var s = xStatusOf(l.url);
    if (s) {
      var t = String(l.title || "").trim();
      if (!l.domain || normHost(l.domain) === "x.com" || isGenericXLabel(t) || isRawXLabel(t)) return s.handle ? "@" + s.handle + " · " + rel : (host || rel);
    }
    return host || l.title || l.url;
  }
  function linkPill(url, label, cls) { return url ? '<a class="al-lp ' + (cls || "") + '" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + IC.ext + "</a>" : ""; }
  function mediaHTML(media, big) {
    var list = (media || []).filter(function (m) { var w = +m.width || 0, h = +m.height || 0; return !(w && h && (w / h < 0.34 || h / w > 3.2)); });
    if (!list.length) return "";
    var m = list[0];
    var one = m.type === "video" || m.type === "gif"
      ? '<video class="al-md-vid" controls playsinline muted loop preload="metadata"' + (m.poster_hf_path ? ' poster="' + esc(hf(m.poster_hf_path)) + '"' : m.poster_x_url ? ' poster="' + esc(m.poster_x_url) + '"' : "") + ' src="' + esc(m.hf_path ? hf(m.hf_path) : m.x_url || "") + '"></video>'
      : '<img class="al-md-img" alt="" decoding="async" referrerpolicy="no-referrer" src="' + esc(m.hf_path ? hf(m.hf_path) : m.x_url || "") + '">';
    var more = big && list.length > 1 ? '<div class="al-md-strip">' + list.slice(1, 5).map(function (x) { var u = x.type === "video" || x.type === "gif" ? (x.poster_hf_path ? hf(x.poster_hf_path) : x.poster_x_url) : (x.hf_path ? hf(x.hf_path) : x.x_url); return u ? '<img loading="lazy" alt="" referrerpolicy="no-referrer" src="' + esc(u) + '">' : ""; }).join("") + "</div>" : "";
    return '<figure class="al-md-media">' + one + (m.type === "generated" ? '<figcaption class="al-gen">' + esc(LANG === "en" ? "AI-generated image" : "AI 생성 이미지") + "</figcaption>" : "") + "</figure>" + more;
  }
  function headHTML(it) {
    return '<div class="al-md-meta">' + srcPill(it) + (it.author ? '<span class="al-by">' + esc(it.author) + (it.handle && it.src !== "papers" ? " <small>@" + esc(it.handle) + "</small>" : "") + "</span>" : "") +
      '<span class="al-dot" aria-hidden="true">·</span><time>' + esc(agoText(it.ts, st.now, LANG)) + "</time></div>" + '<h2 class="al-md-h" id="alMdT">' + esc(title(it)) + "</h2>";
  }
  function whyBox(it, label) { var w = pick(it.why, LANG); return w ? '<div class="al-md-why"><b>' + esc(label || T().why) + "</b><p>" + esc(w) + "</p></div>" : ""; }
  function engBox(it) { return '<div class="al-md-eng" aria-label="' + esc(T().eng) + '">' + engHTML(it, true) + "</div>"; }
  function detailNews(it) {
    var r = it.raw, mk = markOf(st.M, it);
    var newsPosts = openList().filter(function (x) { return x.src === "news"; }).map(function (x) { return x.raw; });
    if (NewsCore && NewsCore.magDetailHTML) {
      return NewsCore.magDetailHTML(r, { lang: LANG, marks: mk, list: newsPosts.length ? newsPosts : [r], time: agoText(it.ts, st.now, LANG), hf: hf });
    }
    var t = T(), ins = NewsCore && NewsCore.insightHTML ? NewsCore.insightHTML(r, LANG) : "";
    var sum = pick(it.summary, LANG);
    var txt = (LANG === "ko" ? r.said_ko : r.said_en) || r.said_ko || r.said_en || "";
    var links = (r.links || []).filter(function (l) { return l && l.url && !/twitter\.com\/i\/status|x\.com\/i\/status/.test(l.url); });
    return mediaHTML(r.media, false) + headHTML(it) + (sum && !ins ? '<p class="al-md-sum">' + esc(sum) + "</p>" : sum ? '<p class="al-md-sum sm">' + esc(sum) + "</p>" : "") +
      '<div class="al-md-ins">' + ins + "</div>" + whyBox(it) +
      (txt ? '<details class="al-md-orig"><summary>' + esc(t.orig) + '</summary><p>' + esc(txt) + "</p></details>" : "") +
      (links.length ? '<div class="al-md-sec"><h3>' + esc(t.srcLinks) + '</h3><div class="al-lps">' + dedupeLinks(links).slice(0, 5).map(function (l) { return linkPill(l.url, xPillLabel(l)); }).join("") + "</div></div>" : "") +
      engBox(it);
  }
  function chipsRow(list) { return list.length ? '<div class="al-chips">' + list.map(function (x) { return '<span class="al-chip">' + esc(x) + "</span>"; }).join("") + "</div>" : ""; }
  function detailBuilt(it) {
    var r = it.raw, t = T(), mk = r.make || {}, steps = (LANG === "en" ? mk.steps_en : mk.steps_ko) || mk.steps_ko || [];
    var tools = (r.tools || []).map(function (x) { return x && x.name; }).filter(Boolean);
    var chips = tagsOf({ stack: [].concat(r.stack || [], tools), open_models: r.open_models, open_source_projects: r.open_source_projects }, 12);
    var links = (r.links || []).filter(function (l) { return l && l.url; });
    return mediaHTML(r.media, true) + headHTML(it) + '<p class="al-md-sum">' + esc(pick(it.summary, LANG)) + "</p>" + whyBox(it) +
      (chips.length ? '<div class="al-md-sec"><h3>' + esc(t.stack) + "</h3>" + chipsRow(chips) + "</div>" : "") +
      (steps.length ? '<div class="al-md-sec"><h3>' + esc(t.made) + '</h3><ol class="al-steps">' + steps.slice(0, 6).map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ol></div>" : "") +
      engBox(it) +
      (links.length ? '<div class="al-md-sec"><h3>' + esc(t.links) + '</h3><div class="al-lps">' + dedupeLinks(links).slice(0, 5).map(function (l) { return linkPill(l.url, xPillLabel(l)); }).join("") + "</div></div>" : "");
  }
  function detailPaper(it) {
    var r = it.raw, t = T(), lk = r.links || {}, fig = (r.media || {}).fig1, ec = r.eval_check || {}, lim = ((r.limitations || {}).items || []).slice(0, 3);
    var claims = (r.claims || []).filter(function (c) { return c && (c.en || c.ko); }).slice(0, 4);
    var kp = ((r.key_points || {})[LANG] || (r.key_points || {}).en || []).slice(0, 5);
    var axes = (it.axes || []).map(function (a) { return '<span class="al-axis">' + esc((AXES[a] || [a, a])[LANG === "en" ? 1 : 0]) + "</span>"; }).join("");
    var cap = fig && r.doodles && r.doodles.caption && r.doodles.caption.fig1 ? pick(r.doodles.caption.fig1, LANG) : "";
    var venue = [r.hf_daily_date ? "HF Daily " + r.hf_daily_date : "", (r.categories || [])[0] || ""].filter(Boolean).join(" · ");
    return (fig && fig.url ? '<figure class="al-md-media fig"><img class="al-md-img" alt="" decoding="async" src="' + esc(fig.url) + '">' + (cap ? "<figcaption>" + esc(cap) + "</figcaption>" : "") + "</figure>" : it.thumb ? '<figure class="al-md-media fig"><img class="al-md-img" alt="" src="' + esc(it.thumb) + '"></figure>' : "") +
      '<div class="al-md-badges">' + axes + (venue ? '<span class="al-venue">' + esc(venue) + "</span>" : "") + "</div>" + headHTML(it) +
      whyBox(it, t.take) + '<p class="al-md-sum">' + esc(pick(it.summary, LANG)) + "</p>" +
      (kp.length ? '<div class="al-md-sec"><h3>' + esc(t.kp) + '</h3><ul class="al-kp">' + kp.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div>" : "") +
      (claims.length ? '<div class="al-md-sec"><h3>' + esc(t.takeaways) + '</h3><ol class="al-claims">' + claims.map(function (c, i) {
        var ev = (c.evidence || [])[0], q = ev ? (LANG === "ko" && ev.ko ? ev.ko : ev.quote) : "";
        return '<li><span class="al-cn">' + (i + 1) + '</span><div><b>' + esc(LANG === "en" ? c.en || c.ko : c.ko || c.en) + "</b>" + (q ? '<blockquote>“' + esc(q) + '”' + (ev.page ? ' <cite>' + esc(t.page(ev.page)) + (ev.section ? " · " + esc(ev.section) : "") + "</cite>" : "") + "</blockquote>" : "") + "</div></li>";
      }).join("") + "</ol></div>" : "") +
      (ec.headline_ko || ec.headline_en ? '<div class="al-md-sec al-eval"><h3>' + esc(t.evalChk) + (ec["scope_" + LANG] ? ' <em>' + esc(ec["scope_" + LANG]) + "</em>" : "") + "</h3><p>" + esc(LANG === "en" ? ec.headline_en || ec.headline_ko : ec.headline_ko || ec.headline_en) + "</p></div>" : "") +
      (lim.length ? '<div class="al-md-sec al-lim"><h3>' + esc(t.limits) + "</h3><ul>" + lim.map(function (x) { return "<li>" + esc(LANG === "en" ? x.en || x.ko : x.ko || x.en) + "</li>"; }).join("") + "</ul></div>" : "") +
      '<div class="al-md-sec"><h3>' + esc(t.authors) + '</h3><p class="al-auth">' + esc((r.authors || []).join(", ")) + ((r.affiliations || []).length ? "<br><small>" + esc(r.affiliations.join(" · ")) + "</small>" : "") + "</p></div>" +
      engBox(it) +
      '<div class="al-md-sec"><h3>' + esc(t.links) + '</h3><div class="al-lps">' + linkPill(lk.arxiv, "arXiv") + linkPill(lk.hf, "Hugging Face") + linkPill(lk.pdf, "PDF") + linkPill(lk.code, "Code") + linkPill(lk.project, "Project") + linkPill("/papers/#car=" + encodeURIComponent(r.id), "open-pick Papers", "in") + "</div></div>";
  }
  function detailBody(it) { return it.src === "news" ? detailNews(it) : it.src === "built" ? detailBuilt(it) : detailPaper(it); }
  function openList() { return st.list.length ? st.list : sortItems(curItems(), ui.sort, st.now, st.pcts); }
  function renderDetail(keepScroll) {
    var it = st.by[st.openKey]; if (!it) return;
    if (it.src === "news") {
      var y = keepScroll ? (root.scrollY || 0) : 0;
      body.classList.add("is-detail");
      body.classList.remove("al-md-open");
      if (md.el) { md.el.classList.remove("on"); md.el.hidden = true; }
      var view = $("#view"); if (!view) return;
      view.innerHTML = detailNews(it);
      var side = $(".mag-side"); if (side) side.classList.toggle("nostick", side.offsetHeight > root.innerHeight - 100);
      root.scrollTo(0, y);
      return;
    }
    if (!md.el) return;
    var t = T(), list = openList(), i = list.findIndex(function (x) { return x.key === it.key; });
    var sc = $(".al-md-scroll", md.el), top = keepScroll && sc ? sc.scrollTop : 0;
    var xUrl = it.src === "papers" ? (it.raw.links || {}).arxiv || it.url : it.url;
    md.el.innerHTML = '<div class="al-md-back" data-al="close"></div><div class="al-md-card glass s-' + it.src + '" role="dialog" aria-modal="true" aria-labelledby="alMdT" style="--sacc:' + accOf(it) + ";--tacc:" + themeAcc(it) + '">' +
      '<div class="al-md-top">' + srcPill(it) + '<span class="al-md-pos">' + (i >= 0 ? esc(t.pos(i + 1, list.length)) : "") + '</span><span class="al-md-nav">' +
      '<button type="button" class="al-ib" data-al="mprev" aria-label="' + esc(t.prev) + '" ' + (list.length < 2 ? "disabled" : "") + ">" + IC.prev + "</button>" +
      '<button type="button" class="al-ib" data-al="mnext" aria-label="' + esc(t.next) + '" ' + (list.length < 2 ? "disabled" : "") + ">" + IC.next + "</button>" +
      '<button type="button" class="al-ib" data-al="close" aria-label="' + esc(t.close) + '">' + IC.x + "</button></span></div>" +
      '<div class="al-md-scroll"><div class="al-md-body">' + detailBody(it) + "</div></div>" +
      '<div class="al-md-foot">' + actsHTML(it, xUrl ? '<a class="al-act a-out" href="' + esc(xUrl) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(it.src === "papers" ? "arXiv" : t.openX) + '">' + (it.src === "papers" ? IC.ext : IC.xlogo) + "<span>" + esc(it.src === "papers" ? "arXiv" : "X") + "</span></a>" : "") + "</div></div>";
    var sc2 = $(".al-md-scroll", md.el); if (sc2) sc2.scrollTop = top;
  }
  function openDetail(key, fromHash) {
    if (!st.by[key]) return;
    if (!md.el) { md.el = doc.createElement("div"); md.el.className = "al-md"; md.el.id = "alMd"; md.el.hidden = true; body.appendChild(md.el); }
    var was = !!st.openKey;
    st.openKey = key;
    if (!was) { md.last = doc.activeElement; if (md.seeded) { md.seeded = false; Back.adopt("detail", function () { closeDetail(); }); } else if (!fromHash) Back.open("detail", function () { closeDetail(); }); } // a click pushes one entry (Back closes just the modal); a hash / seeded open reuses the one it is on
    renderDetail(false);
    if (st.by[key] && st.by[key].src === "news") {
      requestAnimationFrame(function () { if (!was) { var f = $(".dnav [data-nw-close]"); if (f) f.focus({ preventScroll: true }); } });
    } else {
      md.el.hidden = false; body.classList.add("al-md-open", "sm-open");
      requestAnimationFrame(function () { md.el.classList.add("on"); if (!was) { var f = $(".al-md-top [data-al=close]", md.el); if (f) f.focus({ preventScroll: true }); } });
    }
    var it = st.by[key], h = "#p=" + it.src + ":" + encodeURIComponent(it.id);
    if (location.hash !== h) history.replaceState(history.state, "", location.pathname + location.search + h);
  }
  function closeDetail() {
    if (!st.openKey) return;
    var key = st.openKey; st.openKey = ""; car.key = ""; car.anchor = key; Back.closed("detail");
    body.classList.remove("is-detail");
    if (md.el) {
      md.el.classList.remove("on"); body.classList.remove("al-md-open", "sm-open");
      setTimeout(function () { if (!st.openKey && md.el) { md.el.hidden = true; md.el.innerHTML = ""; } }, 220);
    } else body.classList.remove("al-md-open", "sm-open");
    if (/^#p=/.test(location.hash)) history.replaceState(history.state, "", location.pathname + location.search);
    recompute(); render();
    var back = $('#alSlot .al-more[data-key="' + cssq(key) + '"]') || (md.last && doc.contains(md.last) ? md.last : null);
    if (back && back.focus) back.focus({ preventScroll: true });
  }
  function stepDetail(d) {
    var list = openList(); if (!list.length) return;
    var cur = st.by[st.openKey];
    if (cur && cur.src === "news") {
      list = list.filter(function (x) { return x.src === "news"; });
      var i = list.findIndex(function (x) { return x.key === st.openKey; });
      var j = i + d; if (j < 0 || j >= list.length) return;
      if (list[j]) openDetail(list[j].key);
      return;
    }
    if (list.length < 2) return;
    var k = list.findIndex(function (x) { return x.key === st.openKey; });
    var nx = list[((k < 0 ? 0 : k + d) + list.length) % list.length]; if (nx) openDetail(nx.key);
  }

  // ---------- share sheet (Built's sheet: native share, copy link, post on X, save card image) ----------
  var sh = { open: false, key: "", blob: null, url: "", busy: false, msg: "", kind: "", copied: false, last: null, token: 0, el: null };
  function cardBlob(it) {
    if (it.src === "papers") {
      var og = REPO + "papers/og/" + encodeURIComponent(it.id) + (LANG === "en" ? "-en" : "") + ".jpg?v=2";
      return fetch(og, { mode: "cors", credentials: "omit" }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.blob(); });
    }
    if (!Card) return Promise.reject(new Error("card"));
    // the card draws the hero image on a canvas, which needs a CORS read; the feed already showed that image without CORS, and the browser
    // cache then fails the CORS re-read (a console error, then the fallback). So fetch it once in CORS mode and hand the card a local blob URL.
    var m0 = ((it.raw && it.raw.media) || [])[0], hu = m0 ? hf(m0.type === "video" ? m0.poster_hf_path : m0.hf_path) : "", obj = "";
    var prep = !hu ? Promise.resolve(it.raw) : fetch(hu, { mode: "cors", credentials: "omit", cache: "reload" }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.blob(); })
      .then(function (b) {
        obj = URL.createObjectURL(b);
        var m = Object.assign({}, m0, { hf_path: "", poster_hf_path: "", x_url: obj, poster_x_url: obj }), raw = Object.assign({}, it.raw, { media: [m].concat(it.raw.media.slice(1)) });
        return raw;
      }).catch(function () { return it.raw; });
    var done = function () { if (obj) { var u = obj; obj = ""; setTimeout(function () { try { URL.revokeObjectURL(u); } catch (e) { /* ignore */ } }, 0); } };
    return prep.then(function (raw) { return Card.render(raw, { lang: LANG, variant: "landscape" }); })
      .then(function (c) { done(); return Card.toBlob(c, "image/png"); }, function (e) { done(); throw e; });
  }
  function shareHTML() {
    var it = st.by[sh.key], t = T(); if (!it) return "";
    var canNative = typeof navigator.share === "function";
    return '<div class="sm-back"></div><div class="sm-card sh-card glass" role="dialog" aria-modal="true" aria-labelledby="shTitle" style="--acc:' + accOf(it) + '">' +
      '<button class="sm-x" data-sh="close" aria-label="' + esc(t.close) + '">' + IC.x + "</button>" +
      '<h2 id="shTitle" class="sh-h">' + esc(t.shTitle) + "</h2>" +
      '<div class="sh-prev ' + (sh.url ? "ready" : "") + '">' + (sh.url ? '<img alt="' + esc(title(it)) + '" src="' + esc(sh.url) + '">' : '<span class="sh-load"><i></i>' + esc(t.shMaking) + "</span>") + "</div>" +
      '<p class="sh-name">' + esc(title(it)) + "</p>" +
      '<div class="sh-grid">' + (canNative ? '<button class="sh-btn primary wide" data-sh="native" ' + (sh.busy ? "disabled" : "") + ">" + IC.share + "<span>" + esc(t.shNative) + "</span></button>" : "") +
      '<button class="sh-btn" data-sh="copy">' + (sh.copied ? IC.check : IC.link) + "<span>" + esc(sh.copied ? t.shCopied : t.shCopy) + "</span></button>" +
      '<button class="sh-btn" data-sh="x">' + IC.xlogo + "<span>" + esc(t.shX) + "</span></button>" +
      '<button class="sh-btn wide" data-sh="save" ' + (sh.busy || !sh.blob ? "disabled" : "") + ">" + IC.dl + "<span>" + esc(t.shSave) + "</span></button></div>" +
      '<p class="sm-msg ' + esc(sh.kind) + '" role="status" ' + (sh.msg ? "" : "hidden") + ">" + esc(sh.msg) + "</p></div>";
  }
  function paintShare() { if (sh.el) sh.el.innerHTML = shareHTML(); }
  function openShare(key) {
    var it = st.by[key]; if (!it) return;
    if (!sh.el) {
      sh.el = doc.createElement("div"); sh.el.id = "shareModal"; sh.el.className = "sm sh"; sh.el.hidden = true; body.appendChild(sh.el);
      sh.el.addEventListener("click", function (e) {
        if (e.target.classList.contains("sm-back") || e.target.closest("[data-sh=close]")) return closeShare();
        var b = e.target.closest("[data-sh]"); if (!b || b.disabled) return;
        var k = b.dataset.sh; if (k === "copy") copyLink(); else if (k === "x") shareX(); else if (k === "native") nativeShare(); else if (k === "save") saveCard();
      });
    }
    var token = ++sh.token;
    if (sh.url) { try { URL.revokeObjectURL(sh.url); } catch (e) { /* ignore */ } }
    sh.open = true; sh.key = key; sh.blob = null; sh.url = ""; sh.busy = false; sh.msg = ""; sh.kind = ""; sh.copied = false; sh.last = doc.activeElement;
    paintShare(); sh.el.hidden = false; body.classList.add("sm-open"); Back.open("share", closeShare);
    requestAnimationFrame(function () { sh.el.classList.add("on"); var f = $(".sh-btn:not([disabled])", sh.el); if (f) f.focus({ preventScroll: true }); });
    cardBlob(it).then(function (b) { if (sh.token !== token || !sh.open) return; sh.blob = b; sh.url = URL.createObjectURL(b); paintShare(); })
      .catch(function () { if (sh.token === token && it.src !== "papers") { sh.msg = T().shFail; sh.kind = "warn"; paintShare(); } });
  }
  function closeShare() {
    if (!sh.open || !sh.el) return;
    sh.open = false; sh.token++; Back.closed("share"); sh.el.classList.remove("on");
    if (!st.openKey) body.classList.remove("sm-open");
    var el = sh.el; setTimeout(function () { if (!sh.open) el.hidden = true; }, 260);
    if (sh.last && sh.last.focus && doc.contains(sh.last)) { try { sh.last.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  var shareLink = function () { return shareUrl(st.by[sh.key], LANG, location.origin); };
  function copyLink() {
    var url = shareLink(), done = function (ok) { sh.copied = ok; sh.msg = ok ? "" : T().shCopyFail; sh.kind = "warn"; paintShare(); if (ok) setTimeout(function () { sh.copied = false; if (sh.open) paintShare(); }, 1800); };
    var fallback = function () { var ok = false; try { var ta = doc.createElement("textarea"); ta.value = url; ta.style.cssText = "position:fixed;opacity:0"; body.appendChild(ta); ta.select(); ok = doc.execCommand("copy"); ta.remove(); } catch (e) { ok = false; } done(ok); };
    try { navigator.clipboard.writeText(url).then(function () { done(true); }, fallback); } catch (e) { fallback(); }
  }
  function shareX() { var it = st.by[sh.key]; if (!it) return; root.open("https://x.com/intent/post?text=" + encodeURIComponent(title(it)) + "&url=" + encodeURIComponent(shareLink()), "_blank", "noopener"); }
  function nativeShare() {
    var it = st.by[sh.key]; if (!it) return;
    var url = shareLink(), data = { title: title(it), text: title(it), url: url };
    try { if (sh.blob && navigator.canShare) { var file = new File([sh.blob], "open-pick-" + it.src + "-" + it.id + "-" + LANG + (it.src === "papers" ? ".jpg" : ".png"), { type: sh.blob.type || "image/png" }); if (navigator.canShare({ files: [file] })) { data.files = [file]; data.text = title(it) + "\n" + url; delete data.url; } } } catch (e) { /* plain link share */ }
    navigator.share(data).catch(function (e) { if (e && e.name === "AbortError") return; sh.msg = T().shFail; sh.kind = "warn"; paintShare(); });
  }
  function saveCard() {
    var it = st.by[sh.key]; if (!it || !sh.blob) return;
    var a = doc.createElement("a"), u = URL.createObjectURL(sh.blob);
    a.href = u; a.download = "open-pick-" + it.src + "-" + it.id + "-" + LANG + (it.src === "papers" ? ".jpg" : ".png"); body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    sh.msg = T().shSaved; sh.kind = "ok"; paintShare();
  }

  // ---------- clicks + keys ----------
  doc.addEventListener("click", function (e) {
    if (st.openKey && st.by[st.openKey] && st.by[st.openKey].src === "news") {
      var nb = e.target.closest && e.target.closest("[data-nw-close],[data-nw-step],[data-nw-mark],[data-nw-share]");
      if (nb) {
        e.preventDefault();
        if (nb.hasAttribute("data-nw-close")) return closeDetail();
        if (nb.hasAttribute("data-nw-step")) return stepDetail(+nb.getAttribute("data-nw-step"));
        if (nb.hasAttribute("data-nw-mark")) { var mk = nb.getAttribute("data-nw-mark"); return mark(st.openKey, mk === "liked" ? "like" : mk === "saved" ? "save" : "hide", nb); }
        if (nb.hasAttribute("data-nw-share")) return openShare(st.openKey);
      }
    }
    var b = e.target.closest && e.target.closest("[data-al]"); if (!b) return;
    var k = b.dataset.al, key = b.dataset.key;
    if (k === "open") { e.preventDefault(); openDetail(key); }
    else if (k === "mark") { e.preventDefault(); mark(key, b.dataset.k, b); }
    else if (k === "share") { e.preventDefault(); openShare(key); }
    else if (k === "src") setSrc(b.dataset.src);
    else if (k === "dmark") setMarks(toggleFlt(ui.marks, b.dataset.k));
    else if (k === "reset") setMarks([]);
    else if (k === "hidden") setMarks(["hidden"]); // Round 12: empty-state jump straight to the Hidden filter
    else if (k === "hu") hideAllUnseen();
    else if (k === "sort") setSort(ui.sort === "new" ? "trend" : "new");
    else if (k === "find") { if (fd.open) closeFind(true); else openFind(); }
    else if (k === "qclear") { st.q = ""; var i = $("#alFindIn"); if (i) i.value = ""; render(); paintFindN(); }
    else if (k === "undo") { if (toastUndo) { var f = toastUndo; hideToast(); f(); } }
    else if (k === "close") closeDetail();
    else if (k === "mprev") stepDetail(-1);
    else if (k === "mnext") stepDetail(1);
    else if (k === "cprev") carStep(-1, true);
    else if (k === "cnext") carStep(1, true);
    else if (k === "auto") setPaused(!car.paused);
    else if (k === "psec") { var ps = +b.dataset.s || 0; psFocus(ps); car.left = (PAPER_PHASES - ps) * paperStep(); paintCar(); }
  });
  var typing = function (el) { return !!(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)); };
  doc.addEventListener("keydown", function (e) {
    if (gd.open || hd.open) return;
    if (sh.open) {
      if (e.key === "Escape") { e.preventDefault(); closeShare(); }
      else if (e.key === "Tab") trap(e, sh.el);
      return;
    }
    if (st.openKey) {
      if (e.key === "Escape") { e.preventDefault(); closeDetail(); }
      else if (e.key === "ArrowLeft" && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target) && !(e.target.closest && e.target.closest("video"))) { e.preventDefault(); stepDetail(-1); }
      else if (e.key === "ArrowRight" && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target) && !(e.target.closest && e.target.closest("video"))) { e.preventDefault(); stepDetail(1); }
      else if (e.key === "Tab" && md.el && !md.el.hidden) trap(e, md.el);
      return;
    }
    if (e.key === "/" && !typing(e.target) && !e.metaKey && !e.ctrlKey && st.gate === "open") { e.preventDefault(); openFind(); }
    else if (e.key === "Escape" && fd.open) { e.preventDefault(); closeFind(true); }
    else if (!fd.open && $("#alCar") && !typing(e.target) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); carStep(e.key === "ArrowRight" ? 1 : -1, true); }
      else if ((e.key === " " || e.code === "Space") && !(e.target.closest && e.target.closest("button, a, summary, [role=button]"))) { e.preventDefault(); setPaused(!car.paused); }
    }
  });
  function trap(e, box) {
    if (!box) return;
    var els = $$("button:not([disabled]), a[href], summary, video[controls]", box).filter(function (x) { return x.offsetParent !== null; }); if (!els.length) return;
    var first = els[0], last = els[els.length - 1];
    if (!box.contains(doc.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  root.addEventListener("hashchange", function () { var h = parseHash(location.hash); if (h && st.by[h.key]) openDetail(h.key); else if (!h && st.openKey) closeDetail(); });
  var lastW = innerWidth;
  root.addEventListener("resize", function () { if (Math.abs(innerWidth - lastW) > 2) { lastW = innerWidth; } refit(); dockLayout(); });
  try { matchMedia("(min-width: 1180px) and (not (any-pointer: coarse))").addEventListener("change", function () { if (st.gate === "open" && st.loaded) render(); }); } catch (e) { /* ignore */ }

  // ---------- sign-in + cross-device sync (Built -> user_state, Papers -> paper_state; same Supabase session as every page) ----------
  var sy = { client: null, user: null, status: "local", lastSync: 0, busy: false, again: false, pushT: 0, retryT: 0, fails: 0, welcome: false, lastPull: 0 };
  var hd = { open: false, el: null, busy: false, provider: "", msg: "", kind: "", last: null };
  function syCtx() { return { lang: LANG, user: sy.user, status: sy.status, lastSync: sy.lastSync }; }
  function setStatus(v) { sy.status = v; paintHeader(); if (v === "synced" && sy.welcome) { sy.welcome = false; toast(SyncUI ? SyncUI.T(LANG).syWelcome : "OK"); } }
  function localDoc(src) {
    var H = HOME[src], meta = readJSON(store, H.sync);
    if (meta && meta.doc) return { doc: Core.normalize(meta.doc), lastSync: meta.lastSync || 0 };
    var s = readState(store, src), d = Core.applyLocal(Core.emptyDoc(), viewOf(s, src), Date.now(), { legacy: true }).doc;
    store.setItem(H.sync, JSON.stringify({ doc: d, lastSync: 0 }));
    return { doc: d, lastSync: 0 };
  }
  // a merged document becomes this browser's state for that section (flat marks keep every other field the home page stores)
  function adopt(src, merged, lastSync) {
    var H = HOME[src]; store.setItem(H.sync, JSON.stringify({ doc: merged, lastSync: lastSync || 0 }));
    var v = Core.project(merged), s = readState(store, src), ch = false, keys = function (m) { return Object.keys(m || {}).filter(function (k) { return m[k]; }).sort().join(","); };
    ["liked", "saved", "hidden"].forEach(function (f) { if (keys(s[f]) !== keys(v[f])) { s[f] = v[f]; ch = true; } });
    if (H.seen && keys(s.seen) !== keys(v.seen)) { s.seen = v.seen; }
    store.setItem(H.state, JSON.stringify(s));
    if (ch) marksChangedOutside();
    if (!ahHold || !H.table) autoHideOld(); // marks merged from another device: likes / saves protect, a remote unhide of an old item is respected
  }
  async function cycleOne(src) {
    var H = HOME[src], cur = localDoc(src);
    for (var attempt = 0; attempt < 4; attempt++) {
      var sel = await sy.client.from(H.table).select("state, updated_at").maybeSingle();
      if (sel.error) throw sel.error;
      var row = sel.data, merged = Core.prune(Core.merge(localDoc(src).doc, row ? row.state : null), Date.now());
      adopt(src, merged, cur.lastSync);
      if (row && Core.same(merged, row.state)) return true;
      var res = !row ? await sy.client.from(H.table).insert({ state: merged }).select("updated_at")
        : await sy.client.from(H.table).update({ state: merged }).eq("user_id", sy.user.id).eq("updated_at", row.updated_at).select("updated_at");
      if (res.error) { if (res.error.code === "23505") continue; throw res.error; }
      if (res.data && res.data.length) return true;
    }
    throw new Error("busy");
  }
  async function syCycle(show) {
    if (!Core || !sy.client || !sy.user) return;
    if (sy.busy) { sy.again = true; return; }
    if (navigator.onLine === false) { setStatus("offline"); return; }
    sy.busy = true; clearTimeout(sy.pushT); clearTimeout(sy.retryT);
    if (show === true) setStatus("syncing");
    try {
      await cycleOne("built"); await cycleOne("papers");
      var now = Date.now(); sy.fails = 0; sy.lastSync = now;
      ["built", "papers"].forEach(function (s) { var m = readJSON(store, HOME[s].sync); if (m) { m.lastSync = now; store.setItem(HOME[s].sync, JSON.stringify(m)); } });
      setStatus("synced");
      ahRelease(); // first sync of this visit done: remote likes / saves are merged now
    } catch (e) {
      if (!sy.user) return;
      sy.fails++;
      var off = navigator.onLine === false || /fetch|network|load failed/i.test(String((e && e.message) || e));
      setStatus(off ? "offline" : "error");
      sy.retryT = setTimeout(syCycle, Math.min(120000, 8000 * Math.pow(2, Math.min(sy.fails, 4))));
    } finally { sy.busy = false; if (sy.again) { sy.again = false; clearTimeout(sy.pushT); sy.pushT = setTimeout(syCycle, 1200); } }
  }
  function syncSoon(src) { if (!sy.user || !HOME[src].table) return; clearTimeout(sy.pushT); sy.pushT = setTimeout(syCycle, 1200); }
  var clientP = null;
  function loadLib() {
    if (root.supabase && root.supabase.createClient) return Promise.resolve();
    return new Promise(function (res, rej) { var s = doc.createElement("script"); s.src = SB_LIB; s.integrity = SB_SRI; s.crossOrigin = "anonymous"; s.async = true; s.onload = function () { res(); }; s.onerror = function () { rej(new Error("lib")); }; doc.head.appendChild(s); });
  }
  function ensureClient() {
    if (sy.client) return Promise.resolve(sy.client);
    if (clientP) return clientP;
    clientP = loadLib().then(function () {
      var c = root.supabase.createClient(SB_URL, SB_KEY, { auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
      sy.client = c;
      c.auth.onAuthStateChange(function (ev, session) { setTimeout(function () { onSession(session && session.user ? session.user : null); }, 0); });
      return c;
    }).catch(function (e) { clientP = null; throw e; });
    return clientP;
  }
  async function adminCheck(user) {
    if (!Flags) return;
    if (!user) { Flags.setAdmin(false); return; }
    try { var r = await sy.client.rpc("is_admin"); if (!r.error && sy.user && sy.user.id === user.id) Flags.setAdmin(r.data === true, user.id); } catch (e) { /* offline: keep the cached answer */ }
  }
  function onSession(user) {
    if (user) { if (!sy.user || sy.user.id !== user.id) { sy.user = user; setStatus("syncing"); adminCheck(user); syCycle(); } else sy.user = user; }
    else { if (sy.user) { clearTimeout(sy.pushT); clearTimeout(sy.retryT); sy.user = null; sy.status = "local"; } adminCheck(null); ahRelease(); }
    paintHeader();
  }
  async function signIn(provider) {
    provider = provider === "google" ? "google" : "github";
    var S = SyncUI ? SyncUI.T(LANG) : {};
    hd.busy = true; hd.provider = provider; hd.msg = ""; renderSyncModal();
    try {
      if (navigator.onLine === false) throw new Error("offline");
      var cl = await ensureClient();
      try { var rr = await fetch(SB_URL + "/auth/v1/settings", { headers: { apikey: SB_KEY } }), j = await rr.json(); if (j && j.external && j.external[provider] === false) { hd.busy = false; hd.msg = provider === "google" ? S.syNotReadyGoogle : S.syNotReady; hd.kind = "warn"; renderSyncModal(); return; } } catch (e) { /* try anyway */ }
      try { if (parseHash(location.hash)) sessionStorage.setItem(RET_KEY, location.hash); else sessionStorage.removeItem(RET_KEY); } catch (e) { /* ignore */ }
      var q = new URLSearchParams(location.search); ["code", "error", "error_description", "error_code"].forEach(function (k) { q.delete(k); });
      var r = await cl.auth.signInWithOAuth({ provider: provider, options: { redirectTo: location.origin + location.pathname + (q.toString() ? "?" + q : "") } });
      if (r.error) throw r.error;
    } catch (e) { hd.busy = false; hd.kind = "warn"; hd.msg = navigator.onLine === false || /offline|lib|fetch/i.test(String(e && e.message)) ? S.syNeedNet : S.syLoginFail; renderSyncModal(); }
  }
  async function signOut() {
    hd.busy = true; renderSyncModal();
    try { if (sy.client) await sy.client.auth.signOut(); } catch (e) { /* local sign-out below */ }
    hd.busy = false; hd.msg = SyncUI ? SyncUI.T(LANG).syBye : ""; hd.kind = "ok";
    if (sy.user) onSession(null);
    renderSyncModal();
  }
  function renderSyncModal() {
    if (!SyncUI) return null;
    if (!hd.el) { hd.el = doc.createElement("div"); hd.el.id = "syncModal"; hd.el.className = "sm"; hd.el.hidden = true; hd.el.addEventListener("click", syncClick); body.appendChild(hd.el); }
    SyncUI.morphInto(hd.el, SyncUI.modalHTML(syCtx(), { busy: hd.busy, provider: hd.provider, msg: hd.msg, msgKind: hd.kind }, {}, Flags), function (r) { if (root.__opPwa && root.__opPwa.decorateSyncModal) root.__opPwa.decorateSyncModal(r); });
    return hd.el;
  }
  root.__opSyncRender = function () { if (hd.open) renderSyncModal(); };
  function openSync() {
    if (hd.open) return;
    hd.open = true; hd.last = doc.activeElement;
    var m = renderSyncModal(); if (!m) return;
    m.hidden = false; body.classList.add("sm-open"); Back.open("sync", closeSync);
    requestAnimationFrame(function () { m.classList.add("on"); var f = $(".sm-gh, [data-sy=now], .sm-x", m); if (f) f.focus({ preventScroll: true }); });
    ensureClient().catch(function () { /* shown on sign-in */ });
  }
  function closeSync() {
    if (!hd.open) return;
    hd.open = false; hd.msg = ""; hd.busy = false; Back.closed("sync");
    if (hd.el) { hd.el.classList.remove("on"); var el = hd.el; setTimeout(function () { if (!hd.open) el.hidden = true; }, 260); }
    if (!st.openKey) body.classList.remove("sm-open");
    if (hd.last && hd.last.focus && doc.contains(hd.last)) { try { hd.last.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  function syncClick(e) {
    if (e.target.classList.contains("sm-back") || e.target.closest("[data-sy=close]")) return closeSync();
    var a = e.target.closest("[data-sy]"); if (!a) return;
    var k = a.dataset.sy;
    if (k === "login") signIn("github"); else if (k === "login-google") signIn("google"); else if (k === "logout") signOut();
    else if (k === "now") { sy.lastPull = Date.now(); syCycle(true); }
    else if (k === "pv-master") { if (Flags && Flags.isAdmin()) Flags.setMaster(!Flags.master()); }
    else if (k === "pv-flag") { if (Flags && Flags.isAdmin() && Flags.master()) Flags.setFlag(a.dataset.flag, !Flags.flagOn(a.dataset.flag)); }
  }
  doc.addEventListener("keydown", function (e) {
    if (!hd.open) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeSync(); } else if (e.key === "Tab") trap(e, hd.el);
  }, true);
  doc.addEventListener("visibilitychange", function () { if (doc.visibilityState === "visible") { if (sy.user && Date.now() - sy.lastPull > 4000) { sy.lastPull = Date.now(); syCycle(); } else marksChangedOutside(); } });
  root.addEventListener("online", function () { if (sy.user) syCycle(); });
  root.addEventListener("offline", function () { if (sy.user) setStatus("offline"); });

  // ---------- header chrome: language, coffee, help, footer, data note ----------
  function paintHeader() {
    var t = T();
    var bmc = $("#bmcBtn"); if (bmc) { bmc.setAttribute("aria-label", t.bmc); bmc.title = t.bmc; var bt = $(".bmc-t", bmc); if (bt) bt.textContent = t.bmcShort; }
    var gb = $("#guideBtn"); if (gb) { gb.setAttribute("aria-label", t.helpBtn); gb.title = t.helpBtn; }
    var setTx = function (sel, v) { var el = $(sel); if (el && el.textContent !== v) el.textContent = v; };
    setTx(".site-foot .sf-lead", t.bmcLead); setTx(".site-foot .bmc-foot span", t.bmc);
    var fnav = $(".site-foot .sf-links"); if (fnav) fnav.setAttribute("aria-label", t.footNav);
    setTx('.site-foot .sf-links a[href$="privacy/"]', t.privacy); setTx('.site-foot .sf-links a[href$="terms/"]', t.terms);
    var dn = $("#dataNote"); if (dn) dn.textContent = st.gate === "open" ? (st.loaded ? t.dataNote(st.items.length) : "…") : "Preview";
    if (RECAP) {
      var rh = $("#recapHead"); if (rh && st.loaded && !st.recapErr) rh.textContent = RECAP_I18N[LANG].h1(st.recapDate, st.items.length);
    }
    if (SyncUI) SyncUI.paintButton($("#syncBtn"), syCtx(), Flags, SyncUI.morphInto);
    if (SyncUI && Flags) SyncUI.applyFlags(doc, Flags, LANG);
    if (hd.open) renderSyncModal();
  }
  function moveLangPill() {
    var bar = $("#langToggle"); if (!bar) return;
    var on = $("button.on", bar), pill = $(".lang-ind", bar); if (!on || !pill) return;
    var br = bar.getBoundingClientRect(), orr = on.getBoundingClientRect();
    pill.style.width = orr.width + "px"; pill.style.transform = "translateX(" + (orr.left - br.left - bar.clientLeft) + "px)";
  }
  function applyLang() {
    var hh = doc.getElementById("heroH1");
    if (hh) {
      if (RECAP) hh.textContent = RECAP_I18N[LANG].h1(st.recapDate, st.loaded && !st.recapErr ? st.items.length : 0);
      else hh.innerHTML = LANG === "en" ? 'Built, Papers and News, <span class="grad">in one carousel</span>' : 'Built·Papers·News를 <span class="grad">한 캐러셀에</span>';
    }
    doc.documentElement.lang = LANG; body.dataset.lang = LANG; doc.title = RECAP ? RECAP_I18N[LANG].docTitle : T().docTitle;
    $$("#langToggle button[data-lang]").forEach(function (b) { var on = b.dataset.lang === LANG; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
    requestAnimationFrame(moveLangPill);
    paintHeader();
  }
  function setLang(l) {
    if (l !== "ko" && l !== "en") return;
    LANG = l; try { store.setItem(LANG_KEY, l); } catch (e) { /* ignore */ }
    var q = new URLSearchParams(location.search); if (l === "en") q.set("lang", "en"); else q.delete("lang");
    history.replaceState(history.state, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash);
    applyLang();
    if (st.gate === "gated") showGate(); else { render(); if (fd.open) { closeFind(false); openFind(); } if (st.openKey) renderDetail(true); if (sh.open) paintShare(); }
    if (gd.open) gdLayout();
  }
  $$("#langToggle button[data-lang]").forEach(function (b) { b.addEventListener("click", function () { setLang(b.dataset.lang); }); });
  var syncBtn = $("#syncBtn"); if (syncBtn) syncBtn.addEventListener("click", openSync);
  var guideBtn = $("#guideBtn"); if (guideBtn) guideBtn.addEventListener("click", function () { gdOpen(); });

  // ---------- "?" guide ----------
  var gd = { open: false, mobile: false, step: 0, steps: [], root: null, prevFocus: null, raf: 0, fresh: false, fonts: {}, listening: false };
  var gdRect = function (el) { var r = el && el.getBoundingClientRect(); return r && r.width >= 10 && r.height >= 10 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; };
  function gdSpecs(mobile) {
    var G = T().gd, rail = railOn();
    var bx = function (el, col, pad) { return { rect: el ? gdRect(el) : null, col: col, pad: pad == null ? 7 : pad }; };
    var mk = function (key, boxes, note, o) { return Object.assign({ key: key, boxes: boxes.filter(function (b) { return b.rect; }), note: note }, o); };
    var H = innerHeight;
    var firstActs = $$("#alSlot .al-acts, #alSlot .car-actions, #alSlot .nw-acts3").find(function (el) { var r = el.getBoundingClientRect(); return r.top > 0 && r.bottom < H - (rail ? 0 : 90); }) || null;
    var s = {
      sw: mk("sw", [bx($("#brandSw"), "y", 8)], G.sw, { sides: ["below", "right"], mw: 320 }),
      car: mk("car", [bx($("#alAuto"), "p", 6), bx($("#alStage .al-next"), "y", 6)], mobile ? G.car : G.carD, { sides: mobile ? ["above", "below"] : ["below", "left", "above"], mw: 360 }),
      acts: mk("acts", [bx(firstActs, "m", 5)], G.acts, { sides: ["below", "right", "above"], mw: 340 }),
      marks: mk("marks", [bx($("#allDockMarks"), "p", 6)], G.marks, { sides: rail ? ["right"] : ["above"], mw: 300 }),
      tools: mk("tools", [bx($("#allDockTools"), "y", 6)], G.tools, { sides: rail ? ["right"] : ["above"], mw: 300 }),
      dock: mk("dock", [bx($("#allDockMarks"), "p", 6), bx($("#allDockTools"), "y", 6)], G.dock, { sides: ["above"], mw: 300 }),
      sync: mk("sync", [bx($("#syncBtn"), "m", 6)], G.sync, { sides: ["below", "left"], mw: 320 })
    };
    var order = mobile ? ["sw", "car", "acts", "marks", "tools", "sync"] : rail ? ["marks", "tools", "sw", "car", "acts", "sync"] : ["dock", "sw", "car", "acts", "sync"];
    return order.map(function (k) { return s[k]; }).filter(function (x) { return x.boxes.length; });
  }
  function gdFonts() {
    var fam = LANG === "ko" ? "Gaegu" : "Caveat";
    if (gd.fonts[fam]) return gd.fonts[fam];
    var link = doc.createElement("link"); link.rel = "stylesheet"; link.href = "https://fonts.googleapis.com/css2?family=" + fam + ":wght@700&display=swap";
    var css = new Promise(function (res) { link.onload = res; link.onerror = res; }); doc.head.appendChild(link);
    var cap = function (p, ms) { return Promise.race([p, new Promise(function (res) { setTimeout(res, ms); })]); };
    var G = T().gd;
    gd.fonts[fam] = cap(css.then(function () { return doc.fonts ? doc.fonts.load("700 26px " + fam, Object.keys(G).map(function (k) { return G[k]; }).join(" ")) : null; }).catch(function () {}), 2500);
    return gd.fonts[fam];
  }
  async function gdOpen() {
    if (gd.open || st.gate !== "open" || !st.loaded) return;
    gd.open = true; gd.prevFocus = doc.activeElement;
    closeSync(); closeShare(); closeFind(false); if (st.openKey) closeDetail();
    var mn = $("#brandSwMenu"); if (mn && !mn.hidden) { var bb = $("#brandSwBtn"); if (bb) bb.click(); }
    root.scrollTo(0, 0);
    await gdFonts();
    if (!gd.open) return;
    var G = T().gd, el = doc.createElement("div");
    el.className = "gd"; el.id = "gd"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", G.title); el.lang = LANG;
    el.innerHTML = '<svg class="gd-svg" aria-hidden="true"></svg><div class="gd-layer"></div><div class="gd-bar"><button type="button" class="gd-skip">' + esc(G.done) + '</button><span class="gd-dots" aria-hidden="true"></span><button type="button" class="gd-next gd-done"></button></div>';
    body.appendChild(el); doc.documentElement.classList.add("gd-lock");
    gd.root = el; gd.step = 0; gd.fresh = true; gd.steps = []; Back.open("guide", gdClose);
    el.addEventListener("click", function (e) { if (e.target.closest(".gd-skip")) return gdClose(); if (gd.mobile) gdStep(1); else gdClose(); });
    if (!gd.listening) {
      gd.listening = true;
      root.addEventListener("resize", gdSoon); root.addEventListener("scroll", gdSoon, { passive: true });
      doc.addEventListener("keydown", gdKey, true);
      if (doc.fonts) doc.fonts.addEventListener("loadingdone", gdSoon);
    }
    gdLayout();
    requestAnimationFrame(function () { el.classList.add("on"); });
    var f = $(gd.mobile ? ".gd-next" : ".gd-done", el); if (f) f.focus({ preventScroll: true });
    try { store.setItem(GUIDE_KEY, "1"); store.setItem(GUIDE_SITE_KEY, "1"); } catch (e) { /* ignore */ }
  }
  function gdClose() {
    if (!gd.open) return;
    gd.open = false; Back.closed("guide"); var el = gd.root; gd.root = null;
    doc.documentElement.classList.remove("gd-lock");
    if (el) { el.classList.remove("on"); setTimeout(function () { el.remove(); }, 220); }
    var back = gd.prevFocus && doc.contains(gd.prevFocus) && gd.prevFocus !== body ? gd.prevFocus : $("#guideBtn"); if (back && back.focus) back.focus({ preventScroll: true });
  }
  function gdKey(e) {
    if (!gd.open) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); gdClose(); return; }
    if (e.key === "Tab") { if (!gd.root) return; var bs = $$("button", gd.root).filter(function (b) { return b.offsetParent !== null; }); if (!bs.length) return; var i = bs.indexOf(doc.activeElement); e.preventDefault(); e.stopPropagation(); bs[(i + (e.shiftKey ? bs.length - 1 : 1)) % bs.length].focus({ preventScroll: true }); return; }
    if (gd.mobile && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); e.stopPropagation(); gdStep(e.key === "ArrowRight" ? 1 : -1); return; }
    if (!e.metaKey && !e.ctrlKey && !e.altKey) e.stopPropagation();
  }
  function gdSoon() { if (gd.open && !gd.raf) gd.raf = requestAnimationFrame(function () { gd.raf = 0; gdLayout(); }); }
  function gdStep(d) { var i = gd.step + d; if (i >= gd.steps.length) return gdClose(); if (i < 0) return; gd.step = i; gd.fresh = true; gdLayout(); }
  function gdLayout() {
    var el = gd.root; if (!el) return;
    var W = el.clientWidth, H = el.clientHeight, M = 10, mobile = W <= 700;
    if (mobile !== gd.mobile || !gd.steps.length) { gd.mobile = mobile; gd.step = 0; gd.fresh = true; }
    el.classList.toggle("mob", mobile);
    var G = T().gd, all = gdSpecs(mobile);
    gd.steps = mobile ? all : [0];
    var specs = all;
    if (mobile) { if (gd.step >= all.length) gd.step = Math.max(0, all.length - 1); specs = all.length ? [all[gd.step]] : []; }
    var anim = gd.fresh; gd.fresh = false;
    var vis = function (r) { var iw = Math.max(0, Math.min(r.x + r.w, W) - Math.max(r.x, 0)), ih = Math.max(0, Math.min(r.y + r.h, H) - Math.max(r.y, 0)); return iw * ih >= r.w * r.h * 0.9; };
    specs = specs.map(function (sp) { return Object.assign({}, sp, { boxes: sp.boxes.filter(function (b) { return vis(b.rect); }) }); }).filter(function (sp) { return sp.boxes.length; });
    var bar = $(".gd-bar", el), dots = $(".gd-dots", el), next = $(".gd-next", el), skip = $(".gd-skip", el);
    var last = !mobile || gd.step >= gd.steps.length - 1;
    next.textContent = last ? G.done : G.next; next.classList.toggle("gd-done", last); skip.hidden = last;
    dots.innerHTML = mobile ? gd.steps.map(function (_, i) { return '<i class="' + (i === gd.step ? "on" : "") + '"></i>'; }).join("") : "";
    var u0 = specs[0] && gdUnion(specs[0].boxes.map(function (b) { return b.rect; }));
    bar.classList.toggle("top", !!(mobile && u0 && u0.y + u0.h > H - 96));
    var layer = $(".gd-layer", el); layer.innerHTML = "";
    var bb = bar.getBoundingClientRect(), barR = bb.width ? { x: bb.left, y: bb.top, w: bb.width, h: bb.height } : null;
    var meas = doc.createElement("div"); meas.className = "gd-note gd-meas"; layer.appendChild(meas);
    var measure = function (text, maxW) { meas.textContent = text; meas.style.maxWidth = maxW + "px"; return { w: meas.offsetWidth, h: meas.offsetHeight }; };
    var placed = specs.length ? gdPlace(specs, { W: W, H: H, M: M, mobile: mobile, placed: barR ? [gdPad(barR, 6)] : [], barH: barR ? barR.h : 0, measure: measure }) : { notes: [], holes: [] };
    meas.remove();
    var notes = placed.notes, holes = placed.holes, svgEl = $(".gd-svg", el);
    svgEl.setAttribute("viewBox", "0 0 " + W + " " + H);
    var rr = function (r, rad) { return "M" + gdF1(r.x + rad) + " " + gdF1(r.y) + "h" + gdF1(r.w - 2 * rad) + "a" + rad + " " + rad + " 0 0 1 " + rad + " " + rad + "v" + gdF1(r.h - 2 * rad) + "a" + rad + " " + rad + " 0 0 1 -" + rad + " " + rad + "h-" + gdF1(r.w - 2 * rad) + "a" + rad + " " + rad + " 0 0 1 -" + rad + " -" + rad + "v-" + gdF1(r.h - 2 * rad) + "a" + rad + " " + rad + " 0 0 1 " + rad + " -" + rad + "z"; };
    var dim = "M0 0H" + W + "V" + H + "H0z";
    holes.forEach(function (h) { dim += rr(gdPad(h, -1), Math.min(16, h.h / 2, h.w / 2)); });
    var g = '<path class="gd-dim" fill-rule="evenodd" d="' + dim + '"/>', n = 0;
    var dl = function (i) { return 'style="--d:' + (anim ? .12 * i : 0).toFixed(2) + 's"'; }, cls = anim ? "gd-ink gd-draw" : "gd-ink";
    var clampv = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
    notes.forEach(function (nt) {
      nt.sp.boxes.forEach(function (b, bi) { gdRoughBox(gdPad(b.rect, b.pad), 101 + nt.si * 17 + bi * 5).forEach(function (d, k) { g += '<path class="' + cls + '" pathLength="1" d="' + d + '" stroke="' + GD_COL[b.col] + '" ' + (k ? 'stroke-width="2" opacity=".55"' : 'stroke-width="3.6"') + " " + dl(n++) + "/>"; }); });
      var nr = nt.nr, nc = { x: nr.x + nr.w / 2, y: nr.y + nr.h / 2 };
      var tgt = nt.sp.boxes.map(function (b) { return gdPad(b.rect, b.pad); }).sort(function (a, b) { return Math.hypot(a.x + a.w / 2 - nc.x, a.y + a.h / 2 - nc.y) - Math.hypot(b.x + b.w / 2 - nc.x, b.y + b.h / 2 - nc.y); })[0];
      var tip0 = { x: clampv(nc.x, tgt.x, tgt.x + tgt.w), y: clampv(nc.y, tgt.y, tgt.y + tgt.h) };
      if (nt.side !== "far" && !(tip0.x === nc.x && tip0.y === nc.y)) {
        var from = { x: clampv(tip0.x, nr.x, nr.x + nr.w), y: clampv(tip0.y, nr.y, nr.y + nr.h) }, dx = tip0.x - from.x, dy = tip0.y - from.y, len = Math.hypot(dx, dy);
        if (len > 22) { var ux = dx / len, uy = dy / len; g += '<path class="' + cls + '" pathLength="1" d="' + gdRoughArrow({ x: from.x + ux * 8, y: from.y + uy * 8 }, { x: tip0.x - ux * 8, y: tip0.y - uy * 8 }, 300 + nt.si * 13) + '" stroke="' + GD_COL[nt.sp.boxes[0].col] + '" stroke-width="3.2" ' + dl(n++) + "/>"; }
      }
    });
    svgEl.innerHTML = g;
    notes.forEach(function (nt) {
      var d = doc.createElement("div");
      d.className = "gd-note" + (anim ? " gd-pop" : ""); d.dataset.c = nt.sp.boxes[0].col; d.dataset.k = nt.sp.key; d.textContent = nt.sp.note;
      d.style.maxWidth = Math.ceil(nt.nr.w - 18) + 3 + "px"; d.style.left = gdF1(nt.nr.x) + "px"; d.style.top = gdF1(nt.nr.y) + "px";
      d.style.setProperty("--rot", ((nt.si % 3) - 1) * 1.6 + "deg"); d.style.setProperty("--d", (anim ? .12 * (n++) : 0).toFixed(2) + "s");
      layer.appendChild(d);
    });
  }

  // ---------- gate + load ----------
  function gateHTML() {
    var G = T().gate, admin = !!(Flags && Flags.isAdmin());
    return '<section class="feed-gate glass" role="region" aria-labelledby="fgTitle"><p class="fg-eye"><i aria-hidden="true"></i>' + esc(G.eyebrow) + '</p><h2 id="fgTitle">' + esc(G.title) + '</h2><p class="fg-body">' + esc(G.body) + '</p><p class="fg-how">' + esc(G.how) + '</p>' +
      '<div class="fg-acts"><button type="button" class="fg-on" data-fg="' + (admin ? "enable" : "sync") + '">' + esc(admin ? G.enable : G.openSync) + '</button><a class="fg-back" href="/">' + esc(G.back) + "</a></div></section>";
  }
  function showGate() {
    st.gate = "gated"; body.classList.add("feed-gated"); body.removeAttribute("data-gate");
    if (dk.el) { dk.el.remove(); dk.el = null; dk.sig = ""; }
    var v = $("#view"); if (v) v.innerHTML = gateHTML();
    paintHeader();
  }
  doc.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".feed-gate .fg-on"); if (!b) return;
    if (b.dataset.fg === "enable" && Flags && Flags.isAdmin()) { Flags.setMaster(true); Flags.setFlag(FLAG, true); } else openSync();
  });
  function fetchText(url) { return fetch(url, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); }); }
  async function load() {
    st.gate = "open"; body.classList.remove("feed-gated"); body.removeAttribute("data-gate");
    paintHeader(); render();
    if (st.loading) return; st.loading = true;
    var res = await Promise.allSettled(SOURCES.map(function (s) { return fetchText(DATA[s]); }));
    var d = {}; st.fails = [];
    SOURCES.forEach(function (s, i) { if (res[i].status === "fulfilled") d[s] = parseJSONL(res[i].value); else { d[s] = []; st.fails.push(SRC_LABEL[s]); } });
    if (RECAP) {
      await loadRecap(d);
      return;
    }
    st.items = normalizeAll(d); st.by = {}; st.items.forEach(function (it) { st.by[it.key] = it; });
    st.pcts = percentiles(st.items); st.now = Date.now(); st.loaded = true; st.M = readAllMarks(store);
    paintHeader(); render();
    ahStart();
    var h = parseHash(location.hash); if (h && st.by[h.key]) { md.seeded = Back.seed(/^#p=/); openDetail(h.key, true); } // a deep link: the bare view goes behind it, so Back returns to the carousel
    // auto-open at most once across the site: the shared flag, this view's own key, or another section's older key all count as seen
    var seen = false; try { seen = [GUIDE_KEY, GUIDE_SITE_KEY, "openpick-x-guide", "openpick-news-guide"].some(function (k) { return store.getItem(k) === "1"; }); } catch (e) { seen = true; }
    if (!seen && !h) setTimeout(function () { if (!st.openKey && !hd.open && !sh.open && !fd.open) gdOpen(); }, 1100);
  }
  async function loadRecap(d) {
    st.recapErr = "";
    var date = parseRecapDate(location.pathname, location.search);
    if (!date) {
      try {
        var tree = await fetch(RECAP_TREE, { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : []; });
        var newest = newestRecapDate(tree);
        if (newest) { location.replace("/recap/" + newest + "/" + location.search + location.hash); return; }
      } catch (e) { /* listing failed: fall through to the short message */ }
      st.items = []; st.by = {}; st.loaded = true; st.recapErr = "none"; st.loading = false;
      paintHeader(); applyLang(); render();
      return;
    }
    st.recapDate = date;
    var man = null;
    try {
      var mr = await fetch(recapManifestUrl(date), { cache: "no-cache" });
      if (mr.status === 404) { st.recapErr = "missing"; }
      else if (!mr.ok) { st.recapErr = "missing"; }
      else { man = parseRecapManifest(await mr.json()); if (!man) st.recapErr = "missing"; }
    } catch (e) { st.recapErr = "missing"; }
    if (st.recapErr) {
      st.items = []; st.by = {}; st.loaded = true; st.loading = false;
      paintHeader(); applyLang(); render();
      return;
    }
    var all = normalizeAll(d || {});
    st.items = recapPick(all, man); st.by = {}; st.items.forEach(function (it) { st.by[it.key] = it; });
    st.pcts = percentiles(st.items); st.now = Date.now(); st.loaded = true; st.M = readAllMarks(store); st.loading = false;
    paintHeader(); applyLang(); render();
    var h = parseHash(location.hash); if (h && st.by[h.key]) { md.seeded = Back.seed(/^#p=/); openDetail(h.key, true); }
  }
  function decide() {
    if (RECAP) { if (st.gate !== "open") load(); return; }
    if (allowed(Flags)) { if (st.gate !== "open") load(); }
    else if (st.gate === "open") location.reload();
    else if (st.gate !== "gated") showGate();
    else { var b = $(".feed-gate .fg-on"), G = T().gate, admin = !!(Flags && Flags.isAdmin()); if (b && b.dataset.fg !== (admin ? "enable" : "sync")) { b.dataset.fg = admin ? "enable" : "sync"; b.textContent = admin ? G.enable : G.openSync; } }
  }

  // ---------- boot ----------
  // NB-623: a reload (browser refresh, pull-down refresh, update reload) starts again at #1: a #p= detail left open is closed.
  // A freshly opened share link is a "navigate", not a reload, and still opens its item; Back / Forward keep the URL.
  (function () {
    var reload = false;
    try { var n = root.performance && performance.getEntriesByType && performance.getEntriesByType("navigation")[0]; reload = n && n.type ? n.type === "reload" : !!(performance.navigation && performance.navigation.type === 1); } catch (e) { reload = false; }
    if (reload && parseHash(location.hash)) { try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) { /* ignore */ } }
  })();
  if (Flags) { Flags.init(); Flags.subscribe(function () { paintHeader(); decide(); }); }
  applyLang();
  try { history.scrollRestoration = "manual"; } catch (e) { /* ignore */ }
  (function auth() {
    var q = new URLSearchParams(location.search), failed = q.get("error_description") || q.get("error"), codeBack = q.has("code");
    if (failed) { hd.msg = SyncUI ? SyncUI.T(LANG).syLoginFail : ""; hd.kind = "warn"; ["error", "error_description", "error_code"].forEach(function (k) { q.delete(k); }); history.replaceState(history.state, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash); setTimeout(openSync, 600); }
    if (codeBack || failed) { try { var h = sessionStorage.getItem(RET_KEY); sessionStorage.removeItem(RET_KEY); if (h && !location.hash && parseHash(h)) history.replaceState(history.state, "", location.pathname + location.search + h); } catch (e) { /* ignore */ } }
    if (codeBack) sy.welcome = true;
    var has = false; try { has = !!store.getItem(SB_AUTH_KEY); } catch (e) { has = false; }
    if (!has && !codeBack) { if (Flags) Flags.setAdmin(false); return; }
    ahHold = true; // auto-hide of Built / Papers waits for the session and its first sync
    ensureClient().then(function (c) { return c.auth.getSession(); }).then(function (r) {
      if (codeBack) { var u = new URLSearchParams(location.search); u.delete("code"); history.replaceState(history.state, "", location.pathname + (u.toString() ? "?" + u : "") + location.hash); }
      var user = r && r.data && r.data.session && r.data.session.user; if (user) onSession(user); else ahRelease(); // stored session gone
    }).catch(function () { setStatus(navigator.onLine === false ? "offline" : "error"); });
  })();
  decide();
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { moveLangPill(); refit(); dockLayout(); });
  root.addEventListener("load", function () { refit(); });
  if (root.visualViewport) root.visualViewport.addEventListener("resize", function () { refit(); });
  if (doc.fonts && doc.fonts.addEventListener) doc.fonts.addEventListener("loadingdone", function () { fitSlide(); });
  core._st = st; core._ui = ui; core.openDetail = openDetail; core.closeDetail = closeDetail; core.openShare = openShare; core.gdOpen = gdOpen; core._car = car; core.carStep = carStep; core.setPaused = setPaused;
  return core;
});
