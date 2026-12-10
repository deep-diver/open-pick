/* open-pick X: taste-based ordering ("추천 / For you"). Pure logic, no DOM, no network. Works in the browser and in node.
 *
 * Idea: the posts you liked or saved teach a small profile (tools/models, theme, category, author, media type and
 * a few keywords); hidden posts teach what to avoid. A post's taste score is how well its features match that
 * profile. The final order blends taste with popularity and freshness, and about one slot in four is an
 * exploration slot that deliberately shows something from a part of the feed you have not seen lately, so the
 * order never turns into a bubble. With fewer than MIN_SIGNALS marks the order is exactly the plain one.
 *
 * Everything is deterministic for a given (seed, offset): no Math.random, no clock unless passed in.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.OpenPickReco = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MIN_SIGNALS = 3;   // fewer marks than this: behave exactly like the plain order
  const EXPLORE = 0.25;    // share of slots reserved for exploration
  const MAX_TILT = 0.7;    // largest weight of taste in the blend
  const W = { tool: 0.30, theme: 0.18, cat: 0.17, kw: 0.17, author: 0.10, media: 0.08 };
  const SRC_W = { liked: 1, saved: 1.2 };
  const NEG_W = 1.2;       // a hide counts a bit more than a like
  const HALF_LIFE_DAYS = 3;

  const num = (v) => (typeof v === "number" && isFinite(v) ? v : 0);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // ---------- small deterministic hash ----------
  function hash32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    h ^= h >>> 15; h = Math.imul(h, 2246822507) >>> 0; h ^= h >>> 13; h = Math.imul(h, 3266489909) >>> 0; h ^= h >>> 16;
    return h >>> 0;
  }
  const rnd = (...parts) => hash32(parts.join("|")) / 4294967296;

  // ---------- features ----------
  const EN_STOP = new Set(("the and for with that this from have has had was were are not but you your its it's into over just than then them they their about after before more most some such only also very can could would should will what when where which while who how why out off one two all any each made make makes making used using use new first like get got now via per without within across been being both does done into onto other our own same too up down yet still even ever many much few honestly really actually literally pretty super here there people thing things something everything anything every need want works work working worked built build building ones every always never gets going gone think thought know looks look looked looking take takes took lets let's don't doesn't didn't isn't it's i'm i've i'll you're we're they're that's").split(/\s+/));
  const KO_STOP = new Set(["이거", "그냥", "진짜", "정말", "너무", "그리고", "하지만", "그래서", "이런", "저런", "그런", "있는", "없는", "하는", "되는", "같은", "통해", "위해", "대한", "모든", "여러", "직접", "바로", "다시", "처음", "하나", "만든", "만들어", "만들고", "했어", "했다", "해서", "있어", "있다", "된다", "한다", "합니다", "했습니다", "입니다", "수있", "것을", "이렇게", "어떻게"]);
  const KO_PART = /(으로|에서|에게|까지|부터|처럼|보다|이나|이라|이며|라고|들은|들이|들을|은|는|이|가|을|를|의|에|도|로|과|와|만)$/;

  // "Nano Banana 3" -> "nano banana", "Qwen3-0.6B" -> "qwen", "three.js" stays
  function toolKey(name) {
    let s = String(name == null ? "" : name).trim();
    if (!s) return "";
    s = s.replace(/([a-z])\d[\w.\-]*(?=\s|$)/gi, "$1").replace(/\b(v?\d[\w.\-]*)\b/gi, " ").replace(/[\s\-_]+/g, " ").trim();
    return s.toLowerCase();
  }
  function toolLabel(name) {
    const s = String(name == null ? "" : name).trim().replace(/([A-Za-z])\d[\w.\-]*(?=\s|$)/g, "$1").replace(/\b(v?\d[\w.\-]*)\b/gi, " ").replace(/\s+/g, " ").trim();
    return s || String(name);
  }
  const listOf = (v) => (Array.isArray(v) ? v : typeof v === "string" && v ? [v] : []);
  const nameOf = (x) => (typeof x === "string" ? x : x && typeof x === "object" ? x.name || x.title || x.label || "" : "");

  function tokens(text) {
    const out = [];
    const m = String(text || "").toLowerCase().replace(/https?:\/\/\S+/g, " ").match(/[\p{L}\p{N}][\p{L}\p{N}.+#_\-]*/gu) || [];
    for (let w of m) {
      w = w.replace(/[.\-_+]+$/g, "");
      if (/^\d/.test(w)) continue;
      if (/[가-힣]/.test(w)) {
        if (w.length >= 3) w = w.replace(KO_PART, "");
        if (w.length < 2 || KO_STOP.has(w) || !/[가-힣]/.test(w)) continue;
      } else if (w.length < 4 || EN_STOP.has(w)) continue;
      out.push(w);
    }
    return out;
  }

  const FEAT = new WeakMap();
  // the same features whether the user reads KO or EN: tokens come from both translations
  function features(p) {
    if (p && typeof p === "object" && FEAT.has(p)) return FEAT.get(p);
    const toolSeen = new Map();
    const addTool = (n) => { const k = toolKey(n); if (k && k.length > 1 && !toolSeen.has(k)) toolSeen.set(k, toolLabel(n)); };
    for (const n of listOf(p.tools)) addTool(nameOf(n));
    for (const n of listOf(p.make)) addTool(nameOf(n));
    for (const n of listOf(p.stack)) addTool(nameOf(n));
    for (const n of listOf(p.open_models)) addTool(nameOf(n));
    const media = (p.media || []);
    const mt = media.length ? (media.some((m) => m && m.type === "video") ? "video" : media.some((m) => m && m.type === "generated") ? "generated" : "image") : "text";
    const body = [p.title_en, p.title_ko, p.gist_en, p.gist_ko, p.text_en, p.text_lang === "en" ? p.text : "", p.text_ko].join(" \n ");
    const kws = new Set(tokens(body));
    for (const k of toolSeen.keys()) for (const w of k.split(" ")) kws.delete(w);
    const f = {
      tools: [...toolSeen].map(([k, label]) => ({ k, label })),
      theme: p.theme || "",
      cat: p.category || "",
      author: String(p.author_handle || "").toLowerCase(),
      authorLabel: p.author_handle || "",
      media: mt,
      kws: [...kws],
    };
    if (p && typeof p === "object") FEAT.set(p, f);
    return f;
  }

  // ---------- profile ----------
  // state: { liked:{id:true}, saved:{id:true}, hidden:{id:true} }; ids that are not in `posts` are ignored
  function collect(posts, state) {
    const liked = (state && state.liked) || {}, saved = (state && state.saved) || {}, hidden = (state && state.hidden) || {};
    const sig = [];
    for (const p of posts) {
      const l = !!liked[p.id], s = !!saved[p.id], h = !!hidden[p.id];
      if (h) sig.push({ p, pos: 0, neg: 1, liked: false, saved: false });
      else if (l || s) sig.push({ p, pos: (l ? SRC_W.liked : 0) + (s ? SRC_W.saved : 0), neg: 0, liked: l, saved: s });
    }
    return sig;
  }
  const countSignals = (posts, state) => collect(posts, state).length;

  function buildProfile(posts, state) {
    const sig = collect(posts, state);
    const df = new Map();
    for (const p of posts) for (const w of features(p).kws) df.set(w, (df.get(w) || 0) + 1);
    const N = Math.max(1, posts.length);
    const idf = (w) => { const d = df.get(w) || 0; return d >= 2 && d <= Math.max(3, N * 0.4) ? Math.log(N / d) / Math.log(N) : 0; };
    const prof = { n: sig.length, nPos: 0, nNeg: 0, tables: { tool: new Map(), theme: new Map(), cat: new Map(), author: new Map(), media: new Map(), kw: new Map() }, idf, labels: new Map() };
    const bump = (type, key, label, s) => {
      if (!key) return;
      let e = prof.tables[type].get(key);
      if (!e) prof.tables[type].set(key, (e = { pos: 0, neg: 0, liked: 0, saved: 0, label: label || key }));
      e.pos += s.pos; e.neg += s.neg; e.liked += s.liked ? SRC_W.liked : 0; e.saved += s.saved ? SRC_W.saved : 0;
    };
    for (const s of sig) {
      if (s.neg) prof.nNeg++; else prof.nPos++;
      const f = features(s.p);
      for (const t of f.tools) bump("tool", t.k, t.label, s);
      bump("theme", f.theme, f.theme, s);
      bump("cat", f.cat, f.cat, s);
      bump("author", f.author, f.authorLabel, s);
      bump("media", f.media, f.media, s);
      for (const w of f.kws) { const i = idf(w); if (i > 0) bump("kw", w, w, { pos: s.pos * i, neg: s.neg * i, liked: s.liked ? i : 0, saved: s.saved ? i : 0 }); }
    }
    return prof;
  }

  const entryVal = (e) => (e ? (e.pos - NEG_W * e.neg) / (e.pos + e.neg + 2) : 0);

  // how well a post matches the profile: aff in [-1, 1], plus the strongest positive match (for the reason line)
  function affinity(p, prof) {
    const f = features(p);
    const parts = [];
    const push = (type, val, key, label, e) => parts.push({ type, val, key, label, w: W[type], e });
    if (f.tools.length) {
      let best = null;
      for (const t of f.tools) { const e = prof.tables.tool.get(t.k); const v = entryVal(e); if (e && (!best || Math.abs(v) > Math.abs(best.v))) best = { v, t, e }; }
      push("tool", best ? best.v : 0, best && best.t.k, best && best.t.label, best && best.e);
    }
    if (f.theme) { const e = prof.tables.theme.get(f.theme); push("theme", entryVal(e), f.theme, f.theme, e); }
    if (f.cat) { const e = prof.tables.cat.get(f.cat); push("cat", entryVal(e), f.cat, f.cat, e); }
    if (f.author) { const e = prof.tables.author.get(f.author); push("author", entryVal(e), f.author, f.authorLabel, e); }
    { const e = prof.tables.media.get(f.media); push("media", entryVal(e), f.media, f.media, e); }
    if (f.kws.length) {
      const hits = [];
      for (const w of f.kws) { const e = prof.tables.kw.get(w); if (e) hits.push({ v: entryVal(e), w, e }); }
      hits.sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
      const top = hits.slice(0, 3);
      const v = top.length ? top.reduce((s, h) => s + h.v, 0) / 3 : 0;
      push("kw", v, top[0] && top[0].w, top[0] && top[0].w, top[0] && top[0].e);
    }
    const wsum = parts.reduce((s, x) => s + x.w, 0) || 1;
    const raw = parts.reduce((s, x) => s + x.w * x.val, 0) / wsum;
    const aff = clamp(raw * 1.8, -1, 1);
    // the reason names the most specific thing you share with what you liked: tool, author, category, theme (keywords and media type only add to the score; they make poor explanations)
    let top = null;
    for (const type of ["tool", "author", "cat", "theme"]) {
      const x = parts.find((q) => q.type === type);
      if (!x || !x.e || x.val < (type === "media" ? 0.25 : 0.14)) continue;
      top = { type: x.type, label: x.label, src: x.e.saved > x.e.liked ? "saved" : "liked" };
      break;
    }
    return { aff, top: top ? { kind: top.type, label: top.label, src: top.src } : null };
  }

  // ---------- ranking ----------
  const plainCmp = (a, b) => (num(a.weak_signal) - num(b.weak_signal)) || (num(b.score) - num(a.score));

  function baseScores(list, now) {
    const sorted = [...list].sort((a, b) => num(a.score) - num(b.score));
    const rank = new Map(); sorted.forEach((p, i) => rank.set(p.id, sorted.length > 1 ? i / (sorted.length - 1) : 1));
    const out = new Map();
    for (const p of list) {
      const t = Date.parse(p.posted_at || p.first_seen_at || "") || 0;
      const age = t && now ? Math.max(0, (now - t) / 86400000) : 7;
      const fresh = Math.pow(0.5, age / HALF_LIFE_DAYS);
      out.set(p.id, 0.65 * rank.get(p.id) + 0.35 * fresh);
    }
    return out;
  }

  /* rank(posts, state, opts)
   *   posts: the candidates (already filtered by the caller).  state: { liked, saved, hidden }.
   *   opts.seed: session seed (string).  opts.offset: how many slots were already shown this session
   *     (the exploration pattern is a function of seed + absolute slot number, so it does not shift when the list shrinks).
   *   opts.recent: themes of the cards shown just before (used to pick something unlike them in exploration slots).
   *   opts.explore: exploration share (default EXPLORE; 0 turns it off, e.g. for a sorted board).
   *   opts.now: ms timestamp for freshness.  opts.profilePosts: posts to build the profile from (default: posts).
   * Returns [{ p, score, reason }] in display order. reason: null or { kind, label, src } / { kind: "explore", label }.
   */
  function rank(posts, state, opts) {
    opts = opts || {};
    const seed = String(opts.seed == null ? "0" : opts.seed);
    const offset = opts.offset | 0;
    const explore = opts.explore == null ? EXPLORE : opts.explore;
    const now = opts.now || 0;
    const profilePosts = opts.profilePosts || posts;
    const plain = [...posts].sort(plainCmp);
    const n = countSignals(profilePosts, state);
    if (n < MIN_SIGNALS || !posts.length) return plain.map((p) => ({ p, score: num(p.score), reason: null }));

    const prof = buildProfile(profilePosts, state);
    const conf = clamp(0.7 + (n - MIN_SIGNALS) * 0.06, 0.7, 1);
    const tilt = MAX_TILT * conf;
    const strong = plain.filter((p) => !p.weak_signal), weak = plain.filter((p) => p.weak_signal);
    const scoreList = (list) => {
      const base = baseScores(list, now);
      return list.map((p) => {
        const a = affinity(p, prof);
        const score = (1 - tilt) * base.get(p.id) + tilt * (a.aff + 1) / 2;
        return { p, score, base: base.get(p.id), aff: a.aff, top: a.top };
      }).sort((x, y) => (y.score - x.score) || (num(y.p.score) - num(x.p.score)) || (x.p.id < y.p.id ? -1 : 1));
    };
    const marked = (id) => !!(state && ((state.liked && state.liked[id]) || (state.saved && state.saved[id]) || (state.hidden && state.hidden[id])));
    // a post you already liked, saved or hid needs no "because you liked" line
    const toEntry = (e) => ({ p: e.p, score: e.score, reason: e.aff > 0.12 && e.top && !marked(e.p.id) ? e.top : null });
    const order = [];
    const recent = [...(opts.recent || [])];
    const rest = scoreList(strong);
    let slot = 0;
    while (rest.length) {
      const idx = offset + slot;
      slot++;
      const isExplore = explore > 0 && rest.length > 1 && rnd(seed, "x", idx) < explore;
      let pickAt = 0;
      if (isExplore) {
        const seen = new Map();
        for (const t of recent.slice(-12)) seen.set(t, (seen.get(t) || 0) + 1);
        let best = -1, bi = -1;
        rest.forEach((e, i) => {
          if (i === 0) return; // the top taste pick is not an exploration pick
          const novel = 1 / (1 + (seen.get(e.p.theme) || 0) * 2); // a theme not shown lately scores 1, one shown twice 0.2
          const sc = 0.30 * e.base + 0.20 * rnd(seed, "e", idx, e.p.id) + 0.50 * novel;
          if (sc > best) { best = sc; bi = i; }
        });
        if (bi > 0) pickAt = bi;
      }
      const [e] = rest.splice(pickAt, 1);
      let entry = toEntry(e);
      if (isExplore && pickAt > 0 && !entry.reason) entry = { p: e.p, score: e.score, reason: { kind: "explore", label: e.p.theme || e.p.category || "" } };
      order.push(entry);
      recent.push(e.p.theme);
    }
    for (const e of scoreList(weak)) order.push(toEntry(e));
    return order;
  }

  return { MIN_SIGNALS, EXPLORE, MAX_TILT, features, toolKey, tokens, countSignals, buildProfile, affinity, rank, hash32 };
});
