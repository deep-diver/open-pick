/* open-pick News: traction-proportional heatmap wall (/news/ only, behind the newsFeed preview flag).
 * Official AI news (labs, companies, products, research) and takes from well-known AI people, laid out as a wall whose
 * tile areas follow each post's traction (likes + 2 x bookmarks, softened), so the biggest story of the day is the
 * biggest tile. app.js keeps the header chrome (language, sync / sign-in, preview gate, countdown, guide engine) and hands
 * the #view area to this file through window.OpenPickNewsWall.mount(api) / render().
 * The pure layout helpers (weights, squarified treemap, phone bento, heat tiers, filters, search, compact numbers) are
 * exported for node unit tests (x/tests/news.test.js). */
(function (root, factory) {
  var core = factory(root);
  if (typeof module === "object" && module.exports) module.exports = core;
  else root.OpenPickNewsWall = core;
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";

  // ======================================================================
  // pure helpers
  // ======================================================================
  var THEMES = ["모델·제품 발표", "연구·벤치마크", "연구자 의견·논쟁", "업계 동향"];
  var THEME_ACC = { "모델·제품 발표": "#8f98ff", "연구·벤치마크": "#34f5c5", "연구자 의견·논쟁": "#ff5fa2", "업계 동향": "#7cc8ff", "툴·리소스 모음": "#ffbd4a" };

  function exact(v) { var n = Number(v || 0); return (isFinite(n) ? n : 0).toLocaleString("en-US"); }
  // same rules as app.js (NB-595): < 1000 exact; K / M / B with one decimal, ".0" trimmed; promotes on rounding
  function fmtCompact(v) {
    var n = Number(v || 0);
    if (!isFinite(n)) n = 0;
    var sign = n < 0 ? "-" : "", a = Math.abs(n);
    if (Math.round(a) < 1000) return sign + String(Math.round(a));
    var one = function (x) { var r = Math.round(x * 10) / 10; return r % 1 === 0 ? String(r) : r.toFixed(1); };
    var units = [[1e3, "K", 1e6], [1e6, "M", 1e9], [1e9, "B", Infinity]];
    for (var i = 0; i < units.length; i++) {
      var div = units[i][0], suf = units[i][1], next = units[i][2];
      if (a < next || next === Infinity) {
        var r = Math.round((a / div) * 10) / 10;
        if (r < 1000 || next === Infinity) return sign + one(a / div) + suf;
        a = r * div;
      }
    }
    return sign + String(a);
  }
  function exactTitle(v) { return fmtCompact(v) !== exact(v) ? ' title="' + exact(v) + '"' : ""; }

  function metricsOf(p) { var m = (p && p.metrics) || {}; return { likes: +m.likes || 0, bookmarks: +m.bookmarks || 0, reposts: +m.reposts || 0, replies: +m.replies || 0, quotes: +m.quotes || 0 }; }
  // raw traction: likes + 2 x bookmarks (a bookmark is a stronger "I want this later" signal)
  function traction(p) { var m = metricsOf(p); return Math.max(1, m.likes + m.bookmarks * 2); }
  // tile weights: power-softened traction, clamped so the smallest tile is at least 1/maxRatio of the biggest
  function tileWeights(list, o) {
    o = o || {};
    var pw = o.power == null ? 0.55 : o.power, ratio = o.maxRatio == null ? 10 : o.maxRatio;
    var raw = list.map(function (p) { return Math.pow(traction(p), pw); });
    var mx = raw.length ? Math.max.apply(null, raw) : 1, floor = mx / Math.max(1, ratio);
    return raw.map(function (w) { return Math.max(w, floor); });
  }

  // squarified treemap (Bruls et al.): rectangles for values, in the given order, filling x/y/w/h exactly
  function squarify(values, rect) {
    var out = [], n = values.length;
    if (!n) return out;
    var x = rect.x || 0, y = rect.y || 0, w = rect.w, h = rect.h;
    var total = values.reduce(function (s, v) { return s + Math.max(0, v); }, 0) || 1;
    var scale = (w * h) / total;
    var areas = values.map(function (v) { return Math.max(0, v) * scale; });
    function worst(row, side) {
      var s = 0, mx = -Infinity, mn = Infinity;
      for (var k = 0; k < row.length; k++) { s += row[k]; if (row[k] > mx) mx = row[k]; if (row[k] < mn) mn = row[k]; }
      if (!s || !mn) return Infinity;
      var s2 = s * s, side2 = side * side;
      return Math.max((side2 * mx) / s2, s2 / (side2 * mn));
    }
    var i = 0;
    while (i < n) {
      var side = Math.min(w, h), row = [areas[i]], j = i + 1;
      while (j < n) {
        var nr = row.concat(areas[j]);
        if (worst(nr, side) <= worst(row, side)) { row = nr; j++; } else break;
      }
      var s = row.reduce(function (a, b) { return a + b; }, 0), k2;
      var last = j >= n;
      if (w >= h) { // a column on the left
        var cw = last ? w : s / h, yy = y;
        for (k2 = 0; k2 < row.length; k2++) { var hh = k2 === row.length - 1 ? y + h - yy : row[k2] / cw; out.push({ x: x, y: yy, w: cw, h: hh }); yy += hh; }
        x += cw; w -= cw;
      } else { // a row on top
        var rh = last ? h : s / w, xx = x;
        for (k2 = 0; k2 < row.length; k2++) { var ww = k2 === row.length - 1 ? x + w - xx : row[k2] / rh; out.push({ x: xx, y: y, w: ww, h: rh }); xx += ww; }
        y += rh; h -= rh;
      }
      i = j;
    }
    return out;
  }

  // wall layout for a width: tries softer clamps and taller walls until every tile is at least minW x minH
  function layoutWall(list, width, o) {
    o = o || {};
    var minW = o.minW || 180, minH = o.minH || 128;
    var hMin = o.hMin || Math.max(420, Math.round(width * 0.5)), hMax = o.hMax || Math.round(width * 2.6), step = o.step || 24;
    var ratios = o.ratios || [10, 8, 6, 5, 4, 3];
    var best = null;
    if (!list.length) return { height: 0, rects: [], ratio: 0, ok: true };
    for (var r = 0; r < ratios.length; r++) {
      var ws = tileWeights(list, { power: o.power, maxRatio: ratios[r] });
      for (var H = hMin; H <= hMax; H += step) {
        var rects = squarify(ws, { x: 0, y: 0, w: width, h: H });
        var mw = Infinity, mh = Infinity;
        rects.forEach(function (q) { if (q.w < mw) mw = q.w; if (q.h < mh) mh = q.h; });
        var res = { height: H, rects: rects, ratio: ratios[r], ok: mw >= minW && mh >= minH, minSide: Math.min(mw / minW, mh / minH) };
        if (res.ok) return res;
        if (!best || res.minSide > best.minSide) best = res;
      }
    }
    return best;
  }

  // heat tiers by traction rank: hot = top 20% (at least 1), mid = next 40%, quiet = the rest; heat 1 (top) .. 0 (last)
  function heatTiers(list) {
    var ord = list.slice().sort(function (a, b) { return traction(b) - traction(a); });
    var n = ord.length, hot = Math.max(1, Math.round(n * 0.2)), mid = Math.max(hot, Math.round(n * 0.6)), out = {};
    ord.forEach(function (p, i) { out[p.id] = { rank: i + 1, tier: i < hot ? "hot" : i < mid ? "mid" : "quiet", heat: n > 1 ? 1 - i / (n - 1) : 1 }; });
    return out;
  }

  // tile size class from its pixel box (decides how much text it carries)
  function sizeClass(w, h) {
    if (w >= 440 && h >= 300) return "xl";
    if (w >= 300 && h >= 210) return "l";
    if (w >= 220 && h >= 150) return "m";
    return "s";
  }

  // phone bento: 2 columns, hot tiles full width; 1-column tiles are paired with equal heights; a lone one goes full width.
  // Returns [{ id, c, r }] in display order with no holes (row-major flow, no dense packing needed).
  function bentoSpans(list, tiers, cols) {
    cols = cols || 2;
    var out = [], pend = null;
    function full(p, r) { out.push({ id: p.id, c: cols, r: r }); }
    list.forEach(function (p) {
      var t = (tiers[p.id] || {}).tier || "quiet";
      if (cols < 2) { full(p, t === "hot" ? 4 : t === "mid" ? 3 : 2); return; }
      if (t === "hot") { if (pend) { full(pend.p, 2); pend = null; } full(p, 4); return; }
      var r = t === "mid" ? 3 : 2;
      if (!pend) { pend = { p: p, r: r }; return; }
      var rr = Math.max(pend.r, r);
      out.push({ id: pend.p.id, c: 1, r: rr }); out.push({ id: p.id, c: 1, r: rr }); pend = null;
    });
    if (pend) full(pend.p, 2);
    return out;
  }

  function markOf(S, p) { return { liked: !!(S && S.liked && S.liked[p.id]), saved: !!(S && S.saved && S.saved[p.id]), hidden: !!(S && S.hidden && S.hidden[p.id]) }; }
  // theme: "" = all; mark: "" (default: hidden left out) | unseen | liked | saved | hidden
  function filterPosts(list, f, S) {
    f = f || {};
    return list.filter(function (p) {
      if (f.theme && p.theme !== f.theme) return false;
      var m = markOf(S, p);
      if (f.mark === "hidden") return m.hidden;
      if (m.hidden) return false;
      if (f.mark === "unseen") return !m.liked && !m.saved;
      if (f.mark === "liked") return m.liked;
      if (f.mark === "saved") return m.saved;
      return true;
    });
  }
  function themeCounts(list, S) {
    var c = { "": 0 };
    THEMES.forEach(function (t) { c[t] = 0; });
    list.forEach(function (p) { if (S && S.hidden && S.hidden[p.id]) return; c[""]++; if (p.theme in c) c[p.theme]++; else c[p.theme] = 1; });
    return c;
  }
  function postedMs(p) { return p && p.posted_at ? Date.parse(p.posted_at) || 0 : 0; }
  function sortPosts(list, mode) {
    var a = list.slice();
    if (mode === "new") a.sort(function (x, y) { return postedMs(y) - postedMs(x) || traction(y) - traction(x); });
    else a.sort(function (x, y) { return traction(y) - traction(x) || postedMs(y) - postedMs(x); });
    return a;
  }

  function searchTokens(q) { return String(q || "").toLowerCase().split(/\s+/).map(function (s) { return s.replace(/^@/, ""); }).filter(Boolean); }
  function hay(p) {
    return [p.title_ko, p.title_en, p.gist_ko, p.gist_en, p.why_ko, p.why_en, p.author_handle, p.author_name, p.theme, p.category,
      THEME_EN[p.theme] || "", (p.links || []).map(function (l) { return l.domain; }).join(" ")].join(" \u0001 ").toLowerCase();
  }
  var THEME_EN = { "모델·제품 발표": "launches", "연구·벤치마크": "research benchmarks", "연구자 의견·논쟁": "takes debates", "업계 동향": "industry", "툴·리소스 모음": "tools resources" };
  // every token must match somewhere; title / handle hits rank first, then traction
  function searchNews(list, q) {
    var toks = searchTokens(q);
    if (!toks.length) return [];
    return list.map(function (p) {
      var h = hay(p), head = [p.title_ko, p.title_en, p.author_handle, p.author_name].join(" ").toLowerCase(), s = 0;
      for (var i = 0; i < toks.length; i++) { if (h.indexOf(toks[i]) < 0) return null; s += head.indexOf(toks[i]) >= 0 ? 10 : 1; }
      return { p: p, s: s };
    }).filter(Boolean).sort(function (a, b) { return b.s - a.s || traction(b.p) - traction(a.p); }).map(function (x) { return x.p; });
  }

  var core = { THEMES: THEMES, THEME_ACC: THEME_ACC, exact: exact, fmtCompact: fmtCompact, exactTitle: exactTitle, metricsOf: metricsOf,
    traction: traction, tileWeights: tileWeights, squarify: squarify, layoutWall: layoutWall, heatTiers: heatTiers, sizeClass: sizeClass,
    bentoSpans: bentoSpans, filterPosts: filterPosts, themeCounts: themeCounts, sortPosts: sortPosts, searchTokens: searchTokens, searchNews: searchNews };
  if (typeof document === "undefined" || !root || !root.document) return core;

  // ======================================================================
  // browser
  // ======================================================================
  var I18N = {
    ko: {
      all: "전체", themes: { "모델·제품 발표": "모델·제품 발표", "연구·벤치마크": "연구·벤치마크", "연구자 의견·논쟁": "연구자 의견·논쟁", "업계 동향": "업계 동향", "툴·리소스 모음": "툴·리소스" },
      sortL: "정렬", sortHeat: "반응 비례", sortNew: "최신순", markL: "표시", marks: { "": "전체", unseen: "안 본 것", liked: "관심", saved: "북마크", hidden: "숨김" },
      legend: "타일 크기 = 반응 (좋아요 + 북마크×2)", hot: "HOT", mid: "MID", quiet: "QUIET",
      empty: "조건에 맞는 소식이 없어.", emptyReset: "필터 초기화",
      likes: "좋아요", bookmarks: "북마크", reposts: "리포스트", replies: "답글",
      why: "왜 중요해", orig: "원문 보기", xOpen: "X 원문", share: "공유", copied: "링크를 복사했어", close: "닫기", prev: "이전 소식", next: "다음 소식",
      like: "관심", save: "북마크", hide: "숨김", unhide: "숨김 해제", liked: "관심 표시했어", saved: "북마크했어", hiddenT: "숨겼어", undo: "되돌리기",
      find: "News 검색", findPh: "제목, @계정, 주제로 검색", findHint: "↑↓ 이동 · Enter 열기 · Esc 닫기", noRes: "검색 결과가 없어", kbd: "/",
      rank: function (n) { return "#" + n; }, video: "영상", gen: "AI 일러스트",
      guide: {
        wall: "타일이 클수록 반응이 큰 소식이야. 누르면 원문·영상·요약이 열려",
        themes: "발표 / 연구 / 의견·논쟁 / 업계 동향으로 골라 봐",
        controls: "반응 비례 ↔ 최신순, 안 본 것·관심·북마크만 보기",
        find: "검색은 여기 (키보드 /)",
        sync: "로그인과 프리뷰 설정은 여기. News 표시는 이 기기에 저장돼",
        lang: "한국어 / English 전환"
      }
    },
    en: {
      all: "All", themes: { "모델·제품 발표": "Launches", "연구·벤치마크": "Research", "연구자 의견·논쟁": "Takes & debates", "업계 동향": "Industry", "툴·리소스 모음": "Tools" },
      sortL: "Sort", sortHeat: "By traction", sortNew: "Newest", markL: "Show", marks: { "": "All", unseen: "Unseen", liked: "Liked", saved: "Saved", hidden: "Hidden" },
      legend: "Tile size = traction (likes + 2× bookmarks)", hot: "HOT", mid: "MID", quiet: "QUIET",
      empty: "No stories match.", emptyReset: "Reset filters",
      likes: "Likes", bookmarks: "Bookmarks", reposts: "Reposts", replies: "Replies",
      why: "Why it matters", orig: "Original post", xOpen: "Open on X", share: "Share", copied: "Link copied", close: "Close", prev: "Previous story", next: "Next story",
      like: "Like", save: "Save", hide: "Hide", unhide: "Unhide", liked: "Liked", saved: "Saved", hiddenT: "Hidden", undo: "Undo",
      find: "Search News", findPh: "Search titles, @accounts, topics", findHint: "↑↓ move · Enter open · Esc close", noRes: "No results", kbd: "/",
      rank: function (n) { return "#" + n; }, video: "Video", gen: "AI illustration",
      guide: {
        wall: "Bigger tile = more traction. Tap one for the post, media and summary",
        themes: "Pick launches, research, takes or industry",
        controls: "Traction ↔ newest, or only unseen / liked / saved",
        find: "Search lives here (press /)",
        sync: "Sign-in and preview settings. News marks stay on this device",
        lang: "Switch Korean / English"
      }
    }
  };

  var api = null, mounted = false;
  var st = { theme: "", sort: "heat", mark: "", openId: "", pushed: false, lastFocus: null, list: [], tiers: {}, raf: 0, gi: 0 };
  var sr = { open: false, q: "", sel: 0, res: [] };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function LANG() { return api && api.lang() === "en" ? "en" : "ko"; }
  function T() { return I18N[LANG()]; }
  function cf(p, base) { return (LANG() === "en" && p[base + "_en"]) || p[base + "_ko"] || p[base + "_en"] || ""; }
  function posts() { return api ? api.posts() : []; }
  function byId(id) { var a = posts(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function S() { return api.S; }
  function themeLabel(th) { return T().themes[th] || th || ""; }
  function acc(p) { return THEME_ACC[p.theme] || "#8f98ff"; }
  function hf(path) { return api && api.hf ? api.hf(path) : ""; }

  var svg = function (d, cls) { return '<svg class="' + (cls || "nw-ic") + '" viewBox="0 0 24 24" aria-hidden="true">' + d + "</svg>"; };
  var IC = {
    heart: svg('<path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.6 4.5 7.1 4.5c2 0 3.5 1.1 4.9 2.9 1.4-1.8 2.9-2.9 4.9-2.9 3.5 0 5.7 3.5 4.4 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"/>'),
    bm: svg('<path d="M6.5 3.5h11a1 1 0 0 1 1 1v16l-6.5-4.2-6.5 4.2v-16a1 1 0 0 1 1-1z"/>'),
    rp: svg('<path d="M7 7h10l-2.5-2.5M17 17H7l2.5 2.5M4 12V9.5A2.5 2.5 0 0 1 6.5 7M20 12v2.5A2.5 2.5 0 0 1 17.5 17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>'),
    reply: svg('<path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/>'),
    hide: svg('<path d="M3 3l18 18M10.6 6.1A9.9 9.9 0 0 1 12 6c5 0 8.5 4.2 9.5 6-.4.8-1.3 2.1-2.6 3.3M6.4 7.6C4.6 8.9 3.1 10.7 2.5 12c1 1.8 4.5 6 9.5 6 1.5 0 2.9-.4 4.1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
    prev: svg('<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    next: svg('<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    ext: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    share: svg('<path d="M12 15V4M8 8l4-4 4 4M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    search: svg('<circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4.3-4.3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
    play: svg('<path d="M8 5.5v13l11-6.5z"/>'),
    flame: svg('<path d="M12 2.5c.6 3.2 4.8 5.4 4.8 10.2A4.8 4.8 0 0 1 12 17.5a4.8 4.8 0 0 1-4.8-4.8c0-2 1-3.3 2-4.4.2 1.6 1 2.6 2 3-.6-3 .2-6.2.8-8.8z"/>')
  };

  function metricHTML(icon, v, cls) { return '<span class="' + (cls || "nw-mt") + '"' + exactTitle(v) + ">" + icon + "<b>" + fmtCompact(v) + "</b></span>"; }
  function visualOf(p) { try { return api && api.visual ? api.visual(p) : null; } catch (e) { return null; } }
  function bgSrc(p) { var v = visualOf(p); if (!v) return null; return v.kind === "image" ? { src: v.src, fb: v.fb, video: false, gen: !!v.gen } : v.poster ? { src: v.poster, fb: v.pfb, video: true } : null; }
  function timeOf(p) { try { return api && api.kst ? api.kst(p) : p.posted_at_kst || ""; } catch (e) { return p.posted_at_kst || ""; } }
  function ago(p) {
    var t = postedMs(p); if (!t) return "";
    var h = Math.max(0, Math.round((Date.now() - t) / 3600e3));
    if (LANG() === "ko") return h < 1 ? "방금" : h < 24 ? h + "시간 전" : Math.round(h / 24) + "일 전";
    return h < 1 ? "just now" : h < 24 ? h + "h ago" : Math.round(h / 24) + "d ago";
  }

  // ---------- state ----------
  function loadUi() {
    var s = S(), u = (s && s.nw) || {};
    st.theme = THEMES.indexOf(u.theme) >= 0 ? u.theme : "";
    st.sort = u.sort === "new" ? "new" : "heat";
    st.mark = ["", "unseen", "liked", "saved", "hidden"].indexOf(u.mark) >= 0 ? u.mark : "";
  }
  function saveUi() { var s = S(); s.nw = { theme: st.theme, sort: st.sort, mark: st.mark }; api.persist(); }

  // ---------- render ----------
  function controlsHTML(all) {
    var t = T(), c = themeCounts(all, S());
    var pills = ['<button type="button" class="nw-th' + (st.theme ? "" : " on") + '" data-nw-theme="" aria-pressed="' + !st.theme + '">' + esc(t.all) + "<i>" + c[""] + "</i></button>"]
      .concat(THEMES.map(function (th) {
        var on = st.theme === th;
        return '<button type="button" class="nw-th' + (on ? " on" : "") + '" data-nw-theme="' + esc(th) + '" aria-pressed="' + on + '" style="--tacc:' + THEME_ACC[th] + '"><span class="nw-dot" aria-hidden="true"></span>' + esc(t.themes[th]) + "<i>" + (c[th] || 0) + "</i></button>";
      })).join("");
    var seg = function (label, key, items, cur) {
      return '<div class="nw-seg" role="group" aria-label="' + esc(label) + '">' + items.map(function (it) { var on = it[0] === cur; return '<button type="button" data-nw-' + key + '="' + it[0] + '" class="' + (on ? "on" : "") + '" aria-pressed="' + on + '">' + esc(it[1]) + "</button>"; }).join("") + "</div>";
    };
    var sv = all.filter(function (p) { return !(S().hidden || {})[p.id]; }).map(traction);
    var mx = sv.length ? Math.max.apply(null, sv) : 0, mn = sv.length ? Math.min.apply(null, sv) : 0;
    return '<section class="nw-bar" id="nwBar" aria-label="News filters">' +
      '<div class="nw-themes" id="nwThemes" role="group">' + pills + "</div>" +
      '<div class="nw-ctl" id="nwCtl">' + seg(t.sortL, "sort", [["heat", t.sortHeat], ["new", t.sortNew]], st.sort) +
        seg(t.markL, "mark", [["", t.marks[""]], ["unseen", t.marks.unseen], ["liked", t.marks.liked], ["saved", t.marks.saved], ["hidden", t.marks.hidden]], st.mark) + "</div>" +
      '<div class="nw-legend" aria-hidden="true"><span class="nw-lg-t">' + esc(t.legend) + '</span><span class="nw-lg-scale"><em' + exactTitle(mn) + ">" + fmtCompact(mn) + '</em><span class="nw-lg-bar"></span><em' + exactTitle(mx) + ">" + fmtCompact(mx) + '</em></span><span class="nw-lg-tiers"><b class="q">' + t.quiet + '</b><b class="m">' + t.mid + '</b><b class="h">' + t.hot + "</b></span></div>" +
      "</section>";
  }
  function tileInner(p, info, sz) {
    var t = T(), m = metricsOf(p), mk = markOf(S(), p), bg = bgSrc(p);
    var showBg = bg && (info.tier === "hot" || (info.tier === "mid" && (sz === "xl" || sz === "l")));
    var gist = sz === "xl" || sz === "l" || (sz === "m" && info.tier !== "quiet");
    return (showBg ? '<span class="nw-bg" aria-hidden="true"><img alt="" loading="lazy" decoding="async" src="' + esc(bg.src) + '"' + (bg.fb ? ' data-fb="' + esc(bg.fb) + '"' : "") + "></span>" : "") +
      '<span class="nw-tt">' +
        '<span class="nw-src"><b>@' + esc(p.author_handle || "") + "</b>" + (sz !== "s" ? '<span class="nw-ago">' + esc(ago(p)) + "</span>" : "") + "</span>" +
        (info.tier === "hot" ? '<span class="nw-rank">' + IC.flame + esc(t.rank(info.rank)) + "</span>" : "") +
      "</span>" +
      '<span class="nw-pill" style="--tacc:' + acc(p) + '">' + esc(themeLabel(p.theme)) + "</span>" +
      '<span class="nw-h">' + esc(cf(p, "title")) + "</span>" +
      (gist ? '<span class="nw-g">' + esc(cf(p, "gist")) + "</span>" : "") +
      '<span class="nw-ft">' +
        '<span class="nw-ms">' + metricHTML(IC.heart, m.likes) + metricHTML(IC.bm, m.bookmarks) + (sz === "xl" || sz === "l" ? metricHTML(IC.rp, m.reposts) : "") + "</span>" +
        '<span class="nw-flags">' + (bg && bg.video && sz !== "s" ? '<span class="nw-vid" title="' + esc(t.video) + '">' + IC.play + "</span>" : "") + (mk.liked ? '<span class="nw-fl l">' + IC.heart + "</span>" : "") + (mk.saved ? '<span class="nw-fl s">' + IC.bm + "</span>" : "") + "</span>" +
      "</span>" +
      '<span class="nw-heatbar" aria-hidden="true"><i style="width:' + Math.max(4, Math.round(info.share * 100)) + '%"></i></span>';
  }
  function render() {
    if (!api) return;
    var view = $("#view"); if (!view) return;
    document.body.classList.add("nw-on");
    var all = posts();
    var vis = sortPosts(filterPosts(all, { theme: st.theme, mark: st.mark }, S()), st.sort);
    st.list = vis;
    st.tiers = heatTiers(all.filter(function (p) { return !(S().hidden || {})[p.id] || st.mark === "hidden"; }));
    view.innerHTML = controlsHTML(all) + (vis.length
      ? '<section class="nw-wall" id="nwWall" aria-label="News heatmap"></section>'
      : '<div class="nw-empty glass"><p>' + esc(T().empty) + '</p><button type="button" data-nw-reset>' + esc(T().emptyReset) + "</button></div>");
    layout();
    paintFind();
    if (st.openId && !$("#nwModal")) openDetail(st.openId, true);
  }
  function layout() {
    var wall = $("#nwWall"); if (!wall) return;
    var list = st.list, W = Math.floor(wall.clientWidth);
    if (!W || !list.length) return;
    var maxT = Math.max.apply(null, list.map(traction));
    var info = function (p) { var i = st.tiers[p.id] || { rank: 0, tier: "quiet", heat: 0 }; return { rank: i.rank, tier: i.tier, heat: i.heat, share: traction(p) / maxT }; };
    var html = "", G = W >= 1000 ? 10 : 8;
    if (W >= 600) {
      var wide = W >= 1000;
      // prefer a wall that reads in about one screen (desktop <= 0.72 x width, Fold <= 1.6 x width); taller only when it must be
      var lo = { minW: (wide ? 200 : 158) + G, minH: (wide ? 136 : 118) + G, hMin: Math.round(W * (wide ? 0.42 : 0.9)), hMax: Math.round(W * (wide ? 0.72 : 1.6)) };
      var L = layoutWall(list, W + G, lo);
      if (!L.ok) { lo.hMax = Math.round(W * (wide ? 1.6 : 3.2)); L = layoutWall(list, W + G, lo); }
      wall.classList.remove("bento");
      wall.style.height = Math.round(L.height - G) + "px";
      list.forEach(function (p, i) {
        var q = L.rects[i], x = Math.round(q.x), y = Math.round(q.y), w = Math.round(q.x + q.w) - x - G, h = Math.round(q.y + q.h) - y - G, inf = info(p), sz = sizeClass(w, h);
        html += '<button type="button" class="nw-tile t-' + inf.tier + " sz-" + sz + '" data-nw-id="' + p.id + '" style="left:' + x + "px;top:" + y + "px;width:" + w + "px;height:" + h + "px;--heat:" + inf.heat.toFixed(3) + ";--tacc:" + acc(p) + '" aria-label="' + esc("@" + p.author_handle + " · " + cf(p, "title")) + '">' + tileInner(p, inf, sz) + "</button>";
      });
    } else {
      var cols = W >= 340 ? 2 : 1, spans = bentoSpans(list, st.tiers, cols), colW = (W - G * (cols - 1)) / cols;
      wall.classList.add("bento");
      wall.style.height = "";
      wall.style.setProperty("--cols", cols);
      spans.forEach(function (s) {
        var p = byId(s.id), inf = info(p), w = s.c === cols ? W : colW, h = s.r * 64 + (s.r - 1) * G, sz = sizeClass(w, h);
        if (s.c === cols && inf.tier !== "hot" && sz === "s") sz = "m";
        html += '<button type="button" class="nw-tile t-' + inf.tier + " sz-" + sz + '" data-nw-id="' + p.id + '" style="grid-column:span ' + s.c + ";grid-row:span " + s.r + ";--heat:" + inf.heat.toFixed(3) + ";--tacc:" + acc(p) + '" aria-label="' + esc("@" + p.author_handle + " · " + cf(p, "title")) + '">' + tileInner(p, inf, sz) + "</button>";
      });
    }
    wall.innerHTML = html;
    fitTiles(wall);
  }
  // never clip: drop the gist, then headline lines, then step the headline down until every tile's content fits
  function fitTiles(wall) {
    wall.querySelectorAll(".nw-tile").forEach(function (el) {
      var fits = function () { return el.scrollHeight <= el.clientHeight + 1; };
      if (fits()) return;
      var g = el.querySelector(".nw-g"), h = el.querySelector(".nw-h"), ago_ = el.querySelector(".nw-ago");
      if (g) { var gl = parseInt(getComputedStyle(g).webkitLineClamp, 10) || 2; while (!fits() && gl > 1) { gl--; g.style.webkitLineClamp = gl; } if (!fits()) g.remove(); }
      if (!fits() && ago_) ago_.remove();
      if (!fits() && h) { var hl = parseInt(getComputedStyle(h).webkitLineClamp, 10) || 3; while (!fits() && hl > 2) { hl--; h.style.webkitLineClamp = hl; } }
      if (!fits() && h) { var fs = parseFloat(getComputedStyle(h).fontSize); while (!fits() && fs > 13) { fs -= 1; h.style.fontSize = fs + "px"; } }
      if (!fits()) { var pill = el.querySelector(".nw-pill"); if (pill) pill.remove(); }
    });
  }
  function relayoutSoon() { if (st.raf) return; st.raf = requestAnimationFrame(function () { st.raf = 0; layout(); }); }

  // ---------- detail ----------
  function mediaHTML(p) {
    var ms = (p.media || []).filter(function (m) { return m && (m.hf_path || m.x_url); });
    if (!ms.length) return "";
    var m = ms[0], t = T();
    if (m.type === "video") {
      return '<div class="nw-dm"><video controls playsinline muted autoplay loop preload="metadata" src="' + esc(hf(m.hf_path) || m.x_url) + '" poster="' + esc(hf(m.poster_hf_path) || m.poster_x_url || "") + '"' + (m.x_url ? ' data-fb="' + esc(m.x_url) + '"' : "") + "></video></div>";
    }
    var imgs = ms.filter(function (x) { return x.type !== "video"; });
    var main = '<div class="nw-dm"><img alt="" decoding="async" src="' + esc(hf(imgs[0].hf_path) || imgs[0].x_url) + '"' + (imgs[0].x_url ? ' data-fb="' + esc(imgs[0].x_url) + '"' : "") + ">" + (imgs[0].type === "generated" ? '<span class="nw-gen">' + esc(t.gen) + "</span>" : "") + "</div>";
    var thumbs = imgs.length > 1 ? '<div class="nw-thumbs">' + imgs.slice(0, 8).map(function (x, i) { return '<button type="button" class="' + (i ? "" : "on") + '" data-nw-img="' + esc(hf(x.hf_path) || x.x_url) + '"><img alt="" loading="lazy" src="' + esc(hf(x.hf_path) || x.x_url) + '"></button>'; }).join("") + "</div>" : "";
    return main + thumbs;
  }
  function detailHTML(p) {
    var t = T(), m = metricsOf(p), mk = markOf(S(), p), i = st.list.indexOf(p), n = st.list.length;
    var info = st.tiers[p.id] || { tier: "quiet", rank: 0 };
    var text = (LANG() === "ko" ? p.text_ko : p.text_en) || p.text || "";
    var links = (p.links || []).slice(0, 4).map(function (l) { return '<a class="nw-lk" href="' + esc(l.url) + '" target="_blank" rel="noopener">' + IC.ext + "<b>" + esc(l.domain || "") + "</b>" + (l.title ? "<span>" + esc(l.title.length > 46 ? l.title.slice(0, 45) + "…" : l.title) + "</span>" : "") + "</a>"; }).join("");
    var media = mediaHTML(p);
    return '<div class="nw-scrim" data-nw-close></div>' +
      '<article class="nw-panel t-' + info.tier + (media ? "" : " no-media") + '" role="document" style="--tacc:' + acc(p) + '">' +
        '<header class="nw-dh"><span class="nw-dsrc"><b>@' + esc(p.author_handle || "") + "</b><span>" + esc(p.author_name || "") + "</span></span>" +
          '<span class="nw-dnav"><button type="button" class="nw-ib" data-nw-step="-1" aria-label="' + esc(t.prev) + '"' + (n < 2 ? " disabled" : "") + ">" + IC.prev + '</button><span class="nw-cnt">' + (i + 1) + " / " + n + '</span><button type="button" class="nw-ib" data-nw-step="1" aria-label="' + esc(t.next) + '"' + (n < 2 ? " disabled" : "") + ">" + IC.next + '</button><button type="button" class="nw-ib nw-x" data-nw-close aria-label="' + esc(t.close) + '">' + IC.x + "</button></span></header>" +
        '<div class="nw-db">' +
          (media ? '<div class="nw-dmedia">' + media + "</div>" : "") +
          '<div class="nw-dtext">' +
            '<p class="nw-dmeta"><span class="nw-pill" style="--tacc:' + acc(p) + '">' + esc(themeLabel(p.theme)) + "</span>" + (info.tier === "hot" ? '<span class="nw-rank">' + IC.flame + esc(t.rank(info.rank)) + "</span>" : "") + '<time datetime="' + esc(p.posted_at || "") + '">' + esc(timeOf(p)) + "</time></p>" +
            '<h2 id="nwTitle">' + esc(cf(p, "title")) + "</h2>" +
            '<p class="nw-dgist">' + esc(cf(p, "gist")) + "</p>" +
            (cf(p, "why") ? '<div class="nw-why"><h3>' + esc(t.why) + "</h3><p>" + esc(cf(p, "why")) + "</p></div>" : "") +
            '<div class="nw-dstats">' +
              '<span' + exactTitle(m.likes) + ">" + IC.heart + "<b>" + fmtCompact(m.likes) + "</b><em>" + esc(t.likes) + "</em></span>" +
              '<span' + exactTitle(m.bookmarks) + ">" + IC.bm + "<b>" + fmtCompact(m.bookmarks) + "</b><em>" + esc(t.bookmarks) + "</em></span>" +
              '<span' + exactTitle(m.reposts) + ">" + IC.rp + "<b>" + fmtCompact(m.reposts) + "</b><em>" + esc(t.reposts) + "</em></span>" +
            "</div>" +
            (links ? '<div class="nw-links">' + links + "</div>" : "") +
            (text ? '<details class="nw-orig"><summary>' + esc(t.orig) + "</summary><p>" + esc(text) + "</p></details>" : "") +
          "</div>" +
        "</div>" +
        '<footer class="nw-acts">' +
          '<button type="button" class="nw-act l' + (mk.liked ? " on" : "") + '" data-nw-mark="liked" aria-pressed="' + mk.liked + '">' + IC.heart + "<span>" + esc(t.like) + "</span></button>" +
          '<button type="button" class="nw-act s' + (mk.saved ? " on" : "") + '" data-nw-mark="saved" aria-pressed="' + mk.saved + '">' + IC.bm + "<span>" + esc(t.save) + "</span></button>" +
          '<button type="button" class="nw-act h' + (mk.hidden ? " on" : "") + '" data-nw-mark="hidden" aria-pressed="' + mk.hidden + '">' + IC.hide + "<span>" + esc(mk.hidden ? t.unhide : t.hide) + "</span></button>" +
          '<span class="nw-sp"></span>' +
          '<button type="button" class="nw-act" data-nw-share>' + IC.share + "<span>" + esc(t.share) + "</span></button>" +
          '<a class="nw-act x" href="' + esc(p.url || "") + '" target="_blank" rel="noopener">' + IC.ext + "<span>" + esc(t.xOpen) + "</span></a>" +
        "</footer>" +
      "</article>";
  }
  function openDetail(id, fromHash) {
    var p = byId(id); if (!p) return;
    if (st.list.indexOf(p) < 0) st.list = st.list.concat([p]);
    if (!st.openId || !$("#nwModal")) st.lastFocus = document.activeElement;
    st.openId = id;
    var s = S(); if (s.seen) { s.seen[id] = Date.now(); api.persist(); }
    var el = $("#nwModal");
    if (!el) {
      el = document.createElement("div");
      el.id = "nwModal"; el.className = "nw-modal";
      el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "nwTitle");
      document.body.appendChild(el);
      el.addEventListener("click", onModalClick);
      requestAnimationFrame(function () { el.classList.add("on"); });
    }
    el.innerHTML = detailHTML(p);
    document.documentElement.classList.add("nw-lock");
    if (!fromHash && location.hash !== "#n=" + id) { history.pushState({ nw: id }, "", location.pathname + location.search + "#n=" + id); st.pushed = true; }
    var f = el.querySelector(".nw-x"); if (f) f.focus({ preventScroll: true });
  }
  function closeDetail(fromHash) {
    var el = $("#nwModal");
    st.openId = "";
    if (el) { el.classList.remove("on"); el.querySelectorAll("video").forEach(function (v) { try { v.pause(); } catch (e) { /* ignore */ } }); setTimeout(function () { el.remove(); }, 200); }
    document.documentElement.classList.remove("nw-lock");
    if (!fromHash && /^#[np]=/.test(location.hash)) {
      if (st.pushed) { st.pushed = false; history.back(); }
      else history.replaceState(null, "", location.pathname + location.search);
    }
    var back = st.lastFocus; st.lastFocus = null;
    if (back && document.contains(back) && back.focus) back.focus({ preventScroll: true });
    relayoutSoon();
  }
  function step(d) {
    var n = st.list.length; if (n < 2 || !st.openId) return;
    var i = st.list.findIndex(function (p) { return p.id === st.openId; });
    var nx = st.list[(i + d + n) % n];
    st.openId = nx.id;
    history.replaceState(st.pushed ? { nw: nx.id } : null, "", location.pathname + location.search + "#n=" + nx.id);
    openDetail(nx.id, true);
  }
  function setMark(kind) {
    var p = byId(st.openId); if (!p) return;
    var s = S(); s[kind] = s[kind] || {};
    var on = !s[kind][p.id];
    if (on) s[kind][p.id] = Date.now(); else delete s[kind][p.id];
    api.persist();
    var t = T();
    if (on && api.toast) api.toast(kind === "liked" ? t.liked : kind === "saved" ? t.saved : t.hiddenT);
    openDetail(p.id, true);
    var y = window.scrollY; render(); window.scrollTo(0, y);
  }
  async function share() {
    var p = byId(st.openId); if (!p) return;
    var url = location.origin + "/news/#n=" + p.id, title = cf(p, "title");
    try { if (navigator.share && matchMedia("(pointer: coarse)").matches) { await navigator.share({ title: title, url: url }); return; } } catch (e) { return; }
    try { await navigator.clipboard.writeText(url); } catch (e) {
      var ta = document.createElement("textarea"); ta.value = url; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch (e2) { /* ignore */ } ta.remove();
    }
    if (api.toast) api.toast(T().copied);
  }
  function onModalClick(e) {
    var b = e.target.closest("[data-nw-close],[data-nw-step],[data-nw-mark],[data-nw-share],[data-nw-img]");
    if (!b) return;
    if (b.hasAttribute("data-nw-close")) return closeDetail();
    if (b.hasAttribute("data-nw-step")) return step(+b.getAttribute("data-nw-step"));
    if (b.hasAttribute("data-nw-mark")) return setMark(b.getAttribute("data-nw-mark"));
    if (b.hasAttribute("data-nw-share")) return share();
    if (b.hasAttribute("data-nw-img")) {
      var img = $("#nwModal .nw-dm img"); if (img) img.src = b.getAttribute("data-nw-img");
      document.querySelectorAll("#nwModal .nw-thumbs button").forEach(function (x) { x.classList.toggle("on", x === b); });
    }
  }

  // ---------- search ----------
  function paintFind() {
    var row = $("#nextUpdRow"), t = T();
    if (row && !$("#nwFind")) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "mk-findpill nw-findpill"; b.id = "nwFind";
      row.insertBefore(b, row.firstChild);
      b.addEventListener("click", function () { openSearch(); });
    }
    var fb = $("#nwFind");
    if (fb) { fb.innerHTML = IC.search + "<span>" + esc(t.find) + '</span><kbd>/</kbd>'; fb.setAttribute("aria-label", t.find); }
  }
  function openSearch() {
    if (sr.open || (api.blocked && api.blocked())) return;
    if (st.openId) closeDetail();
    sr.open = true; sr.sel = 0;
    var el = document.createElement("div");
    el.id = "nwSearch"; el.className = "nw-search"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", T().find);
    el.innerHTML = '<div class="nw-scrim" data-nw-sclose></div><section class="nw-spanel"><label class="nw-sbox">' + IC.search + '<input type="search" id="nwQ" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder="' + esc(T().findPh) + '"><button type="button" class="nw-ib" data-nw-sclose aria-label="' + esc(T().close) + '">' + IC.x + '</button></label><div class="nw-sres" id="nwRes"></div><p class="nw-shint">' + esc(T().findHint) + "</p></section>";
    document.body.appendChild(el);
    document.documentElement.classList.add("nw-lock");
    requestAnimationFrame(function () { el.classList.add("on"); });
    var inp = $("#nwQ"); inp.value = sr.q; inp.focus();
    inp.addEventListener("input", function () { sr.q = inp.value; sr.sel = 0; paintRes(); });
    el.addEventListener("click", function (e) {
      if (e.target.closest("[data-nw-sclose]")) return closeSearch();
      var r = e.target.closest("[data-nw-hit]"); if (r) { var id = r.getAttribute("data-nw-hit"); closeSearch(); openDetail(id); }
    });
    paintRes();
  }
  function closeSearch() {
    var el = $("#nwSearch"); sr.open = false;
    if (el) { el.classList.remove("on"); setTimeout(function () { el.remove(); }, 180); }
    if (!st.openId) document.documentElement.classList.remove("nw-lock");
    var fb = $("#nwFind"); if (fb) fb.focus({ preventScroll: true });
  }
  function hl(text, toks) {
    var s = esc(text);
    toks.forEach(function (tk) { if (tk.length < 1) return; var re = new RegExp("(" + esc(tk).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig"); s = s.replace(re, "<mark>$1</mark>"); });
    return s;
  }
  function paintRes() {
    var box = $("#nwRes"); if (!box) return;
    var toks = searchTokens(sr.q), all = posts();
    sr.res = toks.length ? searchNews(all, sr.q) : sortPosts(all, "heat").slice(0, 8);
    if (!sr.res.length) { box.innerHTML = '<p class="nw-snone">' + esc(T().noRes) + "</p>"; return; }
    box.innerHTML = sr.res.slice(0, 30).map(function (p, i) {
      var m = metricsOf(p);
      return '<button type="button" class="nw-hit' + (i === sr.sel ? " on" : "") + '" data-nw-hit="' + p.id + '" style="--tacc:' + acc(p) + '"><span class="nw-hh"><b>@' + hl(p.author_handle || "", toks) + '</b><span class="nw-pill" style="--tacc:' + acc(p) + '">' + esc(themeLabel(p.theme)) + "</span></span><span class=\"nw-ht\">" + hl(cf(p, "title"), toks) + '</span><span class="nw-hm">' + metricHTML(IC.heart, m.likes) + metricHTML(IC.bm, m.bookmarks) + "</span></button>";
    }).join("");
  }

  // ---------- events ----------
  function onViewClick(e) {
    var tile = e.target.closest("[data-nw-id]");
    if (tile) return openDetail(tile.getAttribute("data-nw-id"));
    var b = e.target.closest("[data-nw-theme],[data-nw-sort],[data-nw-mark],[data-nw-reset]");
    if (!b) return;
    if (b.hasAttribute("data-nw-theme")) st.theme = b.getAttribute("data-nw-theme");
    else if (b.hasAttribute("data-nw-sort")) st.sort = b.getAttribute("data-nw-sort");
    else if (b.hasAttribute("data-nw-mark")) st.mark = b.getAttribute("data-nw-mark");
    else { st.theme = ""; st.mark = ""; }
    saveUi();
    render();
    var again = b.hasAttribute("data-nw-theme") ? '[data-nw-theme="' + st.theme + '"]' : b.hasAttribute("data-nw-sort") ? '[data-nw-sort="' + st.sort + '"]' : b.hasAttribute("data-nw-mark") ? '#nwCtl [data-nw-mark="' + st.mark + '"]' : null;
    var f = again && $(again); if (f) f.focus({ preventScroll: true });
  }
  function onKey(e) {
    if (api.blocked && api.blocked()) return;
    if (sr.open) {
      if (e.key === "Escape") { e.preventDefault(); closeSearch(); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); var n = Math.min(30, sr.res.length); if (n) { sr.sel = (sr.sel + (e.key === "ArrowDown" ? 1 : -1) + n) % n; paintRes(); var on = $("#nwRes .nw-hit.on"); if (on) on.scrollIntoView({ block: "nearest" }); } }
      else if (e.key === "Enter") { var p = sr.res[sr.sel]; if (p) { e.preventDefault(); closeSearch(); openDetail(p.id); } }
      return;
    }
    if (st.openId) {
      if (e.key === "Escape") { e.preventDefault(); closeDetail(); }
      else if (e.key === "ArrowLeft" && !(e.target.closest && e.target.closest("video"))) { e.preventDefault(); step(-1); }
      else if (e.key === "ArrowRight" && !(e.target.closest && e.target.closest("video"))) { e.preventDefault(); step(1); }
      else if (e.key === "Tab") { var fs = Array.prototype.slice.call(document.querySelectorAll("#nwModal button:not([disabled]), #nwModal a[href], #nwModal summary, #nwModal video")); if (fs.length) { var i = fs.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); fs[fs.length - 1].focus(); } else if (!e.shiftKey && i === fs.length - 1) { e.preventDefault(); fs[0].focus(); } } }
      return;
    }
    if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable]")) return;
    if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); openSearch(); }
  }
  function readHash() {
    var m = location.hash.match(/^#[np]=(\d+)/);
    return m && byId(m[1]) ? m[1] : "";
  }
  function onHash() {
    var id = readHash();
    if (id && id !== st.openId) openDetail(id, true);
    else if (!id && st.openId) { st.pushed = false; closeDetail(true); }
  }

  // the "?" guide: app.js draws it; these are the wall's targets and notes
  function guideSpecs(o) {
    var G = T().guide, mk = o.mk, bx = o.bx, one = o.one;
    var tiles = Array.prototype.slice.call(document.querySelectorAll("#nwWall .nw-tile")).filter(function (el) { var r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight - 70; });
    var s = {
      wall: mk("wall", [bx(tiles[0] || null, "y", 6)], G.wall, { sides: ["inside", "right", "below"], mw: 320 }),
      themes: mk("themes", [bx(one("#nwThemes"), "p", 6)], G.themes, { sides: ["below", "above"], mw: 300 }),
      controls: mk("controls", [bx(one("#nwCtl"), "m", 6)], G.controls, { sides: ["below", "above", "left"], mw: 300 }),
      find: mk("find", [bx(one("#nwFind"), "y", 6)], G.find, { sides: ["below", "right", "left"], mw: 240 }),
      sync: mk("sync", [bx(one("#syncBtn"), "m", 6)], G.sync, { sides: ["left", "below"], mw: 320 }),
      lang: mk("lang", [bx(one("#langToggle"), "p", 6)], G.lang, { sides: ["below", "left"], mw: 200 })
    };
    if (!o.mobile && innerWidth < 1000) { s.find.sides = ["right", "below"]; s.themes.sides = ["below"]; s.wall.sides = ["inside", "below"]; }
    // Fold-width screens get the three notes that matter (search, themes, tiles) so nothing covers a target
    var order = o.mobile ? ["wall", "themes", "controls", "find", "sync", "lang"] : innerWidth < 1000 ? ["find", "themes", "wall"] : ["sync", "lang", "find", "themes", "controls", "wall"];
    return order.map(function (k) { return s[k]; }).filter(function (x) { return x.boxes.length; });
  }
  function beforeGuide() { if (sr.open) closeSearch(); if (st.openId) closeDetail(); window.scrollTo(0, 0); }

  function mount(a) {
    api = a;
    if (mounted) return;
    mounted = true;
    loadUi();
    var id = readHash(); if (id) st.openId = id;
    var view = $("#view");
    view.addEventListener("click", onViewClick);
    document.addEventListener("keydown", onKey);
    var lastW = innerWidth;
    window.addEventListener("resize", function () { if (Math.abs(innerWidth - lastW) > 2) { lastW = innerWidth; relayoutSoon(); } });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayoutSoon);
  }

  core.mount = mount;
  core.render = render;
  core.onHash = onHash;
  core.guideSpecs = guideSpecs;
  core.beforeGuide = beforeGuide;
  core.isOpen = function () { return !!st.openId || sr.open; };
  core.openSearch = function () { openSearch(); };
  core.I18N = I18N;
  return core;
});
