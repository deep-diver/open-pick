/* open-pick News: traction-proportional heatmap wall (/news/ only, public since 2026-12-14).
 * Official AI news (labs, companies, products, research) and takes from well-known AI people, laid out as a wall whose
 * tile areas follow each post's traction (likes + 2 x bookmarks, softened), so the biggest story of the day is the
 * biggest tile. app.js keeps the header chrome (language, sync / sign-in, preview gate, countdown, guide engine) and hands
 * the #view area to this file through window.OpenPickNewsWall.mount(api) / render(). NB-597: no control strip on top; status filters, the
 * topic / sort popover and search live in a floating dock (#nwDock: left rail on desktop, bottom dock on Fold / phones), like / and /papers/.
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
  // heat tiers by traction rank: hot = top 20% (at least 1), mid = next 40%, quiet = the rest; heat 1 (top) .. 0 (last)
  function heatTiers(list) {
    var ord = list.slice().sort(function (a, b) { return traction(b) - traction(a); });
    var n = ord.length, hot = Math.max(1, Math.round(n * 0.2)), mid = Math.max(hot, Math.round(n * 0.6)), out = {};
    ord.forEach(function (p, i) { out[p.id] = { rank: i + 1, tier: i < hot ? "hot" : i < mid ? "mid" : "quiet", heat: n > 1 ? 1 - i / (n - 1) : 1 }; });
    return out;
  }

  // relative post time; compact (phone 2-col tiles) drops the "ago" word: 3d / 3일
  function agoText(ms, now, lang, compact) {
    if (!ms) return "";
    var h = Math.max(0, Math.round((now - ms) / 3600e3)), d = Math.round(h / 24);
    if (lang === "ko") return h < 1 ? "방금" : h < 24 ? h + "시간" + (compact ? "" : " 전") : d + "일" + (compact ? "" : " 전");
    return h < 1 ? (compact ? "now" : "just now") : h < 24 ? h + "h" + (compact ? "" : " ago") : d + "d" + (compact ? "" : " ago");
  }
  // NB-598: what each tile size carries on its front. Every size has handle + time, topic, headline, summary and the
  // "why it matters" takeaway; bigger tiles add a longer summary, the takeaway callout, product tags and reposts.
  function densityPlan(sz, narrow, short) {
    var big = sz === "hero" || sz === "xl" || sz === "l";
    return { big: big, reposts: big && !narrow, tags: sz === "hero" || sz === "xl" ? 4 : sz === "l" ? 3 : sz === "m" ? 2 : 0, compactAgo: sz === "s", rankInTopic: sz === "s", pillInline: !!short && !narrow };
  }
  // short product / model / project names a post is about (stack first), deduped, no sentence-long values
  function tagsOf(p, max) {
    var out = [], seen = {};
    [].concat((p && p.stack) || [], (p && p.open_models) || [], (p && p.open_source_projects) || []).forEach(function (x) {
      var v = String(x == null ? "" : x).trim(), k = v.toLowerCase();
      if (v && v.length <= 26 && !seen[k]) { seen[k] = 1; out.push(v); }
    });
    return out.slice(0, Math.max(0, max || 0));
  }

  // tile size class from its pixel box (decides how much text it carries)
  function sizeClass(w, h) {
    if (w >= 760 && h >= 480) return "hero";
    if (w >= 440 && h >= 300) return "xl";
    if (w >= 300 && h >= 210) return "l";
    if (w >= 220 && h >= 150) return "m";
    return "s";
  }

  // ---- Metro slides (NB-597): 1 to 4 tiles per carousel slide, same theme together, mega-hits get a whole slide ----
  var MEGA_SHARE = 0.45;
  // sizes for n posts: as few slides as possible with at most 4 tiles each, spread evenly (5 -> 3+2, 6 -> 3+3, 7 -> 4+3), never a 4+1 orphan
  function splitSizes(n) {
    if (n <= 0) return [];
    var k = Math.ceil(n / 4), base = Math.floor(n / k), extra = n % k, out = [];
    for (var i = 0; i < k; i++) out.push(base + (i < extra ? 1 : 0));
    return out;
  }
  // a mega-hit is far ahead of the pack: at least 45% of the biggest traction AND at least 3x the median
  function megaLine(ref) {
    if (!ref || ref.length < 3) return Infinity;
    var ts = ref.map(traction).sort(function (x, y) { return x - y; }), n = ts.length;
    var med = n % 2 ? ts[(n - 1) / 2] : (ts[n / 2 - 1] + ts[n / 2]) / 2;
    return Math.max(ts[n - 1] * MEGA_SHARE, med * 3);
  }
  // list -> slides [{ theme, layout: "solo" | "split" | "metro3" | "metro4", mega, posts }]
  // o.sort: "heat" (traction) | "new"; o.ref: the posts the mega-hit line is measured on (default: list), so a filtered view keeps the same line
  function packSlides(list, o) {
    o = o || {};
    var mode = o.sort === "new" ? "new" : "heat", line = megaLine(o.ref || list);
    // NB-627: slides are grouped into category blocks so one category plays contiguously. Blocks are ordered by each
    // category's newest post (most recent first) in both sorts. Inside a block, newest sort runs newest -> oldest;
    // traction sort keeps its mega-hit slides and orders by traction. Slides never mix categories.
    var groups = {}, order = [];
    (list || []).forEach(function (p) { var t = p.theme || ""; if (!groups[t]) { groups[t] = []; order.push(t); } groups[t].push(p); });
    var newest = function (ps) { return Math.max.apply(null, ps.map(postedMs)); };
    var gs = order.map(function (t, i) { return { theme: t, i: i, posts: groups[t], newest: newest(groups[t]) }; });
    gs.sort(function (a, b) { return b.newest - a.newest || a.i - b.i; });
    var out = [];
    gs.forEach(function (g) {
      if (mode === "new") {
        var chron = sortPosts(g.posts, "new"), atN = 0;
        splitSizes(chron.length).forEach(function (n) {
          var ps = chron.slice(atN, atN + n); atN += n;
          out.push({ theme: g.theme, layout: n === 1 ? "solo" : n === 2 ? "split" : n === 3 ? "metro3" : "metro4", mega: false, posts: ps });
        });
        return;
      }
      var rest = [];
      sortPosts(g.posts, "heat").forEach(function (p) { if (traction(p) >= line) out.push({ theme: g.theme, layout: "solo", mega: true, posts: [p] }); else rest.push(p); });
      var at = 0;
      splitSizes(rest.length).forEach(function (n) {
        var ps = rest.slice(at, at + n); at += n;
        out.push({ theme: g.theme, layout: n === 1 ? "solo" : n === 2 ? "split" : n === 3 ? "metro3" : "metro4", mega: false, posts: ps });
      });
    });
    return out;
  }
  // tile boxes of one slide as fractions of the stage (they tile it exactly). ts = tractions in tile order; wide = side by side, else stacked
  function slideRects(ts, wide) {
    var n = ts.length, clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
    if (n <= 1) return [{ x: 0, y: 0, w: 1, h: 1 }];
    if (n === 2) {
      var a = Math.sqrt(ts[0]), b = Math.sqrt(ts[1]), r = clamp(a / (a + b), 0.5, 0.62);
      return wide ? [{ x: 0, y: 0, w: r, h: 1 }, { x: r, y: 0, w: 1 - r, h: 1 }] : [{ x: 0, y: 0, w: 1, h: r }, { x: 0, y: r, w: 1, h: 1 - r }];
    }
    if (n === 3) {
      var big = wide ? 0.58 : 0.5;
      return wide ? [{ x: 0, y: 0, w: big, h: 1 }, { x: big, y: 0, w: 1 - big, h: 0.5 }, { x: big, y: 0.5, w: 1 - big, h: 0.5 }]
        : [{ x: 0, y: 0, w: 1, h: big }, { x: 0, y: big, w: 0.5, h: 1 - big }, { x: 0.5, y: big, w: 0.5, h: 1 - big }];
    }
    var strong = ts[0] >= 2 * ts[1], cw = strong ? 0.56 : 0.5, lr = strong ? 0.58 : 0.5;
    return [{ x: 0, y: 0, w: cw, h: lr }, { x: cw, y: 0, w: 1 - cw, h: 0.5 }, { x: 0, y: lr, w: cw, h: 1 - lr }, { x: cw, y: 0.5, w: 1 - cw, h: 0.5 }];
  }

  function markOf(S, p) { return { liked: !!(S && S.liked && S.liked[p.id]), saved: !!(S && S.saved && S.saved[p.id]), hidden: !!(S && S.hidden && S.hidden[p.id]) }; }
  // theme: "" = all; marks: any of unseen | liked | saved | hidden (OR-ed, like Built and Papers); [] = default view (hidden left out).
  // The old single f.mark string still works (it is the one-item marks list).
  var MARKS = ["unseen", "liked", "saved", "hidden"];
  function parseMarks(v) { var a = Array.isArray(v) ? v : typeof v === "string" && v ? v.split(",") : []; return MARKS.filter(function (k) { return a.indexOf(k) >= 0; }); }
  function toggleMarkSel(sel, k) { var a = parseMarks(sel); return parseMarks(a.indexOf(k) >= 0 ? a.filter(function (x) { return x !== k; }) : a.concat([k])); }
  function filterPosts(list, f, S) {
    f = f || {};
    var sel = parseMarks(f.marks !== undefined ? f.marks : f.mark);
    return list.filter(function (p) {
      if (f.theme && p.theme !== f.theme) return false;
      var m = markOf(S, p);
      if (m.hidden) return sel.indexOf("hidden") >= 0;
      if (!sel.length) return true;
      return (sel.indexOf("unseen") >= 0 && !m.liked && !m.saved) || (sel.indexOf("liked") >= 0 && m.liked) || (sel.indexOf("saved") >= 0 && m.saved);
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

  // ---- auto-advance + one-tap triage (NB-598) ----
  var DUR_SOLO = 8000, DUR_MULTI = 12000;
  // the shared pace (advance.js) scales both: 8 s / 12 s at its 10 s default
  var Back = (typeof window !== "undefined" && window.OpenPickBack) || { open: function () {}, closed: function () {}, back: function () { history.back(); }, after: function (f) { f(); }, seed: function () { return false; }, depth: function () { return 0; } };
  function advOf() { return typeof window !== "undefined" && window.OpenPickAdvance ? window.OpenPickAdvance : null; }
  function slideDuration(n) { var A = advOf(); return Math.round((n <= 1 ? DUR_SOLO : DUR_MULTI) * (A ? A.scale() : 1)); }
  // why the auto-advance timer is not running ("" = running); one slide never auto-advances
  function autoPauseReason(f) {
    f = f || {};
    if ((f.slides || 0) <= 1) return "single";
    if (f.user) return "user";
    if (f.modal) return "modal";
    if (f.search) return "search";
    if (f.blocked) return "blocked";
    if (f.hover) return "hover";
    if (f.hidden) return "hidden";
    return "";
  }
  // advance the slide timer by dt (a long gap, e.g. a throttled tab, counts for at most 250 ms)
  function autoTick(elapsed, dt, dur) {
    var e = (elapsed || 0) + Math.max(0, Math.min(dt || 0, 250));
    return e >= dur ? { elapsed: 0, advance: true } : { elapsed: e, advance: false };
  }
  // flips one mark (liked / saved / hidden) for a post; returns whether it is on now
  function toggleMark(S, kind, id, now) {
    S[kind] = S[kind] || {};
    var on = !S[kind][id];
    if (on) S[kind][id] = now || Date.now(); else delete S[kind][id];
    return on;
  }
  function markCounts(list, S) {
    var c = { all: 0, unseen: 0, liked: 0, saved: 0, hidden: 0 };
    list.forEach(function (p) {
      var m = markOf(S, p);
      if (m.hidden) { c.hidden++; return; }
      c.all++; if (m.liked) c.liked++; if (m.saved) c.saved++; if (!m.liked && !m.saved) c.unseen++;
    });
    return c;
  }
  // does a post still belong to the current filter view after its marks changed?
  function stillMatches(p, f, S) { return filterPosts([p], f, S).length > 0; }

  // X "swipe panorama" posts slice one wide graphic into ultra-skinny strips (e.g. 120x1600 next to a 600x1600 legend).
  // Those strips look like blank sheets in the thumbnail strip, so when the post has a wider lead image they are dropped.
  // Normal tall / portrait images stay, and if every image is skinny the first one is kept.
  function isSkinnySlice(m) { var w = +(m && m.width) || 0, h = +(m && m.height) || 0; return w > 0 && h > 0 && (w / h < 0.25 || (w <= 200 && h / w >= 4)); }
  function dropSkinnySlices(imgs) {
    if (!imgs || imgs.length < 2) return imgs || [];
    var lead = imgs[0], lw = +lead.width || 0, lh = +lead.height || 0;
    if (isSkinnySlice(lead) || !(lw > 0 && lh > 0)) return imgs;
    var kept = [lead].concat(imgs.slice(1).filter(function (m) { return !isSkinnySlice(m); }));
    return kept;
  }
  // NB-602: the detail modal carries the substance itself (verified fact chips, numbered insights, caveats), so a reader
  // absorbs a story in ~20 seconds without opening X or the blog. Bilingual with a KO <-> EN fallback; rows without the
  // fields render nothing here and the modal falls back to gist / why / original text.
  function escH(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pickLang(p, base, lang) {
    var a = p && p[base + "_" + lang], b = p && p[base + "_" + (lang === "en" ? "ko" : "en")];
    return Array.isArray(a) && a.length ? a : Array.isArray(b) && b.length ? b : [];
  }
  function okStr(v) { return typeof v === "string" && v.trim() !== ""; }
  function insightsOf(p, lang) {
    lang = lang === "en" ? "en" : "ko";
    return {
      facts: pickLang(p, "facts", lang).filter(function (x) { return x && okStr(x.label) && okStr(x.value); }).slice(0, 4),
      insights: pickLang(p, "insights", lang).filter(function (x) { return x && okStr(x.head) && okStr(x.body); }).slice(0, 5),
      caveats: pickLang(p, "caveats", lang).filter(okStr).slice(0, 2)
    };
  }
  function hasInsights(p) { var d = insightsOf(p, "ko"); return !!(d.facts.length || d.insights.length || d.caveats.length); }
  var INS_L = { ko: { facts: "핵심 수치", insights: "핵심 인사이트", caveats: "체크할 점" }, en: { facts: "Key facts", insights: "Key insights", caveats: "Worth noting" } };
  var CAV_IC = '<svg class="nw-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 22 20.5H2L12 3.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 10v4.5M12 17.4v.1" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  function insightHTML(p, lang) {
    lang = lang === "en" ? "en" : "ko";
    var L = INS_L[lang], d = insightsOf(p, lang), h = "";
    if (d.facts.length) h += '<section class="nw-facts n' + d.facts.length + '" aria-label="' + escH(L.facts) + '"><ul>' + d.facts.map(function (f) { return '<li class="nw-fact"><span>' + escH(f.label) + "</span><b>" + escH(f.value) + "</b></li>"; }).join("") + "</ul></section>";
    if (d.insights.length) h += '<section class="nw-ins"><h3>' + escH(L.insights) + "</h3><ol>" + d.insights.map(function (x, i) { return '<li><span class="nw-in" aria-hidden="true">' + (i + 1) + '</span><div><b>' + escH(x.head) + "</b><p>" + escH(x.body) + "</p></div></li>"; }).join("") + "</ol></section>";
    if (d.caveats.length) h += '<section class="nw-cav"><h3>' + CAV_IC + escH(L.caveats) + "</h3><ul>" + d.caveats.map(function (c) { return "<li>" + escH(c) + "</li>"; }).join("") + "</ul></section>";
    return h;
  }
  // permalink of one story: static share page /news/p/<id>/[en/] when present in manifest, else /news/[?lang=en]#p=<id>
  function shareUrlOf(id, lang, origin, manifest) {
    var k = String(id);
    if (manifest && manifest[k]) return (origin || "") + "/news/p/" + encodeURIComponent(k) + "/" + (lang === "en" ? "en/" : "");
    return (origin || "") + "/news/" + (lang === "en" ? "?lang=en" : "") + "#p=" + encodeURIComponent(k);
  }
  function hashId(h) { var m = String(h || "").match(/^#[np]=(\d+)/); return m ? m[1] : ""; }
  var core = { insightsOf: insightsOf, insightHTML: insightHTML, hasInsights: hasInsights, shareUrlOf: shareUrlOf, hashId: hashId, INS_L: INS_L, agoText: agoText, densityPlan: densityPlan, tagsOf: tagsOf, dropSkinnySlices: dropSkinnySlices, isSkinnySlice: isSkinnySlice, markOf: markOf, slideDuration: slideDuration, autoPauseReason: autoPauseReason, autoTick: autoTick, toggleMark: toggleMark, markCounts: markCounts, stillMatches: stillMatches, DUR_SOLO: DUR_SOLO, DUR_MULTI: DUR_MULTI, THEMES: THEMES, THEME_ACC: THEME_ACC, exact: exact, fmtCompact: fmtCompact, exactTitle: exactTitle, metricsOf: metricsOf,
    traction: traction, splitSizes: splitSizes, packSlides: packSlides, slideRects: slideRects, megaLine: megaLine, heatTiers: heatTiers, sizeClass: sizeClass,
    filterPosts: filterPosts, parseMarks: parseMarks, toggleMarkSel: toggleMarkSel, MARKS: MARKS, themeCounts: themeCounts, sortPosts: sortPosts, searchTokens: searchTokens, searchNews: searchNews };
  if (typeof document === "undefined" || !root || !root.document) return core;

  // ======================================================================
  // browser
  // ======================================================================
  var I18N = {
    ko: {
      all: "전체", themes: { "모델·제품 발표": "모델·제품 발표", "연구·벤치마크": "연구·벤치마크", "연구자 의견·논쟁": "연구자 의견·논쟁", "업계 동향": "업계 동향", "툴·리소스 모음": "툴·리소스" },
      sortL: "정렬", sortHeat: "반응 비례", sortNew: "최신순", markL: "표시", marks: { "": "전체", unseen: "안 본 것", liked: "관심", saved: "북마크", hidden: "숨김" },
      hot: "HOT", mid: "MID", quiet: "QUIET", mixed: "여러 주제", count: function (n) { return n + "건"; }, slide: function (i, n) { return i + " / " + n + " 슬라이드"; },
      slides: "슬라이드 이동", prevSlide: "이전 슬라이드", nextSlide: "다음 슬라이드",
      tLike: "관심", tSave: "북마크", tHide: "숨김", triage: "바로 분류", hideToast: "숨겼어", undoT: "되돌리기", huBtn: "안 본 것 모두 숨김", huNone: "숨길 안 본 소식이 없어", huDone: function (n) { return "안 본 소식 " + n + "개를 숨겼어"; },
      secs: function (n) { return n + "초"; }, paused: "일시정지", autoPause: "자동넘김 일시정지 (Space)", autoPlay: "자동넘김 재생 (Space)",
      emptyH: "고른 조건에 맞는 소식이 없어", emptyP: "아래 필터에서 다른 상태를 켜거나 꺼 봐. 아니면 기본 보기로 돌아갈 수도 있어.", emptyPRail: "왼쪽 필터에서 다른 상태를 켜거나 꺼 봐. 아니면 기본 보기로 돌아갈 수도 있어.", emptyReset: "기본 보기로", huEmptyH: "지금은 볼 게 없어", huEmptyP: "새 소식이 오면 여기 뜰 거야. 숨긴 소식은 숨김 필터에서 다시 볼 수 있어.", viewHidden: function (n) { return "숨긴 소식 보기 (" + n + ")"; },
      likes: "좋아요", bookmarks: "북마크", reposts: "리포스트", replies: "답글",
      relatedX: "관련 X 글", why: "왜 중요해", orig: "원문 각색", srcs: "원문·출처", xPost: "원문 X 포스트", tShare: "공유", orig0: "원문 각색", xOpen: "X 원문", share: "공유", copied: "링크를 복사했어", close: "닫기", prev: "이전 소식", next: "다음 소식",
      back: "돌아가기", reactions: "반응", myMarks: "내 표시", viewOnX: "X에서 원문 보기", unlike: "관심 해제", unsave: "북마크 해제", shTitle: "이 소식 공유하기",
      like: "관심", save: "북마크", hide: "숨김", unhide: "숨김 해제", liked: "관심 표시했어", saved: "북마크했어", hiddenT: "숨겼어", undo: "되돌리기",
      dockL: "News 탐색", markDock: "표시 필터", fltBtn: "주제·정렬", fltTitle: "주제와 정렬", themeL: "주제", reset: "기본 보기로",
      markTip: { unseen: "안 본 것: 아직 표시 안 한 소식만 보기", liked: "관심: 관심 표시한 소식만 보기", saved: "북마크: 북마크한 소식만 보기", hidden: "숨김: 숨긴 소식과, 도착 후 24시간이 지나 자동으로 보관된 안 본 소식" }, hidNote: "도착 후 24시간이 지난 안 본 글은 자동으로 여기 보관돼요. 관심·북마크한 글은 그대로 유지돼요.", findS: "검색",
      find: "News 검색", findPh: "제목, @계정, 주제로 검색", findHint: "↑↓ 이동 · Enter 열기 · Esc 닫기", noRes: "검색 결과가 없어", kbd: "/",
      rank: function (n) { return "#" + n; }, video: "영상", gen: "AI 일러스트",
      guide: {
        wall: "반응이 큰 소식일수록 큰 칸을 차지해. 누르면 원문·영상·요약이 열려",
        nav: "한 슬라이드에 같은 주제 1~4건. 점·화살표·스와이프·←/→ 로 넘겨",
        auto: "1~4건씩 자동 넘김(마우스 올리면 멈춤). Space 일시정지 · j/k(←/→) 이동 · l/s/x 분류 · o 열기 · z 되돌리기",
        autoM: "1~4건씩 슬라이드. 자동으로 넘어가. ⏸/▶ 버튼으로 멈추거나, 점·스와이프로 직접 넘겨",
        triage: "타일에서 바로 관심 · 북마크 · 숨김 · 공유. 원문을 안 열어도 돼",
        themes: "주제(발표·연구·의견·업계)와 반응 비례 ↔ 최신순 정렬은 이 버튼에서",
        controls: "안 본 것 · 관심 · 북마크 · 숨김을 골라 봐 (여러 개 가능). 숫자는 개수",
        find: "검색은 여기 (키보드 /)",
        tools: "위: 주제(발표·연구·의견·업계)와 반응 비례 ↔ 최신순 정렬 · 아래: 검색 (키보드 /)",
        dockAll: "아래 독: 안 본 것·관심·북마크·숨김 (여러 개 가능), 주제·정렬, 검색",
        sync: "로그인과 프리뷰 설정은 여기. News 표시는 이 기기에 저장돼",
        lang: "한국어 / English 전환",
        syncLang: "왼쪽: 로그인·프리뷰 설정 (News 표시는 이 기기에 저장) · 오른쪽: 한국어 / English 전환"
      }
    },
    en: {
      all: "All", themes: { "모델·제품 발표": "Launches", "연구·벤치마크": "Research", "연구자 의견·논쟁": "Takes & debates", "업계 동향": "Industry", "툴·리소스 모음": "Tools" },
      sortL: "Sort", sortHeat: "By traction", sortNew: "Newest", markL: "Show", marks: { "": "All", unseen: "Unseen", liked: "Liked", saved: "Saved", hidden: "Hidden" },
      hot: "HOT", mid: "MID", quiet: "QUIET", mixed: "Mixed", count: function (n) { return n + (n === 1 ? " story" : " stories"); }, slide: function (i, n) { return "Slide " + i + " of " + n; },
      slides: "Jump to a slide", prevSlide: "Previous slide", nextSlide: "Next slide",
      tLike: "Like", tSave: "Save", tHide: "Hide", triage: "Quick actions", hideToast: "Hidden", undoT: "Undo", huBtn: "Hide all unseen", huNone: "Nothing unseen to hide", huDone: function (n) { return "Hid " + n + " unseen " + (n === 1 ? "story" : "stories"); },
      secs: function (n) { return n + "s"; }, paused: "Paused", autoPause: "Pause auto-advance (Space)", autoPlay: "Play auto-advance (Space)",
      emptyH: "No stories match this filter", emptyP: "Turn other statuses on or off in the filter below, or go back to the default view.", emptyPRail: "Toggle another status in the left filter, or jump back to the default view.", emptyReset: "Back to default", huEmptyH: "Nothing to see right now", huEmptyP: "New stories will show up here. Hidden ones stay under the Hidden filter.", viewHidden: function (n) { return "View hidden (" + n + ")"; },
      likes: "Likes", bookmarks: "Bookmarks", reposts: "Reposts", replies: "Replies",
      relatedX: "Related X posts", why: "Why it matters", orig: "Adapted from the original post", srcs: "Original & sources", xPost: "Original X post", tShare: "Share", orig0: "Adapted from the original post", xOpen: "Open on X", share: "Share", copied: "Link copied", close: "Close", prev: "Previous story", next: "Next story",
      back: "Back", reactions: "Engagement", myMarks: "Your marks", viewOnX: "See the original on X", unlike: "Unlike", unsave: "Unsave", shTitle: "Share this story",
      like: "Like", save: "Save", hide: "Hide", unhide: "Unhide", liked: "Liked", saved: "Saved", hiddenT: "Hidden", undo: "Undo",
      dockL: "News navigation", markDock: "Status filters", fltBtn: "Topic · sort", fltTitle: "Topic and sort", themeL: "Topic", reset: "Back to default",
      markTip: { unseen: "Unseen: only stories you haven't marked yet", liked: "Liked: only stories you liked", saved: "Saved: only stories you saved", hidden: "Hidden: stories you hid, plus unseen stories auto-hidden after 24h" }, hidNote: "Unseen items older than 24h move here automatically. Liked and saved items stay.", findS: "Search",
      find: "Search News", findPh: "Search titles, @accounts, topics", findHint: "↑↓ move · Enter open · Esc close", noRes: "No results", kbd: "/",
      rank: function (n) { return "#" + n; }, video: "Video", gen: "AI illustration",
      guide: {
        wall: "The more traction, the bigger the tile. Tap one for the post, media and summary",
        nav: "1-4 stories of one topic per slide. Flip with dots, arrows, swipe or ←/→",
        auto: "1-4 stories per slide (pauses on hover). Space pause · j/k (←/→) move · l/s/x triage · o open · z undo",
        autoM: "1-4 stories per slide. They advance on their own. Pause with ⏸/▶, or flip with the dots and swipes",
        triage: "Like, save, hide or share right on a tile, no need to open it",
        themes: "Topic (launches, research, takes, industry) and traction ↔ newest sort live here",
        controls: "Pick Unseen, Liked, Saved or Hidden (pick several). Numbers are counts",
        find: "Search lives here (press /)",
        tools: "Top: topic (launches, research, takes, industry) and traction ↔ newest sort · Bottom: search (press /)",
        dockAll: "The dock: Unseen, Liked, Saved, Hidden (pick several) · topic & sort · search",
        sync: "Sign-in and preview settings. News marks stay on this device",
        lang: "Switch Korean / English",
        syncLang: "Left: sign-in and preview settings (News marks stay on this device) · Right: Korean / English"
      }
    }
  };

  var api = null, mounted = false;
  var st = { theme: "", sort: "new", marks: [], openId: "", pushed: false, lastFocus: null, list: [], slides: [], slide: 0, tiers: {}, raf: 0, gi: 0 };
  var au = { elapsed: 0, last: 0, raf: 0, user: false, pref: undefined, hover: false, reason: "single" };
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
    back: svg('<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>', "ic"),
    prev: svg('<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    next: svg('<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    ext: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    share: svg('<path d="M12 15V4M8 8l4-4 4 4M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    search: svg('<circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4.3-4.3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
    play: svg('<path d="M8 5.5v13l11-6.5z"/>'),
    pause: svg('<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>'),
    funnel: '<svg class="dk-svg" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
    dsearch: '<svg class="dk-svg" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/></svg>',
    flame: svg('<path d="M12 2.5c.6 3.2 4.8 5.4 4.8 10.2A4.8 4.8 0 0 1 12 17.5a4.8 4.8 0 0 1-4.8-4.8c0-2 1-3.3 2-4.4.2 1.6 1 2.6 2 3-.6-3 .2-6.2.8-8.8z"/>')
  };

  function metricHTML(icon, v, cls) { return '<span class="' + (cls || "nw-mt") + '"' + exactTitle(v) + ">" + icon + "<b>" + fmtCompact(v) + "</b></span>"; }
  function visualOf(p) { try { return api && api.visual ? api.visual(p) : null; } catch (e) { return null; } }
  function bgSrc(p) { var v = visualOf(p); if (!v) return null; return v.kind === "image" ? { src: v.src, fb: v.fb, video: false, gen: !!v.gen } : v.poster ? { src: v.poster, fb: v.pfb, video: true } : null; }
  function timeOf(p) { try { return api && api.kst ? api.kst(p) : p.posted_at_kst || ""; } catch (e) { return p.posted_at_kst || ""; } }
  function ago(p, compact) { return agoText(postedMs(p), Date.now(), LANG(), compact); }

  // ---------- state ----------
  function loadUi() {
    var s = S(), u = (s && s.nw) || {};
    st.theme = THEMES.indexOf(u.theme) >= 0 ? u.theme : "";
    // NB-623: every load starts on newest first; the traction sort stays available in the popover for this visit only
    st.sort = "new";
    st.marks = parseMarks(u.marks !== undefined ? u.marks : u.mark); // "mark" (one string) is what older versions saved
    au.pref = u.autoOff === true ? true : u.autoOff === false ? false : undefined;
    var rm = false; try { rm = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { /* ignore */ }
    au.user = au.pref === undefined ? rm : au.pref; // reduced motion starts paused unless the visitor chose otherwise
  }
  function saveUi() { var s = S(); s.nw = { theme: st.theme, sort: st.sort, marks: st.marks.slice() }; if (au.pref !== undefined) s.nw.autoOff = au.pref; api.persist(); }

  // ---------- render ----------
  // ---------- floating dock (NB-597): status filters + topic/sort popover + search; left rail on desktop, bottom dock elsewhere ----------
  var dsvg = function (d) { return '<svg class="dk-svg" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>"; };
  var DK_IC = {
    unseen: dsvg('<path d="M11 3.6l1.9 5.4 5.4 1.9-5.4 1.9L11 18.2l-1.9-5.4L3.7 10.9 9.1 9z"/><path d="M19 15.3l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z"/>'),
    liked: dsvg('<path d="M12 20.3s-7.3-4.5-9.1-9C1.7 8.2 3.8 4.8 7.2 4.8c1.9 0 3.4 1 4.8 2.8 1.4-1.8 2.9-2.8 4.8-2.8 3.4 0 5.5 3.4 4.3 6.5-1.8 4.5-9.1 9-9.1 9z"/>'),
    saved: dsvg('<path d="M6.8 3.8h10.4a1 1 0 0 1 1 1v15.6l-6.2-4-6.2 4V4.8a1 1 0 0 1 1-1z"/>'),
    hidden: dsvg('<path d="M3.5 3.5l17 17"/><path d="M10.4 6.1A9.6 9.6 0 0 1 12 6c5 0 8.4 4 9.5 6-.5 1-1.4 2.3-2.7 3.5M6.4 7.7C4.5 9 3.1 10.8 2.5 12c1.1 2 4.5 6 9.5 6 1.4 0 2.7-.3 3.8-.8"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>')
  };
  var DMARKS = ["unseen", "liked", "saved", "hidden"];
  var dk = { el: null, sig: "", pop: false };
  var railQ = null;
  function railOn() { try { if (!railQ) railQ = matchMedia("(min-width: 1180px) and (not (any-pointer: coarse))"); return railQ.matches; } catch (e) { return false; } }
  var DOCKSEL = { dock: "#nwDock", tip: "nwDockTip" };

  // ---------- dock icon hints (same behaviour as the X page's dock, app.js bindDock) ----------
  // touch / pen: press and hold ~450 ms shows what the icon does, without activating it; mouse: hover; keyboard: focus
  const dockTip = { el: null, hideTimer: 0, showTimer: 0, pressTimer: 0, pressed: false, swallowUntil: 0, sx: 0, sy: 0 };
  function tipEl() {
    if (!dockTip.el) { const el = document.createElement("div"); el.className = "dock-tip pp-dock-tip"; el.id = DOCKSEL.tip; el.setAttribute("role", "tooltip"); el.hidden = true; document.body.appendChild(el); dockTip.el = el; }
    return dockTip.el;
  }
  function showDockTip(btn) {
    const text = btn && btn.getAttribute("data-tip"); if (!text) return;
    if (btn.classList.contains("hu-none")) return; // Round 12: "Hide all unseen (0)" never floats over the empty card
    const el = tipEl();
    clearTimeout(dockTip.hideTimer); clearTimeout(dockTip.showTimer);
    el.textContent = text; el.hidden = false; el.classList.remove("on");
    const r = btn.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const w = el.offsetWidth, cx = r.left + r.width / 2;
    if (railOn()) {
      const h = el.offsetHeight, cy = r.top + r.height / 2;
      el.classList.add("side");
      el.style.left = Math.round(r.right + 12) + "px"; el.style.bottom = "auto";
      el.style.top = Math.round(Math.max(8, Math.min(vh - h - 8, cy - h / 2))) + "px";
      el.style.setProperty("--ay", Math.round(cy - parseFloat(el.style.top)) + "px");
      requestAnimationFrame(() => el.classList.add("on"));
      return;
    }
    el.classList.remove("side"); el.style.top = "";
    const left = Math.max(8, Math.min(vw - w - 8, cx - w / 2));
    el.style.left = left + "px";
    el.style.bottom = Math.round(vh - r.top + 10) + "px";
    el.style.setProperty("--ax", Math.max(14, Math.min(w - 14, cx - left)) + "px");
    requestAnimationFrame(() => el.classList.add("on"));
  }
  function hideDockTip(now) {
    const el = dockTip.el;
    clearTimeout(dockTip.hideTimer); clearTimeout(dockTip.showTimer); clearTimeout(dockTip.pressTimer);
    if (!el || el.hidden) return;
    el.classList.remove("on");
    if (now) el.hidden = true; else dockTip.hideTimer = setTimeout(() => { el.hidden = true; }, 160);
  }
  function bindDockTips(dock) {
    if (!dock || dock.dataset.tipsBound) return;
    dock.dataset.tipsBound = "1";
    dock.addEventListener("click", (e) => {
      if (performance.now() < dockTip.swallowUntil) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); return; } // the click that ends a long press does nothing
      hideDockTip(true);
    }, true);
    dock.addEventListener("pointerdown", (e) => {
      const b = e.target.closest("[data-tip]");
      if (!b || e.pointerType === "mouse") return;
      dockTip.sx = e.clientX; dockTip.sy = e.clientY; dockTip.pressed = false;
      clearTimeout(dockTip.pressTimer);
      dockTip.pressTimer = setTimeout(() => {
        dockTip.pressed = true; dockTip.swallowUntil = performance.now() + 60000;
        showDockTip(b);
        try { if (navigator.vibrate) navigator.vibrate(8); } catch (err) { /* ignore */ }
      }, 450);
    });
    dock.addEventListener("pointermove", (e) => {
      if (dockTip.pressTimer && !dockTip.pressed && Math.hypot(e.clientX - dockTip.sx, e.clientY - dockTip.sy) > 10) clearTimeout(dockTip.pressTimer);
    });
    const endPress = () => {
      clearTimeout(dockTip.pressTimer);
      if (dockTip.pressed) {
        dockTip.pressed = false;
        dockTip.swallowUntil = performance.now() + 500;
        clearTimeout(dockTip.hideTimer); dockTip.hideTimer = setTimeout(() => hideDockTip(), 2400);
      }
    };
    dock.addEventListener("pointerup", endPress);
    dock.addEventListener("pointercancel", endPress);
    dock.addEventListener("contextmenu", (e) => e.preventDefault());
    dock.addEventListener("pointerover", (e) => {
      if (e.pointerType !== "mouse") return;
      const b = e.target.closest("[data-tip]"); if (!b) return;
      clearTimeout(dockTip.showTimer); dockTip.showTimer = setTimeout(() => showDockTip(b), 320);
    });
    dock.addEventListener("pointerout", (e) => {
      if (e.pointerType !== "mouse") return;
      const b = e.target.closest("[data-tip]");
      if (b && !b.contains(e.relatedTarget)) hideDockTip();
    });
    dock.addEventListener("focusin", (e) => { const b = e.target.closest("[data-tip]"); if (b && b.matches(":focus-visible")) showDockTip(b); });
    dock.addEventListener("focusout", () => hideDockTip());
    document.addEventListener("pointerdown", (e) => { if (!e.target.closest(DOCKSEL.dock)) hideDockTip(true); }, true);
    window.addEventListener("scroll", () => hideDockTip(true), { passive: true });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") hideDockTip(true); });
  }
  function dockBuild() {
    var t = T();
    dk.el.setAttribute("aria-label", t.dockL);
    dk.el.innerHTML = '<div class="dock-in">' +
      '<div class="dock-pill dock-filters nw-dmarks" id="nwDockMarks" role="group" aria-label="' + esc(t.markDock) + '">' +
        DMARKS.map(function (k) { return '<button type="button" class="dk dk-f f-' + k + '" data-nw-dmark="' + k + '" aria-pressed="false" data-tip="' + esc(t.markTip[k]) + '">' + DK_IC[k] + '<span class="dk-l">' + esc(t.marks[k]) + '</span><b class="dk-n">0</b></button>'; }).join("") +
        '<button type="button" class="dk hu-btn" data-nw-hu aria-label="' + esc(t.huBtn) + '" data-tip="' + esc(t.huBtn) + '" title="' + esc(t.huBtn) + '">' + HU_IC + '</button>' +
        '<button type="button" class="dk-reset" data-nw-dreset hidden data-tip="' + esc(t.reset) + '" aria-label="' + esc(t.reset) + '" title="' + esc(t.reset) + '">' + IC.x + "</button></div>" +
      '<div class="dock-pill nw-dtools" id="nwDockTools">' +
        '<button type="button" class="dk nw-dflt" id="nwDockFlt" data-nw-pop data-tip="' + esc(t.fltTitle) + '" aria-haspopup="dialog" aria-expanded="false" aria-controls="nwPop">' + IC.funnel + '<span class="dk-l"></span><i class="nw-dfd" aria-hidden="true"></i></button>' +
        '<button type="button" class="dk dk-find nw-dfind" id="nwFind" data-nw-find data-tip="' + esc(t.find + " (/)") + '" aria-haspopup="dialog" aria-expanded="false">' + IC.dsearch + '<span class="dk-l">' + esc(t.findS) + '</span><kbd aria-hidden="true">/</kbd></button>' +
      "</div></div>";
  }
  function paintDock() {
    if (!api) return;
    if (!dk.el) {
      dk.el = document.createElement("nav");
      dk.el.className = "nw-dock"; dk.el.id = "nwDock";
      document.body.appendChild(dk.el);
      dk.el.addEventListener("click", onDockClick); bindDockTips(dk.el);
    }
    var t = T(), sig = LANG();
    if (dk.sig !== sig) { dockBuild(); dk.sig = sig; }
    var mc = markCounts(posts(), S());
    dk.el.querySelectorAll("[data-nw-dmark]").forEach(function (b) {
      var k = b.getAttribute("data-nw-dmark"), on = st.marks.indexOf(k) >= 0;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
      b.title = t.markTip[k]; b.setAttribute("aria-label", t.markTip[k] + " (" + mc[k] + ")"); b.setAttribute("data-tip", t.markTip[k]);
      b.querySelector(".dk-n").textContent = mc[k];
    });
    var rs = dk.el.querySelector("[data-nw-dreset]"); if (rs) rs.hidden = !st.marks.length;
    // Round 9: "Hide all unseen" tooltip / aria-label carry the live unseen count, refreshed on every dock paint (marks, reactions, language)
    var hu = dk.el.querySelector("[data-nw-hu]");
    if (hu) { var hn = posts().filter(huUnseen).length, htip = t.huBtn + " (" + hn + ")"; hu.setAttribute("aria-label", htip); hu.setAttribute("data-tip", htip); if (hn) hu.title = htip; else hu.removeAttribute("title"); hu.classList.toggle("hu-none", !hn);
      // Round 12: once nothing unseen is left, drop focus from the button and take down any "(0)" tooltip it left over the empty card
      if (!hn) { if (document.activeElement === hu) hu.blur(); if (dockTip.el && !dockTip.el.hidden && dockTip.el.textContent === htip) hideDockTip(true); } }
    var fb = $("#nwDockFlt");
    if (fb) {
      var act = !!st.theme || st.sort !== "new";
      var lab = (st.theme ? themeLabel(st.theme) : t.fltBtn) + (st.sort !== "new" ? " · " + t.sortHeat : "");
      fb.querySelector(".dk-l").textContent = lab;
      fb.classList.toggle("act", act);
      fb.style.setProperty("--fc", st.theme ? THEME_ACC[st.theme] : "#8f98ff");
      fb.title = t.fltTitle + (act ? ": " + lab : ""); fb.setAttribute("aria-label", t.fltTitle + (act ? ": " + lab : ""));
      fb.setAttribute("aria-expanded", String(dk.pop));
    }
    var ff = $("#nwFind"); if (ff) { ff.title = t.find + " (/)"; ff.setAttribute("aria-label", t.find); ff.setAttribute("aria-expanded", String(sr.open)); }
    if (dk.pop) paintPop();
    dockLayout();
  }
  // desktop: the rail sits just left of the content column (the column shifts right by what is missing); elsewhere a bottom-centre dock
  var RAIL_EDGE = 12, RAIL_GAP = 22, RAIL_TOP = 24;
  function dockLayout() {
    if (!dk.el) return;
    var body = document.body, de = document.documentElement, on = railOn(), inn = dk.el.querySelector(".dock-in");
    body.classList.toggle("nw-rail", on); body.classList.toggle("nw-dockb", !on);
    if (!on) {
      de.style.removeProperty("--nw-rail-pad");
      var top = inn ? inn.getBoundingClientRect().top : 0;
      de.style.setProperty("--nw-dock-h", (top > 0 ? Math.max(0, Math.round(innerHeight - top)) : 76) + "px");
      return;
    }
    var main = $("main"); if (!main || !inn) return;
    var railW = Math.ceil(inn.getBoundingClientRect().width), need = RAIL_EDGE + railW + RAIL_GAP;
    var left = function () { return main.getBoundingClientRect().left + (parseFloat(getComputedStyle(main).paddingLeft) || 0); };
    var pad = 0; de.style.setProperty("--nw-rail-pad", "0px");
    for (var i = 0; i < 8; i++) { var l = left(); if (l >= need - 0.5) break; pad += Math.ceil(need - l); de.style.setProperty("--nw-rail-pad", pad + "px"); }
    de.style.setProperty("--nw-rail-left", Math.max(RAIL_EDGE, Math.round(left() - RAIL_GAP - railW)) + "px");
    var anchor = $("#nwStage") || $("#view"), h = inn.getBoundingClientRect().height;
    var tp = Math.max(RAIL_TOP, anchor ? anchor.getBoundingClientRect().top : RAIL_TOP);
    tp = Math.min(tp, Math.max(RAIL_TOP, innerHeight - h - 16));
    de.style.setProperty("--nw-rail-top", Math.round(tp) + "px");
    if (dk.pop) placePop();
  }
  function popHTML() {
    var t = T(), c = themeCounts(posts(), S());
    var pills = ['<button type="button" class="nw-th' + (st.theme ? "" : " on") + '" data-nw-ptheme="" aria-pressed="' + !st.theme + '">' + esc(t.all) + "<i>" + c[""] + "</i></button>"]
      .concat(THEMES.map(function (th) {
        var on = st.theme === th;
        return '<button type="button" class="nw-th' + (on ? " on" : "") + '" data-nw-ptheme="' + esc(th) + '" aria-pressed="' + on + '" style="--tacc:' + THEME_ACC[th] + '"><span class="nw-dot" aria-hidden="true"></span>' + esc(t.themes[th]) + "<i>" + (c[th] || 0) + "</i></button>";
      })).join("");
    var sort = [["heat", t.sortHeat], ["new", t.sortNew]].map(function (it) { var on = it[0] === st.sort; return '<button type="button" data-nw-psort="' + it[0] + '" class="' + (on ? "on" : "") + '" aria-pressed="' + on + '">' + esc(it[1]) + "</button>"; }).join("");
    return '<div class="nw-poph"><b>' + esc(t.fltTitle) + '</b><button type="button" class="nw-ib" data-nw-pclose aria-label="' + esc(t.close) + '">' + IC.x + "</button></div>" +
      '<p class="nw-popl">' + esc(t.themeL) + '</p><div class="nw-themes" id="nwThemes" role="group" aria-label="' + esc(t.themeL) + '">' + pills + "</div>" +
      '<p class="nw-popl">' + esc(t.sortL) + '</p><div class="nw-seg" id="nwSort" role="group" aria-label="' + esc(t.sortL) + '">' + sort + "</div>";
  }
  function paintPop() { var el = $("#nwPop"); if (el) { el.innerHTML = popHTML(); placePop(); } }
  function placePop() {
    var el = $("#nwPop"), b = $("#nwDockFlt"); if (!el || !b) return;
    var r = b.getBoundingClientRect();
    if (railOn()) {
      el.classList.remove("sheet");
      el.style.left = Math.round(r.right + 14) + "px"; el.style.right = "auto"; el.style.bottom = "auto";
      el.style.top = Math.round(Math.max(12, Math.min(r.top - 10, innerHeight - el.offsetHeight - 12))) + "px";
    } else {
      el.classList.add("sheet");
      el.style.left = ""; el.style.right = ""; el.style.top = "auto";
      el.style.bottom = Math.round(innerHeight - r.top + 14) + "px";
    }
  }
  function openPop() {
    if (dk.pop) return;
    dk.pop = true; Back.open("pop", function () { closePop(); });
    var el = document.createElement("div");
    el.id = "nwPop"; el.className = "nw-pop"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", T().fltTitle);
    document.body.appendChild(el);
    el.addEventListener("click", onPopClick);
    paintPop();
    requestAnimationFrame(function () { el.classList.add("on"); });
    var f = el.querySelector(".nw-th.on"); if (f) f.focus({ preventScroll: true });
    paintDock();
  }
  function closePop(refocus) {
    if (!dk.pop) return;
    dk.pop = false; Back.closed("pop");
    var el = $("#nwPop"); if (el) el.remove();
    var fb = $("#nwDockFlt"); if (fb) { fb.setAttribute("aria-expanded", "false"); if (refocus) fb.focus({ preventScroll: true }); }
  }
  function onPopClick(e) {
    var b = e.target.closest("[data-nw-ptheme],[data-nw-psort],[data-nw-pclose]"); if (!b) return;
    if (b.hasAttribute("data-nw-pclose")) return closePop(true);
    if (b.hasAttribute("data-nw-ptheme")) st.theme = b.getAttribute("data-nw-ptheme");
    else st.sort = b.getAttribute("data-nw-psort") === "new" ? "new" : "heat";
    saveUi(); st.slide = 0; au.elapsed = 0;
    closePop(true);
    render();
  }
  function onDockClick(e) {
    var b = e.target.closest("[data-nw-dmark],[data-nw-dreset],[data-nw-pop],[data-nw-find],[data-nw-hu]"); if (!b) return;
    if (b.hasAttribute("data-nw-hu")) { closePop(); hideAllUnseen(); return; }
    if (b.hasAttribute("data-nw-pop")) { if (dk.pop) closePop(true); else openPop(); return; }
    if (b.hasAttribute("data-nw-find")) { closePop(); openSearch(); return; }
    closePop();
    if (b.hasAttribute("data-nw-dreset")) st.marks = [];
    else st.marks = toggleMarkSel(st.marks, b.getAttribute("data-nw-dmark"));
    if (e.detail > 0) b.blur();
    saveUi(); st.slide = 0; au.elapsed = 0;
    render();
  }
  function onDocDown(e) { if (dk.pop && !(e.target.closest && e.target.closest("#nwPop, #nwDockFlt"))) closePop(); }
  function hasBg(bg) { return !!(bg && bg.src); }
  function tileInner(p, info, sz, narrow, short) {
    var t = T(), m = metricsOf(p), bg = bgSrc(p), pl = densityPlan(sz, narrow, short);
    var why = cf(p, "why"), gist = cf(p, "gist"), tags = tagsOf(p, pl.tags);
    var rank = info.tier === "hot" ? '<span class="nw-rank">' + IC.flame + esc(t.rank(info.rank)) + "</span>" : "";
    // NB-597: every post with media gets its scrimmed picture, whatever the tile size / heat tier (small phone tiles used to drop it)
    var topic = '<span class="nw-tr"><span class="nw-pill" style="--tacc:' + acc(p) + '">' + esc(themeLabel(p.theme)) + "</span>" + (bg && bg.video ? '<span class="nw-vid" title="' + esc(t.video) + '">' + IC.play + "</span>" : "") + (pl.rankInTopic ? rank : "") + "</span>";
    return (hasBg(bg) ? '<span class="nw-bg" aria-hidden="true"><img alt="" decoding="async" src="' + esc(bg.src) + '"' + (bg.fb ? ' data-fb="' + esc(bg.fb) + '"' : "") + "></span>" : "") +
      '<span class="nw-tt">' +
        '<span class="nw-src"><b>@' + esc(p.author_handle || "") + "</b>" + (postedMs(p) ? '<span class="nw-ago">' + esc(ago(p, pl.compactAgo)) + "</span>" : "") + "</span>" +
        (pl.pillInline ? topic : "") +
        (pl.rankInTopic ? "" : rank) +
      "</span>" +
      (pl.pillInline ? "" : topic) +
      '<span class="nw-h">' + esc(cf(p, "title")) + "</span>" +
      (gist ? '<span class="nw-g">' + esc(gist) + "</span>" : "") +
      (why ? '<span class="nw-wy"><span class="nw-wyl">' + esc(t.why) + '</span><span class="nw-wyt">' + esc(why) + "</span></span>" : "") +
      (tags.length ? '<span class="nw-tags">' + tags.map(function (x) { return '<span class="nw-tg">' + esc(x) + "</span>"; }).join("") + "</span>" : "") +
      '<span class="nw-ft"><span class="nw-ms">' + metricHTML(IC.heart, m.likes) + metricHTML(IC.bm, m.bookmarks) + (pl.reposts ? metricHTML(IC.rp, m.reposts) : "") + "</span></span>" +
      '<span class="nw-heatbar" aria-hidden="true"><i style="width:' + Math.max(4, Math.round(info.share * 100)) + '%"></i></span>';
  }
  // the one-tap pill on every tile: like, save, hide (never opens the story)
  function actsHTML(p) {
    var t = T(), mk = markOf(S(), p);
    var b = function (kind, cls, icon, label, on) { return '<button type="button" class="nw-a ' + cls + (on ? " on" : "") + '" data-nw-act="' + kind + '" data-nw-pid="' + p.id + '" aria-pressed="' + on + '" title="' + esc(label) + '" aria-label="' + esc(label) + '">' + icon + "</button>"; };
    var sh = '<button type="button" class="nw-a sh" data-nw-tshare="' + p.id + '" title="' + esc(t.tShare) + '" aria-label="' + esc(t.tShare) + '">' + IC.share + "</button>";
    return '<span class="nw-acts3" role="group" aria-label="' + esc(t.triage) + '">' + b("liked", "l", IC.heart, t.tLike, mk.liked) + b("saved", "s", IC.bm, t.tSave, mk.saved) + b("hidden", "h", IC.x, mk.hidden ? t.unhide : t.tHide, mk.hidden) + sh + "</span>";
  }
  // NB-625: the slide's topic is always a real theme: a slide whose posts span several themes ("mixed") takes the theme of its
  // newest post (posts[0]), so no slide is labelled with the mixed-topic fallback any more.
  function slideTheme(sl) { if (!sl) return ""; if (sl.theme) return sl.theme; var ps = sl.posts || []; for (var i = 0; i < ps.length; i++) if (ps[i] && ps[i].theme) return ps[i].theme; return ""; }
  function slideAcc(sl) { var th = slideTheme(sl); return THEME_ACC[th] || "#a0a6ba"; }
  function slideName(sl) { return themeLabel(slideTheme(sl)); }
  function slideLabel(sl) { return slideName(sl) + " · " + T().count(sl.posts.length); }
  // NB-627: per-topic chips: all slides with the same topic label share ONE chip (even if not consecutive), the label once, then
  // numbered squares numbered from 1 inside that chip. Labels come from slideName, so a mixed-theme slide uses its newest
  // post's topic and the mixed-topic fallback never shows.
  // NB-626: each chip shows AT MOST 2 squares, in a sliding window with "…" on each side that hides squares of that chip:
  // a 10-slide chip shows [1 2 …] while its slides 1-2 are active (and by default), [… 2 3 …] on its slide 3, [… 9 10] at its end.
  // The active square sits at the right end once past the first two. A chip that is not active keeps the window it last had.
  // A square jumps to its slide; "…" jumps to the nearest hidden slide of that chip on that side.
  var CHIP_WIN = 2, chipWin = {};
  function chipWindow(p, n, w) {
    w = w || CHIP_WIN;
    if (n <= w) return { start: 0, end: Math.max(0, n - 1) };
    var start = p < w ? 0 : p - w + 1;
    start = Math.max(0, Math.min(start, n - w));
    return { start: start, end: start + w - 1 };
  }
  function chipGroupsHTML() {
    var t = T(), n = st.slides.length, cur = Math.max(0, Math.min(n - 1, st.slide || 0)), groups = [];
    st.slides.forEach(function (sl, i) {
      // NB-627: ONE chip per topic label, merging slides that are not consecutive; chips ordered by first appearance
      var name = slideName(sl), g = null;
      for (var q = 0; q < groups.length; q++) if (groups[q].name === name) { g = groups[q]; break; }
      if (g) g.items.push(i); else groups.push({ name: name, acc: slideAcc(sl), items: [i] });
    });
    return groups.map(function (g) {
      var m = g.items.length, key = g.items[0] + ":" + g.name, p = g.items.indexOf(cur), active = p >= 0, w;
      if (active) { w = chipWindow(p, m); chipWin[key] = w.start; }
      else { var s0 = chipWin[key] || 0; s0 = Math.max(0, Math.min(s0, m - Math.min(CHIP_WIN, m))); w = { start: s0, end: s0 + Math.min(CHIP_WIN, m) - 1 }; }
      function sq(k) {
        var i = g.items[k], on = i === cur, lab = t.slide(i + 1, n) + ": " + g.name + (m > 1 ? " " + (k + 1) : "");
        return '<button type="button" class="nw-dotb nw-sq' + (on ? " on" : "") + '" data-nw-go="' + i + '" data-k="' + k + '"' + (on ? ' aria-current="true"' : "") + ' title="' + esc(lab) + '" aria-label="' + esc(lab) + '"><span class="nw-qn">' + (k + 1) + "</span></button>";
      }
      function ell(k, back) {
        var i = g.items[k], lab = (back ? t.prevSlide : t.nextSlide) + " · " + t.slide(i + 1, n) + ": " + g.name + " " + (k + 1);
        return '<button type="button" class="nw-ell" data-nw-go="' + i + '" data-k="' + (back ? "L" : "R") + '" title="' + esc(lab) + '" aria-label="' + esc(lab) + '">…</button>';
      }
      var h = "";
      if (w.start > 0) h += ell(w.start - 1, true);
      for (var k = w.start; k <= w.end; k++) h += sq(k);
      if (w.end < m - 1) h += ell(w.end + 1, false);
      return '<span class="nw-grp' + (active ? " on" : "") + '" data-chip="' + esc(g.name) + '" style="--tacc:' + g.acc + '"><i class="nw-gi" aria-hidden="true"></i><span class="nw-dl">' + esc(g.name) + '</span><span class="nw-sqs"><i class="nw-bub" aria-hidden="true"></i>' + h + "</span></span>";
    }).join("");
  }
  // NB-628: bubbly chip motion. The chip row is no longer rebuilt on every slide change: chips are matched by category and
  // their squares / ellipses by key, so elements persist and can animate.
  //  - a shared highlight bubble inside each chip springs from the old active square to the new one (within a chip);
  //  - the newly active number pops (scale .72 -> 1.18 -> 1, spring easing), the previous one softly settles back;
  //  - when the 2-number window shifts, squares keep their identity (keyed by their number inside the chip): the one that
  //    stays slides to its new slot, the leaving one slides out and fades, the new one slides in from the other side;
  //  - when the active chip changes, the newly active chip gives a gentle bounce and its bubble pops in.
  //  prefers-reduced-motion: no animation at all.
  function reducedMotion() { try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { return false; } }
  var BUB_SPRING = "cubic-bezier(.34,1.56,.64,1)", BUB_SOFT = "cubic-bezier(.22,.9,.3,1)";
  function chipModel() {
    var t = T(), n = st.slides.length, cur = Math.max(0, Math.min(n - 1, st.slide || 0)), groups = [];
    st.slides.forEach(function (sl, i) {
      var name = slideName(sl), g = null;
      for (var q = 0; q < groups.length; q++) if (groups[q].name === name) { g = groups[q]; break; }
      if (g) g.items.push(i); else groups.push({ name: name, acc: slideAcc(sl), items: [i] });
    });
    return groups.map(function (g) {
      var m = g.items.length, key = g.items[0] + ":" + g.name, p = g.items.indexOf(cur), active = p >= 0, w, cells = [];
      if (active) { w = chipWindow(p, m); chipWin[key] = w.start; }
      else { var s0 = chipWin[key] || 0; s0 = Math.max(0, Math.min(s0, m - Math.min(CHIP_WIN, m))); w = { start: s0, end: s0 + Math.min(CHIP_WIN, m) - 1 }; }
      if (w.start > 0) { var il = g.items[w.start - 1]; cells.push({ key: "L", ell: true, go: il, lab: t.prevSlide + " · " + t.slide(il + 1, n) + ": " + g.name + " " + w.start }); }
      for (var k = w.start; k <= w.end; k++) {
        var i = g.items[k], on = i === cur;
        cells.push({ key: "s" + k, go: i, on: on, num: k + 1, lab: t.slide(i + 1, n) + ": " + g.name + (m > 1 ? " " + (k + 1) : "") });
      }
      if (w.end < m - 1) { var ir = g.items[w.end + 1]; cells.push({ key: "R", ell: true, go: ir, lab: t.nextSlide + " · " + t.slide(ir + 1, n) + ": " + g.name + " " + (w.end + 2) }); }
      return { name: g.name, acc: g.acc, active: active, cells: cells };
    });
  }
  function makeCell(c) {
    var b = document.createElement("button"); b.type = "button";
    if (c.ell) { b.className = "nw-ell"; b.textContent = "…"; }
    else { b.className = "nw-dotb nw-sq"; var sp = document.createElement("span"); sp.className = "nw-qn"; b.appendChild(sp); }
    b.setAttribute("data-k", c.key);
    return b;
  }
  function fillCell(b, c) {
    b.setAttribute("data-nw-go", c.go); b.setAttribute("title", c.lab); b.setAttribute("aria-label", c.lab);
    if (!c.ell) {
      var sp = b.querySelector(".nw-qn"); if (sp && sp.textContent !== String(c.num)) sp.textContent = c.num;
      b.classList.toggle("on", !!c.on);
      if (c.on) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
    }
  }
  function placeBubble(chip, animate) {
    var bub = chip.querySelector(".nw-bub"), sq = chip.querySelector(".nw-sq.on");
    if (!bub) return;
    if (!sq) { bub.style.opacity = "0"; chip._bubOn = false; return; }
    var x = sq.offsetLeft, y = sq.offsetTop, w = sq.offsetWidth, h = sq.offsetHeight;
    var tf = "translate(" + x + "px," + y + "px)";
    if (!animate || !chip._bubOn || reducedMotion() || !bub.animate) {
      bub.style.transition = "none"; bub.style.width = w + "px"; bub.style.height = h + "px"; bub.style.transform = tf; bub.style.opacity = "1";
      void bub.offsetWidth; bub.style.transition = "";
    } else {
      bub.style.width = w + "px"; bub.style.height = h + "px"; bub.style.transform = tf; bub.style.opacity = "1";
    }
    chip._bubOn = true;
  }
  function syncChips(animate) {
    var dots = $("#nwDots"); if (!dots) return;
    var model = chipModel(), motion = animate && !reducedMotion() && !!dots.animate;
    var existing = [].slice.call(dots.querySelectorAll(".nw-grp"));
    var sameSet = existing.length === model.length && model.every(function (g, q) { return existing[q].getAttribute("data-chip") === g.name; });
    if (!sameSet) { dots.innerHTML = chipGroupsHTML(); existing = [].slice.call(dots.querySelectorAll(".nw-grp")); motion = false; }
    model.forEach(function (g, q) {
      var chip = existing[q], sqs = chip.querySelector(".nw-sqs"); if (!sqs) return;
      var wasActive = chip.classList.contains("on");
      chip.classList.toggle("on", g.active);
      chip.style.setProperty("--tacc", g.acc);
      var bub = sqs.querySelector(".nw-bub");
      if (!bub) { bub = document.createElement("i"); bub.className = "nw-bub"; bub.setAttribute("aria-hidden", "true"); sqs.insertBefore(bub, sqs.firstChild); }
      // snapshot current cells (skip ghosts from an earlier transition)
      var olds = [].slice.call(sqs.querySelectorAll("[data-k]:not(.nw-ghost)")), oldBy = {}, oldRect = {}, box = sqs.getBoundingClientRect();
      olds.forEach(function (el) { oldBy[el.getAttribute("data-k")] = el; var r = el.getBoundingClientRect(); oldRect[el.getAttribute("data-k")] = { x: r.left - box.left, y: r.top - box.top }; });
      var prevOn = sqs.querySelector(".nw-sq.on:not(.nw-ghost)"), prevKey = prevOn ? prevOn.getAttribute("data-k") : null;
      var want = {}, dir = 0;
      g.cells.forEach(function (c) { want[c.key] = true; });
      var oldNums = olds.filter(function (el) { return el.classList.contains("nw-sq"); }).map(function (el) { return +el.getAttribute("data-k").slice(1); });
      var newNums = g.cells.filter(function (c) { return !c.ell; }).map(function (c) { return +c.key.slice(1); });
      if (oldNums.length && newNums.length) dir = newNums[0] > oldNums[0] ? 1 : newNums[0] < oldNums[0] ? -1 : 0;
      // leaving cells -> ghosts that slide out and fade
      olds.forEach(function (el) {
        var k = el.getAttribute("data-k"); if (want[k]) return;
        if (!motion) { el.parentNode.removeChild(el); return; }
        var r = oldRect[k], gh = el;
        gh.classList.add("nw-ghost"); gh.removeAttribute("data-nw-go"); gh.setAttribute("aria-hidden", "true"); gh.tabIndex = -1;
        gh.style.left = r.x + "px"; gh.style.top = r.y + "px";
        var out = dir > 0 ? -14 : dir < 0 ? 14 : 0;
        var a = gh.animate([{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: "translate(" + out + "px,0) scale(.7)", opacity: 0 }], { duration: 260, easing: BUB_SOFT, fill: "forwards" });
        a.onfinish = function () { if (gh.parentNode) gh.parentNode.removeChild(gh); };
      });
      // place wanted cells in order after the bubble
      var ref = bub;
      g.cells.forEach(function (c) {
        var el = oldBy[c.key], isNew = !el || el.classList.contains("nw-ghost");
        if (isNew) el = makeCell(c);
        fillCell(el, c);
        if (ref.nextSibling !== el) sqs.insertBefore(el, ref.nextSibling);
        ref = el;
        el._isNew = isNew;
      });
      if (!motion) { placeBubble(chip, false); return; }
      var box2 = sqs.getBoundingClientRect();
      g.cells.forEach(function (c) {
        var el = sqs.querySelector('[data-k="' + c.key + '"]:not(.nw-ghost)'); if (!el) return;
        var r = el.getBoundingClientRect(), nx = r.left - box2.left, ny = r.top - box2.top;
        if (el._isNew) {
          if (dir !== 0) el.animate([{ transform: "translate(" + (dir * 14) + "px,0) scale(.7)", opacity: 0 }, { transform: "translate(0,0) scale(1)", opacity: 1 }], { duration: 320, easing: BUB_SPRING });
          else el.animate([{ transform: "scale(.7)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], { duration: 280, easing: BUB_SPRING });
        } else if (oldRect[c.key]) {
          var dx = oldRect[c.key].x - nx, dy = oldRect[c.key].y - ny;
          if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) el.animate([{ transform: "translate(" + dx + "px," + dy + "px)" }, { transform: "translate(0,0)" }], { duration: 340, easing: BUB_SPRING });
        }
        el._isNew = false;
      });
      // bubble
      var onSq = sqs.querySelector(".nw-sq.on");
      if (g.active && onSq) {
        if (!wasActive || !chip._bubOn) {
          placeBubble(chip, false);
          bub.animate([{ transform: bub.style.transform + " scale(.3)", opacity: 0 }, { transform: bub.style.transform + " scale(1.12)", opacity: 1, offset: .65 }, { transform: bub.style.transform + " scale(1)", opacity: 1 }], { duration: 380, easing: BUB_SOFT });
          chip.animate([{ transform: "scale(1)" }, { transform: "scale(1.06)", offset: .45 }, { transform: "scale(.985)", offset: .75 }, { transform: "scale(1)" }], { duration: 420, easing: BUB_SOFT });
        } else {
          bub.style.transition = "transform .42s " + BUB_SPRING + ", width .3s " + BUB_SOFT + ", opacity .2s";
          placeBubble(chip, true);
        }
        var qn = onSq.querySelector(".nw-qn") || onSq;
        if (prevKey !== onSq.getAttribute("data-k") || !wasActive) qn.animate([{ transform: "scale(.72)" }, { transform: "scale(1.18)", offset: .6 }, { transform: "scale(1)" }], { duration: 380, easing: BUB_SPRING });
        if (prevKey && prevKey !== onSq.getAttribute("data-k")) {
          var prevEl = sqs.querySelector('[data-k="' + prevKey + '"]:not(.nw-ghost) .nw-qn');
          if (prevEl) prevEl.animate([{ transform: "scale(1.08)" }, { transform: "scale(.94)", offset: .55 }, { transform: "scale(1)" }], { duration: 320, easing: BUB_SOFT });
        }
      } else {
        if (wasActive && bub.animate && chip._bubOn) bub.animate([{ opacity: 1, transform: bub.style.transform + " scale(1)" }, { opacity: 0, transform: bub.style.transform + " scale(.6)" }], { duration: 240, easing: BUB_SOFT });
        placeBubble(chip, false);
      }
    });
  }
  function carouselHTML() {
    var t = T(), n = st.slides.length;
    var dots = chipGroupsHTML();
    var slides = st.slides.map(function (sl, i) { return '<div class="nw-slide" data-nw-slide="' + i + '" role="group" aria-roledescription="slide" aria-label="' + esc(t.slide(i + 1, n)) + '"></div>'; }).join("");
    return '<section class="nw-car" id="nwCar" aria-roledescription="carousel" aria-label="News">' +
      '<div class="nw-nav" id="nwNav"><div class="nw-nh"><span class="nw-badge" id="nwBadge"></span><span class="nw-cnt2" id="nwCnt2" aria-live="polite"></span></div>' +
      '<div class="nw-dots" id="nwDots" role="group" aria-label="' + esc(t.slides) + '">' + dots + "</div>" +
      '<div class="nw-arrows">' + (advOf() ? advOf().html({ lang: LANG() }) : "") + '<button type="button" class="nw-play" id="nwPlay" data-nw-play></button><button type="button" class="nw-ib" data-nw-arrow="-1" aria-label="' + esc(t.prevSlide) + '">' + IC.prev + '</button><button type="button" class="nw-ib" data-nw-arrow="1" aria-label="' + esc(t.nextSlide) + '">' + IC.next + "</button></div></div>" +
      '<div class="nw-stage" id="nwStage"><div class="nw-prog" id="nwProg" aria-hidden="true"><i></i></div><div class="nw-track" id="nwTrack">' + slides + "</div></div></section>";
  }
  // NB-599: an empty bucket / topic shows Built's filter empty-state card (same markup + classes as .flt-empty on /: .es-ico check circle, heading, hint, "back to default" pill)
  var ES_CHECK = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function emptyHTML() {
    var t = T();
    var all = posts(), cleared = !st.marks.length && all.length > 0 && all.every(function (p) { return !!(S().hidden || {})[p.id]; });
    // Round 12: the Unseen view (default, or the Unseen filter alone) ran out while hidden stories exist: offer a one-tap jump to Hidden
    var unseenView = !st.marks.length || (st.marks.length === 1 && st.marks[0] === "unseen");
    var hid = unseenView ? all.filter(function (p) { return !!(S().hidden || {})[p.id] && (!st.theme || p.theme === st.theme); }).length : 0;
    var jump = hid ? '<button type="button" class="fe-go" data-nw-hidden>' + esc(t.viewHidden(hid)) + "</button>" : "";
    if (cleared) return '<div class="flt-empty glass nw-flt-empty"><div class="es-ico">' + ES_CHECK + '</div><h3>' + esc(t.huEmptyH) + '</h3><p>' + esc(t.huEmptyP) + '</p>' + jump + "</div>";
    return '<div class="flt-empty glass nw-flt-empty"><div class="es-ico">' + ES_CHECK + '</div><h3>' + esc(t.emptyH) + '</h3><p>' + esc(railOn() ? t.emptyPRail : t.emptyP) + '</p><div class="fe-btns">' + jump + '<button type="button" class="ghost-btn' + (jump ? " fe-alt" : "") + '" data-nw-reset>' + esc(t.emptyReset) + "</button></div></div>";
  }
  // Round 7: while the Hidden filter is on, a compact note above the wall explains the 24h auto-hide of unseen stories
  function syncHidNote(view) {
    var on = st.marks.indexOf("hidden") >= 0 && !document.body.classList.contains("feed-gated");
    var el = document.getElementById("hidNote");
    if (!on) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("p"); el.id = "hidNote"; el.className = "hid-note"; el.setAttribute("role", "note"); }
    if (el.textContent !== T().hidNote) el.textContent = T().hidNote;
    if (view.firstElementChild !== el) view.insertBefore(el, view.firstChild);
  }
  function render() {
    if (!api) return;
    var view = $("#view"); if (!view) return;
    document.body.classList.add("nw-on");
    var all = posts();
    var pool = all.filter(function (p) { return !(S().hidden || {})[p.id] || st.marks.indexOf("hidden") >= 0; });
    var vis = filterPosts(all, { theme: st.theme, marks: st.marks }, S());
    st.slides = packSlides(vis, { sort: st.sort, ref: pool });
    st.list = [].concat.apply([], st.slides.map(function (s) { return s.posts; }));
    st.tiers = heatTiers(pool);
    if (st.slide >= st.slides.length) st.slide = Math.max(0, st.slides.length - 1);
    if (st.openId) {
      var openP = byId(st.openId);
      if (openP) { renderDetailPage(openP, render.keepDetail); render.keepDetail = false; return; }
      st.openId = "";
    }
    document.body.classList.remove("is-detail");
    au.hover = false;
    view.innerHTML = (st.slides.length ? carouselHTML()
      : emptyHTML());
    syncHidNote(view);
    paintDock();
    layout();
  }
  function renderDetailPage(p, keep) {
    var view = $("#view"); if (!view) return;
    var y = keep ? window.scrollY : 0;
    document.body.classList.add("is-detail");
    view.innerHTML = detailHTML(p);
    fitMagSide();
    window.scrollTo(0, y);
  }
  function fitMagSide() {
    var m = document.querySelector(".mag-side");
    if (m) m.classList.toggle("nostick", m.offsetHeight > window.innerHeight - 100);
  }
  // the slide fills the room between the slim slide bar and the bottom dock (or the screen edge beside the desktop rail)
  function stageHeight(W, wide, stage) {
    var vh = window.innerHeight || 800, clamp = function (v, a, b) { return Math.max(a, Math.min(b, Math.round(v))); };
    var top = stage ? stage.getBoundingClientRect().top + (window.scrollY || 0) : 120;
    var inn = !railOn() && dk.el && dk.el.querySelector(".dock-in"), dockH = inn ? inn.getBoundingClientRect().height + 12 : 0;
    var room = vh - top - (railOn() ? 22 : dockH + 14);
    return W >= 1000 ? clamp(room, 480, 720) : wide ? clamp(room, 440, 720) : clamp(room, 420, 680);
  }
  function layout() {
    var stage = $("#nwStage"); if (!stage) return;
    var W = Math.floor(stage.clientWidth); if (!W) return;
    var wide = W >= 600, G = W >= 1000 ? 12 : 10, H = stageHeight(W, wide, stage);
    stage.style.height = H + "px";
    var maxT = Math.max.apply(null, st.list.map(traction)), els = stage.querySelectorAll(".nw-slide");
    st.slides.forEach(function (sl, si) {
      var rects = slideRects(sl.posts.map(traction), wide), html = "";
      sl.posts.forEach(function (p, i) {
        var q = rects[i], x = Math.round(q.x * (W + G)), y = Math.round(q.y * (H + G)), w = Math.round((q.x + q.w) * (W + G)) - x - G, h = Math.round((q.y + q.h) * (H + G)) - y - G;
        var ti = st.tiers[p.id] || { rank: 0, tier: "quiet", heat: 0 }, inf = { rank: ti.rank, tier: ti.tier, heat: ti.heat, share: traction(p) / maxT };
        var sz = sl.mega && sl.posts.length === 1 && w >= 600 && h >= 420 ? "hero" : sizeClass(w, h);
        var narrow = w < 300, short = !narrow && h < 300;
        html += '<div class="nw-tile t-' + inf.tier + " sz-" + sz + (narrow ? " nw-ar" : " nw-ac") + (short ? " nw-sh" : "") + (sl.posts.length === 1 ? " nw-solo" : "") + '" style="left:' + x + "px;top:" + y + "px;width:" + w + "px;height:" + h + "px;--heat:" + inf.heat.toFixed(3) + ";--tacc:" + acc(p) + '"><button type="button" class="nw-main" data-nw-id="' + p.id + '" aria-label="' + esc("@" + p.author_handle + " · " + cf(p, "title")) + '">' + tileInner(p, inf, sz, narrow, short) + "</button>" + actsHTML(p) + "</div>";
      });
      els[si].innerHTML = html;
    });
    fitTiles(stage);
    paintNav(true);
    dockLayout();
  }
  // never clip: shed the least important line by line until every tile's content fits. Order: product tags, summary to 2 lines,
  // takeaway to 2, summary to 1, takeaway to 1 (label off), headline lines, summary, headline size, takeaway, time, topic pill.
  // The headline, handle, time and the takeaway outlive the summary because they carry the story.
  function fitTiles(root) {
    root.querySelectorAll(".nw-tile").forEach(function (el) {
      var main = el.querySelector(".nw-main"), ft = el.querySelector(".nw-ft");
      var fits = function () {
        if (el.scrollHeight > el.clientHeight + 1) return false;
        if (!main || !ft) return true;
        var cs = getComputedStyle(main), ts = getComputedStyle(el);
        return ft.getBoundingClientRect().bottom <= el.getBoundingClientRect().bottom - (parseFloat(cs.paddingBottom) || 0) - (parseFloat(ts.paddingBottom) || 0) - (parseFloat(getComputedStyle(ft).marginBottom) || 0) + 1;
      };
      // product tags never wrap or get cut mid-chip: drop the chips that do not fit on the row
      var tg0 = el.querySelector(".nw-tags");
      if (tg0) { var lim = tg0.getBoundingClientRect().right + 0.5, ch = tg0.children; for (var ci = ch.length - 1; ci >= 0; ci--) if (ch[ci].getBoundingClientRect().right > lim) ch[ci].remove(); if (!tg0.children.length) tg0.remove(); }
      if (fits()) return;
      var g = el.querySelector(".nw-g"), h = el.querySelector(".nw-h"), ago_ = el.querySelector(".nw-ago"), wy = el.querySelector(".nw-wy"), wt = el.querySelector(".nw-wyt"), tg = el.querySelector(".nw-tags");
      var clamp = function (n, to, min) { var c = parseInt(getComputedStyle(n).webkitLineClamp, 10) || 2; while (!fits() && c > min && c > to) { c--; n.style.webkitLineClamp = c; } };
      if (tg) tg.remove();
      if (g) clamp(g, 2, 2);
      if (!fits() && wt) clamp(wt, 2, 2);
      if (!fits() && g) clamp(g, 1, 1);
      if (!fits() && wt) { clamp(wt, 1, 1); if (!fits()) { var wl = el.querySelector(".nw-wyl"); if (wl) wl.remove(); } }
      if (!fits() && h) { var hl = parseInt(getComputedStyle(h).webkitLineClamp, 10) || 3; while (!fits() && hl > 2) { hl--; h.style.webkitLineClamp = hl; } }
      if (!fits() && g) g.remove();
      if (!fits() && h) { var fs = parseFloat(getComputedStyle(h).fontSize); while (!fits() && fs > 13) { fs -= 1; h.style.fontSize = fs + "px"; } }
      if (!fits() && wy) wy.remove();
      if (!fits() && ago_) ago_.remove();
      if (!fits()) { var pill = el.querySelector(".nw-pill"); if (pill) pill.remove(); }
    });
  }
  function relayoutSoon() { if (st.raf) return; st.raf = requestAnimationFrame(function () { st.raf = 0; layout(); }); }


  // ---------- auto-advance ----------
  function curDur() { var sl = st.slides[st.slide]; return slideDuration(sl ? sl.posts.length : 0); }
  function paintProg() {
    var pr = $("#nwProg"); if (!pr) return;
    var one = st.slides.length <= 1;
    pr.hidden = one;
    var i = pr.firstElementChild; if (i) i.style.transform = "scaleX(" + Math.min(1, au.elapsed / curDur()).toFixed(4) + ")";
    pr.classList.toggle("hold", !!au.reason);
  }
  function paintPlay() {
    var b = $("#nwPlay"); if (!b) return;
    var t = T(), one = st.slides.length <= 1;
    b.hidden = one;
    var ad = $("#nwNav .adv"); if (ad) ad.hidden = one;
    b.classList.toggle("paused", au.user);
    b.setAttribute("aria-pressed", String(!au.user));
    var tip = au.user ? t.autoPlay : t.autoPause;
    b.title = tip; b.setAttribute("aria-label", tip);
    b.innerHTML = (au.user ? IC.play : IC.pause) + (au.user ? "<span>" + esc(t.paused) + "</span>" : "");
  }
  function toggleAuto() {
    if (st.slides.length <= 1) return;
    au.user = !au.user; au.pref = au.user; saveUi();
    paintPlay(); paintProg();
  }
  function autoFlags() { return { slides: st.slides.length, user: au.user, hover: au.hover, modal: !!st.openId, search: sr.open, blocked: !!(api && api.blocked && api.blocked()) || !!(advOf() && advOf().isOpen()), hidden: document.hidden }; }
  function autoLoop(ts) {
    au.raf = requestAnimationFrame(autoLoop);
    var dt = au.last ? ts - au.last : 0; au.last = ts;
    if (!api || !st.slides.length) return;
    var reason = autoPauseReason(autoFlags());
    if (!reason) { var r = autoTick(au.elapsed, dt, curDur()); au.elapsed = r.elapsed; if (r.advance) { setSlide(st.slide + 1); return; } }
    if (reason !== au.reason) { au.reason = reason; paintProg(); } else paintProg();
  }

  // ---------- carousel ----------
  function paintNav(instant) {
    var track = $("#nwTrack"); if (!track) return;
    var n = st.slides.length, i = Math.max(0, Math.min(n - 1, st.slide)), sl = st.slides[i];
    st.slide = i;
    if (instant) track.style.transition = "none";
    track.style.transform = "translate3d(" + -i * 100 + "%,0,0)";
    if (instant) { void track.offsetWidth; track.style.transition = ""; }
    document.querySelectorAll("#nwTrack .nw-slide").forEach(function (el, k) { var cur = k === i; el.classList.toggle("on", cur); el.setAttribute("aria-hidden", cur ? "false" : "true"); if (cur) el.removeAttribute("inert"); else el.setAttribute("inert", ""); });
    var dotsEl = $("#nwDots"); if (dotsEl) syncChips(!instant); // NB-628: chips update in place so the bubble, pops and window slides can animate
    var badge = $("#nwBadge"); if (badge && sl) { badge.style.setProperty("--tacc", slideAcc(sl)); badge.textContent = slideLabel(sl); }
    var c = $("#nwCnt2"); if (c) c.textContent = (i + 1) + " / " + n;
    document.querySelectorAll("#nwNav [data-nw-arrow]").forEach(function (b) { b.disabled = n < 2; });
    paintPlay(); paintProg();
    var onG = $("#nwDots .nw-grp.on"); if (onG && onG.scrollIntoView && $("#nwDots").scrollWidth > $("#nwDots").clientWidth + 1) { var dd = $("#nwDots"); dd.scrollLeft = onG.offsetLeft - (dd.clientWidth - onG.offsetWidth) / 2; }
  }
  function setSlide(i, instant) {
    var n = st.slides.length; if (!n) return;
    st.slide = ((i % n) + n) % n;
    au.elapsed = 0; // any slide change (arrows, dots, swipe, keys, auto) restarts the timer
    paintNav(!!instant);
  }
  function slideOf(id) { for (var i = 0; i < st.slides.length; i++) for (var j = 0; j < st.slides[i].posts.length; j++) if (st.slides[i].posts[j].id === id) return i; return -1; }

  // Round 5: link titles are stored in Korean by the collector ("관련 X 글" and similar labels). In EN mode show an English label instead.
  var LINK_LABEL_EN = [
    [/^관련 X 글$/, function () { return T().relatedX; }],
    [/^인용된 원글$/, function () { return "Quoted original post"; }],
    [/^인용된 (.+) 논평$/, function (m) { return "Quoted commentary by " + m[1]; }],
    [/^(.+) 전체 영상$/, function (m) { return m[1] + " full video"; }],
    [/^(.+) 원문 포스트$/, function (m) { return m[1] + " original post"; }],
    [/^(.+) 공식 공지$/, function (m) { return m[1] + " official announcement"; }],
    [/^(.+) 공식 스레드$/, function (m) { return m[1] + " official thread"; }],
    [/^(.+) 심층 분석$/, function (m) { return m[1] + " deep dive"; }],
    [/^(.+) 결산 스레드$/, function (m) { return m[1] + " recap thread"; }],
    [/^(.+) 스레드$/, function (m) { return m[1] + " thread"; }],
    [/^(.+) 발표$/, function (m) { return m[1] + " announcement"; }],
    [/^(.+) 안내$/, function (m) { return m[1] + " announcement"; }],
    [/^(.+) 논문$/, function (m) { return m[1] + " paper"; }],
    [/^(.+) 원문$/, function (m) { return m[1] + " original"; }]
  ];
  function linkTitle(l, lang) {
    var t = String((l && l.title) || "");
    if (t === "관련 X 글") return lang === "en" ? T().relatedX : t;
    if (lang !== "en" || !/[가-힣]/.test(t)) return t;
    for (var i = 0; i < LINK_LABEL_EN.length; i++) {
      var m = t.match(LINK_LABEL_EN[i][0]);
      if (m) { var out = LINK_LABEL_EN[i][1](m).replace(/연구/g, "research"); if (!/[가-힣]/.test(out)) return out; }
    }
    return t; // a real Korean source headline stays as the source wrote it
  }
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
  // ---------- detail ----------
  function mediaPack(p, hfFn) {
    hfFn = hfFn || hf;
    var ms = (p.media || []).filter(function (m) { return m && (m.hf_path || m.x_url); });
    if (!ms.length) return { html: "", gallery: false };
    var m = ms[0];
    if (m.type === "video" || m.type === "gif") {
      return { html: '<video controls playsinline muted autoplay loop preload="metadata" src="' + esc(hfFn(m.hf_path) || m.x_url) + '" poster="' + esc(hfFn(m.poster_hf_path) || m.poster_x_url || "") + '"' + (m.x_url ? ' data-fb="' + esc(m.x_url) + '"' : "") + "></video>", gallery: false };
    }
    var imgs = dropSkinnySlices(ms.filter(function (x) { return x.type !== "video" && x.type !== "gif"; }));
    if (!imgs.length) return { html: "", gallery: false };
    if (imgs.length === 1) {
      return { html: '<img alt="" decoding="async" src="' + esc(hfFn(imgs[0].hf_path) || imgs[0].x_url) + '"' + (imgs[0].x_url ? ' data-fb="' + esc(imgs[0].x_url) + '"' : "") + ">", gallery: false };
    }
    return { html: '<div class="imgs">' + imgs.slice(0, 8).map(function (x) { return '<img alt="" loading="lazy" src="' + esc(hfFn(x.hf_path) || x.x_url) + '"' + (x.x_url ? ' data-fb="' + esc(x.x_url) + '"' : "") + ">"; }).join("") + "</div>", gallery: true };
  }
  function mediaHTML(p) { return mediaPack(p).html; }
  // Built-style magazine detail: sticky dnav, centered headline, full-width media, main column + reactions sidebar.
  // News insights (facts, numbered insights, caveats, why, sources, adapted post) stay in the main column.
  function magDetailHTML(p, o) {
    o = o || {};
    var lang = o.lang === "en" ? "en" : "ko", t = I18N[lang];
    var m = metricsOf(p), mk = o.marks || { liked: false, saved: false, hidden: false };
    var list = o.list || [p], i = list.indexOf(p), n = list.length;
    if (i < 0) { i = list.findIndex(function (x) { return x && x.id === p.id; }); }
    if (i < 0) { i = 0; n = Math.max(n, 1); }
    var info = (o.tiers && o.tiers[p.id]) || { tier: "quiet", rank: 0 };
    var text = (lang === "ko" ? p.said_ko : p.said_en) || p.said_ko || p.said_en || "";
    var title = (lang === "en" && p.title_en) || p.title_ko || p.title_en || "";
    var gist = (lang === "en" && p.gist_en) || p.gist_ko || p.gist_en || "";
    var why = (lang === "en" && p.why_en) || p.why_ko || p.why_en || "";
    var theme = (t.themes && t.themes[p.theme]) || p.theme || "";
    var when = o.time || p.posted_at_kst || "";
    var hfFn = o.hf || hf;
    var xPill = p.url ? '<a class="nw-lk nw-lkx" href="' + esc(p.url) + '" target="_blank" rel="noopener">' + IC.ext + "<b>" + esc(t.xPost) + "</b></a>" : "";
    var relX = t.relatedX || (lang === "en" ? "Related X posts" : "관련 X 글");
    var links = xPill + dedupeLinks((p.links || []).filter(function (l) { return l && l.url; })).slice(0, 4).map(function (l) { return '<a class="nw-lk" href="' + esc(l.url) + '" target="_blank" rel="noopener">' + IC.ext + "<b>" + esc(chipHost(l)) + "</b>" + (function () { var lt = linkTitle(l, lang); if (lang === "en" && lt === "관련 X 글") lt = relX; lt = xChipLabel(l.url, lt, relX); return lt ? "<span>" + esc(lt.length > 46 ? lt.slice(0, 45) + "…" : lt) + "</span>" : ""; })() + "</a>"; }).join("");
    var media = mediaPack(p, hfFn), ins = insightHTML(p, lang);
    var who = p.author_name || p.author_handle || "?";
    return '<nav class="dnav glass">' +
        '<button type="button" class="ghost-btn" data-nw-close aria-label="' + esc(t.back) + '">' + IC.back + "<span>" + esc(t.back) + "</span></button>" +
        '<span class="pos">' + (n ? "<b>" + (i + 1) + "</b> / " + n : "") + "</span>" +
        '<button type="button" class="ghost-btn" data-nw-share>' + IC.share + "<span>" + esc(t.share) + "</span></button>" +
        '<button type="button" class="ghost-btn" data-nw-step="-1"' + (i <= 0 ? " disabled" : "") + ' aria-label="' + esc(t.prev) + '">' + IC.prev + "<span>" + esc(t.prev) + "</span></button>" +
        '<button type="button" class="ghost-btn" data-nw-step="1"' + (i < 0 || i >= n - 1 ? " disabled" : "") + ' aria-label="' + esc(t.next) + '"><span>' + esc(t.next) + "</span>" + IC.next + "</button></nav>" +
      '<article class="mag nw-mag' + (media.html ? "" : " nomedia") + (ins ? " has-ins" : " no-ins") + '" style="--acc:' + (THEME_ACC[p.theme] || "#8f98ff") + ";--tacc:" + (THEME_ACC[p.theme] || "#8f98ff") + '">' +
        '<header class="mag-head">' +
          '<div class="kicker"><i class="tdot"></i>' + esc(theme) + (info.tier === "hot" ? " · " + esc(t.rank(info.rank)) : "") + "</div>" +
          '<h1 class="mag-title" id="nwTitle">' + esc(title) + "</h1>" +
          (gist ? '<p class="mag-lede">' + esc(gist) + "</p>" : "") +
          '<div class="byline"><span class="by-who"><span class="avatar">' + esc(String(who).slice(0, 1).toUpperCase()) + "</span><span><b>" + esc(p.author_name || "") + "</b> @" + esc(p.author_handle || "") + "</span></span>" +
            (when ? '<span class="dotsep">' + esc(when) + "</span>" : "") +
            '<span class="by-pills"><span class="pill">' + esc(theme) + "</span>" + (mk.liked ? '<span class="pill like">' + IC.heart + esc(t.like) + "</span>" : "") + "</span></div>" +
        "</header>" +
        (media.html ? '<figure class="mag-media' + (media.gallery ? " gallery" : "") + '">' + media.html + (media.gallery ? "" : "") + "</figure>" : "") +
        '<div class="mag-body">' +
          '<div class="mag-main">' + ins +
            (why ? '<blockquote class="pull"><span class="sec-label">' + esc(t.why) + "</span><p>" + esc(why) + "</p></blockquote>" : "") +
            (links ? '<section class="mag-sec"><h3 class="sec-label">' + esc(t.srcs) + '</h3><div class="nw-links">' + links + "</div></section>" : "") +
            (text ? '<section class="mag-sec"><div class="tr-box"><div class="tr-head"><h3 class="sec-label">' + esc(t.orig) + '</h3></div><div class="orig">' + esc(text) + "</div></div>" +
              (p.url ? '<a class="big-link" href="' + esc(p.url) + '" target="_blank" rel="noopener">' + esc(t.viewOnX) + " " + IC.ext + "</a>" : "") + "</section>" : (p.url ? '<section class="mag-sec"><a class="big-link" href="' + esc(p.url) + '" target="_blank" rel="noopener">' + esc(t.viewOnX) + " " + IC.ext + "</a></section>" : "")) +
          "</div>" +
          '<aside class="mag-side">' +
            '<div class="side-card glass"><h3 class="sec-label">' + esc(t.reactions) + '</h3><div class="metrics">' +
              [[t.likes, m.likes, IC.heart], [t.bookmarks, m.bookmarks, IC.bm], [t.reposts, m.reposts, IC.rp]].map(function (row, idx) {
                return '<div class="metric"><span class="mi">' + row[2] + "</span><b" + exactTitle(row[1]) + ">" + fmtCompact(row[1]) + "</b><span>" + esc(row[0]) + "</span></div>";
              }).join("") +
            "</div></div>" +
            '<div class="side-card glass share-card"><button type="button" class="big-share" data-nw-share>' + IC.share + "<span>" + esc(t.shTitle) + "</span></button></div>" +
            '<div class="side-card glass"><h3 class="sec-label">' + esc(t.myMarks) + '</h3><div class="mark-btns">' +
              '<button type="button" class="act like' + (mk.liked ? " on" : "") + '" data-nw-mark="liked" aria-pressed="' + mk.liked + '">' + IC.heart + "<span>" + esc(mk.liked ? t.unlike : t.like) + "</span></button>" +
              '<button type="button" class="act save' + (mk.saved ? " on" : "") + '" data-nw-mark="saved" aria-pressed="' + mk.saved + '">' + IC.bm + "<span>" + esc(mk.saved ? t.unsave : t.save) + "</span></button>" +
              '<button type="button" class="act hide' + (mk.hidden ? " on" : "") + '" data-nw-mark="hidden" aria-pressed="' + mk.hidden + '">' + IC.hide + "<span>" + esc(mk.hidden ? t.unhide : t.hide) + "</span></button>" +
            "</div></div>" +
          "</aside>" +
        "</div>" +
      "</article>";
  }
  function detailHTML(p) {
    return magDetailHTML(p, { lang: LANG(), marks: markOf(S(), p), list: st.list, tiers: st.tiers, time: timeOf(p), hf: hf });
  }
  function openDetail(id, fromHash) {
    var p = byId(id); if (!p) return;
    if (st.list.indexOf(p) < 0) st.list = st.list.concat([p]);
    if (!st.openId) st.lastFocus = document.activeElement;
    st.openId = id;
    var si = slideOf(id); if (si >= 0) st.slide = si;
    var s = S(); if (s.seen) { s.seen[id] = Date.now(); api.persist(); }
    if (!fromHash && location.hash !== "#n=" + id && location.hash !== "#p=" + id) { history.pushState({ nw: id }, "", location.pathname + location.search + "#n=" + id); st.pushed = true; }
    render();
    var f = document.querySelector(".dnav [data-nw-close]"); if (f) f.focus({ preventScroll: true });
  }
  function closeDetail(fromHash) {
    var view = $("#view");
    if (view) view.querySelectorAll("video").forEach(function (v) { try { v.pause(); } catch (e) { /* ignore */ } });
    st.openId = "";
    document.body.classList.remove("is-detail");
    if (!fromHash && /^#[np]=/.test(location.hash)) {
      if (st.pushed) { st.pushed = false; Back.back(); }
      else history.replaceState(null, "", location.pathname + location.search);
    }
    render();
    var back = st.lastFocus; st.lastFocus = null;
    if (back && document.contains(back) && back.focus) back.focus({ preventScroll: true });
    relayoutSoon();
  }
  function step(d) {
    var n = st.list.length; if (n < 2 || !st.openId) return;
    var i = st.list.findIndex(function (p) { return p.id === st.openId; });
    var j = i + d; if (j < 0 || j >= n) return;
    var nx = st.list[j];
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
    if (kind === "hidden" && on) showUndo(p.id);
    else if (on && api.toast) api.toast(kind === "liked" ? t.liked : t.saved);
    render.keepDetail = true;
    openDetail(p.id, true);
  }
  function share(id) {
    var p = byId(id || st.openId); if (!p) return;
    if (api && api.share) return api.share(p.id); // app.js share sheet (same as Built)
    return copyLink(p);
  }
  var shareManifest = null;
  async function loadShareManifest() {
    if (shareManifest !== null) return shareManifest;
    try { var r = await fetch("/news/p/manifest.json", { cache: "no-cache" }); shareManifest = r.ok ? (await r.json()).posts || {} : {}; } catch (e) { shareManifest = {}; }
    return shareManifest;
  }
  async function copyLink(p) {
    var url = shareUrlOf(p.id, LANG(), location.origin, await loadShareManifest()), title = cf(p, "title");
    try { if (navigator.share && matchMedia("(pointer: coarse)").matches) { await navigator.share({ title: title, url: url }); return; } } catch (e) { return; }
    try { await navigator.clipboard.writeText(url); } catch (e) {
      var ta = document.createElement("textarea"); ta.value = url; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch (e2) { /* ignore */ } ta.remove();
    }
    if (api.toast) api.toast(T().copied);
  }
  function onModalClick(e) {
    var b = e.target.closest("[data-nw-close],[data-nw-step],[data-nw-mark],[data-nw-share]");
    if (!b) return;
    if (b.hasAttribute("data-nw-close")) return closeDetail();
    if (b.hasAttribute("data-nw-step")) return step(+b.getAttribute("data-nw-step"));
    if (b.hasAttribute("data-nw-mark")) return setMark(b.getAttribute("data-nw-mark"));
    if (b.hasAttribute("data-nw-share")) return share(st.openId);
  }

  // ---------- search ----------
  function openSearch() {
    if (sr.open || (api.blocked && api.blocked())) return;
    if (st.openId) closeDetail();
    closePop();
    sr.open = true; sr.sel = 0; Back.open("search", function () { closeSearch(true); });
    var ffb = $("#nwFind"); if (ffb) ffb.setAttribute("aria-expanded", "true");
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
      var r = e.target.closest("[data-nw-hit]"); if (r) { var id = r.getAttribute("data-nw-hit"); closeSearch(); Back.after(function () { openDetail(id); }); }
    });
    paintRes();
  }
  function closeSearch() {
    var el = $("#nwSearch"); sr.open = false; Back.closed("search");
    if (el) { el.classList.remove("on"); setTimeout(function () { el.remove(); }, 180); }
    document.documentElement.classList.remove("nw-lock");
    var fb = $("#nwFind"); if (fb) { fb.setAttribute("aria-expanded", "false"); fb.focus({ preventScroll: true }); }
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


  // ---------- one-tap triage on tiles ----------
  var toastT = 0;
  function showUndo(id) {
    var el = $("#nwToast");
    if (!el) { el = document.createElement("div"); el.id = "nwToast"; el.className = "nw-toast"; el.setAttribute("role", "status"); document.body.appendChild(el); el.addEventListener("click", function (e) { if (e.target.closest("[data-nw-undo]")) { if (huUndo) undoHideAllUnseen(); else undoHide(el.getAttribute("data-id")); } }); }
    var t = T();
    el.setAttribute("data-id", id); huUndo = null;
    el.innerHTML = '<span class="nw-tx">' + IC.x + "</span><span>" + esc(t.hideToast) + "</span><button type=\"button\" data-nw-undo>" + esc(t.undoT) + "</button>";
    el.hidden = false; el.classList.remove("in"); void el.offsetWidth; el.classList.add("in");
    clearTimeout(toastT); toastT = setTimeout(hideUndo, 4000);
  }
  function hideUndo() { var el = $("#nwToast"); if (el) el.hidden = true; }
  function undoHide(id) {
    var s = S(); if (s.hidden && s.hidden[id]) { delete s.hidden[id]; api.persist(); }
    clearTimeout(toastT); hideUndo();
    if (st.openId === id) openDetail(id, true);
    render();
  }
  function refreshBar() { paintDock(); }
  function onAct(btn) {
    var kind = btn.getAttribute("data-nw-act"), id = btn.getAttribute("data-nw-pid"), p = byId(id); if (!p) return;
    var on = toggleMark(S(), kind, id, Date.now()); api.persist();
    if (kind === "hidden" && on) showUndo(id);
    var leaves = !stillMatches(p, { theme: st.theme, marks: st.marks }, S());
    var tile = btn.closest(".nw-tile");
    if (leaves && tile) { tile.classList.add("nw-out"); refreshBar(); setTimeout(function () { render(); }, 240); return; }
    if (leaves) { render(); return; }
    btn.classList.toggle("on", on); btn.setAttribute("aria-pressed", String(on));
    btn.classList.remove("pop"); void btn.offsetWidth; btn.classList.add("pop");
    refreshBar();
  }

  // "hide all unseen": every story with no reaction yet (not liked, saved or hidden), the same bucket as the unseen filter. Stored as the usual hidden mark.
  var HU_IC = '<svg class="dk-svg hu-svg" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6.5h16"/><path d="M6 12h8"/><path d="M7.5 17.5h5"/><path d="M15.5 15.5l5 5M20.5 15.5l-5 5"/></svg>';
  var huUndo = null;
  function huUnseen(p) { var m = markOf(S(), p); return !m.hidden && !m.liked && !m.saved; }
  function huToast(msg, undo) {
    var el = $("#nwToast");
    if (!el) { el = document.createElement("div"); el.id = "nwToast"; el.className = "nw-toast"; el.setAttribute("role", "status"); document.body.appendChild(el); el.addEventListener("click", function (e) { if (e.target.closest("[data-nw-undo]")) { if (huUndo) undoHideAllUnseen(); else undoHide(el.getAttribute("data-id")); } }); }
    el.removeAttribute("data-id");
    el.innerHTML = '<span class="nw-tx">' + (undo ? IC.x : "") + "</span><span>" + esc(msg) + "</span>" + (undo ? '<button type="button" data-nw-undo>' + esc(T().undoT) + "</button>" : "");
    el.hidden = false; el.classList.remove("in"); void el.offsetWidth; el.classList.add("in");
    clearTimeout(toastT); toastT = setTimeout(hideUndo, undo ? 6000 : 2400);
  }
  function hideAllUnseen() {
    var ids = posts().filter(huUnseen).map(function (p) { return p.id; });
    if (!ids.length) { huUndo = null; huToast(T().huNone, false); return; }
    var s = S(); s.hidden = s.hidden || {};
    var now = Date.now(); ids.forEach(function (id) { s.hidden[id] = now; });
    api.persist();
    huUndo = ids;
    st.slide = 0; au.elapsed = 0;
    render();
    huToast(T().huDone(ids.length), true);
  }
  function undoHideAllUnseen() {
    if (!huUndo) return;
    var s = S(); huUndo.forEach(function (id) { if (s.hidden) delete s.hidden[id]; });
    huUndo = null; api.persist();
    clearTimeout(toastT); hideUndo();
    st.slide = 0; au.elapsed = 0;
    render();
  }

  // ---------- events ----------
  function onViewClick(e) {
    if (st.openId) return onModalClick(e);
    if (sw.swiped) { sw.swiped = false; return; }
    var tsh = e.target.closest("[data-nw-tshare]");
    if (tsh) { e.stopPropagation(); e.preventDefault(); return share(tsh.getAttribute("data-nw-tshare")); }
    var act = e.target.closest("[data-nw-act]");
    if (act) { e.stopPropagation(); e.preventDefault(); return onAct(act); }
    var pl = e.target.closest("[data-nw-play]");
    if (pl) return toggleAuto();
    var tile = e.target.closest("[data-nw-id]");
    if (tile) return openDetail(tile.getAttribute("data-nw-id"));
    var go = e.target.closest("[data-nw-go],[data-nw-arrow]");
    if (go) { if (go.hasAttribute("data-nw-go")) setSlide(+go.getAttribute("data-nw-go")); else setSlide(st.slide + +go.getAttribute("data-nw-arrow")); return; }
    var hb = e.target.closest("[data-nw-hidden]");
    if (hb) { st.marks = ["hidden"]; saveUi(); st.slide = 0; au.elapsed = 0; render(); return; } // Round 12: jump straight to the Hidden filter
    var b = e.target.closest("[data-nw-reset]");
    if (!b) return;
    st.theme = ""; st.marks = [];
    saveUi();
    st.slide = 0; au.elapsed = 0;
    render();
  }
  // touch swipe on the stage: a clear horizontal drag flips the slide, and the click that ends it is swallowed
  // Controls Round 1: same finger-follow + quick flick as Built / Papers, via the shared swipe.js (OPSwipe).
  // The current slide follows the finger (translate, independent of the track's transform); vertical moves stay with the page / pull-down.
  var sw = { swiped: false };
  function bindSwipe(view) {
    var SW = root.OPSwipe;
    if (!SW) { // fallback: the old release-only swipe
      var o = { x: 0, y: 0, on: false };
      view.addEventListener("touchstart", function (e) { var t = e.touches[0]; o.on = !!(t && e.target.closest && e.target.closest("#nwStage")) && e.touches.length === 1; o.x = t ? t.clientX : 0; o.y = t ? t.clientY : 0; sw.swiped = false; }, { passive: true });
      view.addEventListener("touchend", function (e) {
        if (!o.on) return; o.on = false;
        var t = e.changedTouches[0]; if (!t) return;
        var dx = t.clientX - o.x, dy = t.clientY - o.y;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) { sw.swiped = true; setSlide(st.slide + (dx < 0 ? 1 : -1)); setTimeout(function () { sw.swiped = false; }, 350); }
      }, { passive: true });
      return;
    }
    SW.bind(view, {
      stage: function (t) { return t.closest && st.slides.length > 1 ? t.closest("#nwStage") : null; },
      card: function () { return $("#nwTrack .nw-slide.on"); },
      blocked: function () { return !!st.openId || sr.open || !!(api && api.blocked && api.blocked()) || !!document.querySelector("#gd, #lb:not([hidden]), #shareModal:not([hidden]), #syncModal:not([hidden]), .mk-root:not([hidden]), #brandSwMenu:not([hidden])"); },
      step: function (d) { setSlide(st.slide + d); },
      motionOK: function () { try { return !matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return true; } }
    });
  }
  function onKey(e) {
    if (api.blocked && api.blocked()) return;
    if (dk.pop && e.key === "Escape") { e.preventDefault(); closePop(true); return; }
    if (sr.open) {
      if (e.key === "Escape") { e.preventDefault(); closeSearch(); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); var n = Math.min(30, sr.res.length); if (n) { sr.sel = (sr.sel + (e.key === "ArrowDown" ? 1 : -1) + n) % n; paintRes(); var on = $("#nwRes .nw-hit.on"); if (on) on.scrollIntoView({ block: "nearest" }); } }
      else if (e.key === "Enter") { var p = sr.res[sr.sel]; if (p) { e.preventDefault(); closeSearch(); openDetail(p.id); } }
      return;
    }
    if (st.openId) {
      if (e.key === "Escape") { e.preventDefault(); closeDetail(); }
      else if (e.key === "ArrowLeft" && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target.closest && e.target.closest("video"))) { e.preventDefault(); step(-1); }
      else if (e.key === "ArrowRight" && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target.closest && e.target.closest("video"))) { e.preventDefault(); step(1); }
      return;
    }
    if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable]")) return;
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && st.slides.length > 1) { e.preventDefault(); setSlide(st.slide + (e.key === "ArrowRight" ? 1 : -1)); return; }
    if (e.key === " " && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target.closest && e.target.closest("button, a, summary, video, [role=button]")) && st.slides.length > 1) { e.preventDefault(); toggleAuto(); return; }
    if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); openSearch(); }
  }
  function readHash() {
    var id = hashId(location.hash);
    return id && byId(id) ? id : "";
  }
  function onHash() {
    var id = readHash();
    if (id && id !== st.openId) openDetail(id, true);
    else if (!id && st.openId) { st.pushed = false; closeDetail(true); }
  }

  // the "?" guide: app.js draws it; these are the carousel's targets and notes
  function guideSpecs(o) {
    var G = T().guide, mk = o.mk, bx = o.bx, one = o.one, rail = railOn();
    // NB-598: a doodle only points at something that is on screen, not covered by the bottom dock and not clipped by the viewport
    var dockTop = !rail && dk.el && dk.el.querySelector(".dock-in") ? dk.el.querySelector(".dock-in").getBoundingClientRect().top : innerHeight;
    var inView = function (el) { if (!el) return null; var r = el.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight ? el : null; };
    var slideTiles = document.querySelectorAll("#nwTrack .nw-slide.on .nw-tile");
    var tiles = Array.prototype.slice.call(slideTiles).filter(function (el) { var r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight - 70 && r.height < innerHeight * 0.7; });
    var pillIn = Array.prototype.slice.call(document.querySelectorAll("#nwTrack .nw-slide.on .nw-acts3")).filter(function (el) { var r = el.getBoundingClientRect(); return r.top >= 70 && r.bottom <= dockTop - 6; })[0] || null;
    var s = {
      wall: mk("wall", [bx(tiles[0] || null, "y", 6)], G.wall, { sides: ["inside", "right", "below"], mw: 320 }),
      nav: mk("nav", [bx(one("#nwNav"), "m", 6)], G.nav, { sides: ["below", "above"], mw: 320 }),
      auto: mk("auto", [bx(one("#nwPlay"), "y", 5)], o.mobile ? G.autoM : G.auto, { sides: ["above", "below", "left"], mw: 300 }),
      triage: mk("triage", [bx(pillIn, "p", 5)], G.triage, { sides: ["above", "left", "inside"], mw: 300 }),
      themes: mk("themes", [bx(one("#nwDockFlt"), "p", 6)], G.themes, { sides: rail ? ["right"] : ["above"], mw: 300 }),
      controls: mk("controls", [bx(one("#nwDockMarks"), "m", 6)], G.controls, { sides: rail ? ["right"] : ["above"], mw: 300 }),
      find: mk("find", [bx(one("#nwFind"), "y", 6)], G.find, { sides: rail ? ["right", "below"] : ["above"], mw: 240 }),
      sync: mk("sync", [bx(inView(one("#syncBtn")), "m", 6)], G.sync, { sides: ["left", "below"], mw: 320 }),
      lang: mk("lang", [bx(inView(one("#langToggle")), "p", 6)], G.lang, { sides: ["below", "left"], mw: 200 })
    };
    if (!o.mobile && innerWidth < 1000) { s.wall.sides = ["inside", "below"]; s.nav.sides = ["below"]; }
    // Fold-width / phone screens get fewer notes so nothing covers a target; the bottom dock gets one note (its whole pill set)
    if (!rail) s.controls = mk("controls", [bx(one("#nwDockMarks"), "m", 6), bx(one("#nwDockTools"), "p", 6)], G.dockAll, { sides: ["above"], mw: 230 });
    // on the rail the topic / sort button and search share one note (two separate ones do not fit side by side)
    if (rail) s.themes = mk("themes", [bx(one("#nwDockTools"), "p", 6)], G.tools, { sides: ["right", "below"], mw: 300 });
    // the slide bar and tile-pill notes go before the crowded top-right ones, so they get a free spot (and an arrow) instead of a leftover corner
    // a one-story slide has nothing to explain about "bigger tile = hotter" (the hero is the whole slide), so no wall note there
    if (slideTiles.length < 2) delete s.wall;
    // the two header buttons sit side by side, so on the rail they share one note (two notes had no room next to each other)
    if (rail) s.sync = mk("sync", [bx(inView(one("#syncBtn")), "m", 6), bx(inView(one("#langToggle")), "p", 6)], G.syncLang, { sides: ["left", "below"], mw: 360 });
    var order = rail ? ["controls", "themes", "sync", "auto", "triage", "wall"] : o.mobile ? ["controls", "auto", "triage", "wall", "sync", "lang"] : ["controls", "auto", "wall", "triage"];
    return order.map(function (k) { return s[k]; }).filter(function (x) { return x && x.boxes.length; });
  }
  function beforeGuide() { closePop(); if (sr.open) closeSearch(); if (st.openId) closeDetail(); window.scrollTo(0, 0); }

  function mount(a) {
    api = a;
    if (mounted) return;
    mounted = true;
    loadUi();
    if (advOf()) advOf().on(function () { au.elapsed = 0; paintPlay(); paintProg(); }); // a new pace restarts the running slide's timer
    var id = readHash(); if (id) st.openId = id;
    if (id && Back.seed(/^#n=/)) st.pushed = true; // a deep link: the bare view goes behind it, so Back returns to the wall
    var view = $("#view");
    view.addEventListener("click", onViewClick);
    var canHover = true; try { canHover = !matchMedia("(pointer: coarse)").matches; } catch (e) { /* ignore */ }
    if (canHover) {
      view.addEventListener("mouseover", function (e) { if (e.target.closest && e.target.closest("#nwStage")) au.hover = true; });
      view.addEventListener("mouseout", function (e) { if (au.hover && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest("#nwStage"))) au.hover = false; });
    }
    if (!au.raf) au.raf = requestAnimationFrame(autoLoop);
    bindSwipe(view);
    // Controls Round 2: horizontal two-finger trackpad swipe flips exactly one slide (shared swipe.js)
    if (root.OPSwipe && root.OPSwipe.bindWheel) root.OPSwipe.bindWheel({
      blocked: function () { return st.slides.length < 2 || !!st.openId || sr.open || !!(api && api.blocked && api.blocked()) || !!document.querySelector("#gd, #lb:not([hidden]), #shareModal:not([hidden]), #syncModal:not([hidden]), .mk-root:not([hidden]), #brandSwMenu:not([hidden])"); },
      step: function (d) { setSlide(st.slide + d); }
    });
    // Controls Round 3, 4 & 5: j/k/l/s/x/o on carousel + j/k/l/s/x inside detail + z/u undo
    if (root.OPSwipe && root.OPSwipe.bindKeys) root.OPSwipe.bindKeys({
      ctx: function () {
        var free = !sr.open && !dk.pop && !(api && api.blocked && api.blocked()) && !document.querySelector("#gd, #lb:not([hidden]), #shareModal:not([hidden]), #syncModal:not([hidden]), .mk-root:not([hidden]), #brandSwMenu:not([hidden])");
        var sl = st.slides[st.slide], nt = $("#nwToast");
        return { active: free && !!sl && !st.openId, detail: free && !!st.openId, multi: !!(sl && sl.posts.length > 1), canUndo: free && !!(nt && !nt.hidden && nt.querySelector("[data-nw-undo]")) };
      },
      run: function (a) {
        if (a === "undo") { if (huUndo) return undoHideAllUnseen(); var nt = $("#nwToast"); if (nt) undoHide(nt.getAttribute("data-id")); return; }
        if (st.openId) {
          if (a === "next") return step(1);
          if (a === "prev") return step(-1);
          if (a === "like") return setMark("liked");
          if (a === "save") return setMark("saved");
          if (a === "hide") return setMark("hidden");
          return;
        }
        if (a === "next") return setSlide(st.slide + 1);
        if (a === "prev") return setSlide(st.slide - 1);
        var sl = st.slides[st.slide]; if (!sl || sl.posts.length !== 1) return;
        var p = sl.posts[0];
        if (a === "open") return openDetail(p.id);
        var kind = a === "like" ? "liked" : a === "save" ? "saved" : "hidden";
        var btn = document.querySelector('#nwTrack .nw-slide.on [data-nw-act="' + kind + '"][data-nw-pid="' + p.id + '"]');
        if (btn) onAct(btn);
      }
    });
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDocDown, true);
    railOn(); try { railQ.addEventListener("change", function () { closePop(); relayoutSoon(); paintDock(); }); } catch (e) { /* ignore */ }
    var lastW = innerWidth;
    window.addEventListener("resize", function () { if (Math.abs(innerWidth - lastW) > 2) { lastW = innerWidth; relayoutSoon(); } dockLayout(); if (dk.pop) placePop(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayoutSoon);
    window.addEventListener("resize", function () { if (st.openId) fitMagSide(); });
  }

  core.mount = mount;
  core.render = render;
  core.onHash = onHash;
  core.guideSpecs = guideSpecs;
  core.beforeGuide = beforeGuide;
  core.isOpen = function () { return !!st.openId || sr.open; };
  core.openSearch = function () { openSearch(); };
  core.I18N = I18N;
  core.magDetailHTML = magDetailHTML;
  return core;
});
