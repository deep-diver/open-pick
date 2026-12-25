/* open-pick · /papers (public): agentic AI research papers from Hugging Face Daily Papers, arXiv and X.
   No gate: every visitor (signed out or in) gets the papers at once. A stored session is only used for the cross-device sync of Like / Save / Hide.
   Data: papers/papers.jsonl in the HF dataset chansung/open-pick-media (one paper per line; schema in the collector runbook).
   Reading list: /papers/#list=<id>,<id>,... opens a shared list (only those papers, banner with Save all / BibTeX / Markdown); the Saved view copies the same link, BibTeX or Markdown.
   Deep link: /papers/#car=<arXiv id> opens the carousel on that paper's poster (a legacy #paper=<id> is rewritten to #car=<id>). Pure helpers (parse/sort/filter) are exported for node tests. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.OPPapers = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  const Back = (typeof window !== "undefined" && window.OpenPickBack) || { open() {}, drop() {}, busy() { return false; }, closed() {}, back() { history.back(); }, after(f) { f(); }, seed() { return false; }, depth() { return 0; } }; // back-button stack (backstack.js)
  const DATA_URL = "https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/papers/papers.jsonl";
  const DAY = 86400000;
  // the same pure sync core the X explore view uses (browser: /sync-core.js sets root.OpenPickSync; node tests: require)
  const SyncCore = root.OpenPickSync || (typeof require === "function" ? (() => { try { return require("../sync-core.js"); } catch (e) { return null; } })() : null);
  // the ONE Sync button + dialog renderer and its KO/EN copy (/sync-ui.js), shared with the X page so / and /papers can never drift apart
  const SyncUI = root.OpenPickSyncUI || (typeof require === "function" ? (() => { try { return require("../sync-ui.js"); } catch (e) { return null; } })() : null);

  // ---------- pure helpers ----------
  function parseJSONL(text) {
    const out = [], seen = new Set();
    for (const line of String(text || "").split("\n")) {
      const s = line.trim(); if (!s) continue;
      let r; try { r = JSON.parse(s); } catch (e) { continue; }
      if (!r || typeof r.id !== "string" || !r.title || seen.has(r.id)) continue;
      seen.add(r.id);
      r.subtags = Array.isArray(r.subtags) ? r.subtags : [];
      r.x_posts = Array.isArray(r.x_posts) ? r.x_posts : [];
      r.hf_upvotes = Number(r.hf_upvotes) || 0;
      r.traction = Number(r.traction) || 0;
      out.push(r);
    }
    return out;
  }
  const dayOf = (s) => { const t = Date.parse((s || "") + (String(s || "").length === 10 ? "T00:00:00Z" : "")); return isNaN(t) ? 0 : t; };
  // trending: traction (HF upvotes + half of X likes/reposts) decayed by age in days
  function trendScore(p, now) {
    const age = Math.max(0, ((now || Date.now()) - dayOf(p.published)) / DAY);
    return (p.traction + 1) / Math.pow(age + 2, 0.6);
  }
  function sortPapers(list, mode, now) {
    const a = list.slice();
    if (mode === "new") a.sort((x, y) => (dayOf(y.published) - dayOf(x.published)) || (y.traction - x.traction) || (x.id < y.id ? 1 : -1));
    else a.sort((x, y) => (trendScore(y, now) - trendScore(x, now)) || (y.traction - x.traction) || (x.id < y.id ? 1 : -1));
    return a;
  }
  // filter chips: "all" plus Chansung's three curation axes. Each row carries its axes (axes.json -> papers.jsonl "axes");
  // a row without them falls back to its stored subtags so a chip never silently drops a paper.
  const GROUPS = [
    { k: "all", ko: "전체", en: "All", kos: "전체", ens: "All" },
    { k: "research_agents", axis: "research-agent", tags: ["research-agent", "deep-research", "science-agent"], ko: "리서치 에이전트", en: "Research Agents", kos: "리서치", ens: "Research" },
    { k: "eval_benchmarks", axis: "eval-methodology", tags: ["benchmark", "evaluation"], ko: "평가·벤치마크", en: "Evaluation", kos: "평가", ens: "Eval" },
    { k: "rsi", axis: "rsi", tags: ["self-improvement"], ko: "자가개선(RSI)", en: "RSI", kos: "RSI", ens: "RSI" },
  ];
  const axisKey = (a) => String(a || "").trim().toLowerCase().replace(/_/g, "-");
  function matchGroup(p, k) {
    if (!k || k === "all") return true;
    const g = GROUPS.find((x) => x.k === k);
    if (!g || !g.axis) return false;
    if (Array.isArray(p.axes) && p.axes.length) return p.axes.some((a) => axisKey(a) === g.axis);
    return (p.subtags || []).some((t) => g.tags.includes(t));
  }
  function groupCounts(list) {
    const c = {}; for (const g of GROUPS) c[g.k] = list.filter((p) => matchGroup(p, g.k)).length; return c;
  }
  const TAG = {
    "benchmark": ["벤치마크", "Benchmark"], "evaluation": ["평가 방법", "Evaluation"], "coding-agent": ["코딩 에이전트", "Coding agent"],
    "computer-use": ["컴퓨터 사용", "Computer use"], "gui-agent": ["GUI 에이전트", "GUI agent"], "web-agent": ["웹 에이전트", "Web agent"],
    "mobile-agent": ["모바일 에이전트", "Mobile agent"], "rl": ["강화학습", "RL"], "training": ["학습", "Training"],
    "training-env": ["학습 환경", "Training envs"], "deployment": ["배포 중 학습", "Deployment learning"], "safety": ["안전", "Safety"],
    "memory": ["메모리", "Memory"], "long-horizon": ["장기 작업", "Long horizon"], "multi-agent": ["멀티 에이전트", "Multi-agent"],
    "harness": ["하네스", "Harness"], "efficiency": ["효율", "Efficiency"], "research-agent": ["연구 에이전트", "Research agent"],
    "deep-research": ["딥리서치", "Deep research"], "science-agent": ["과학 에이전트", "Science agent"], "self-improvement": ["자기 개선", "Self-improvement"],
    "tool-use": ["도구 사용", "Tool use"], "skills": ["스킬", "Skills"], "multimodal": ["멀티모달", "Multimodal"], "enterprise": ["업무 환경", "Enterprise"],
    "user-simulation": ["사용자 시뮬레이션", "User simulation"], "survey": ["서베이", "Survey"], "empirical": ["실증 연구", "Empirical study"],
  };
  // ---------- marks: Like / Save / Hide, pure helpers ----------
  const MARK_FIELDS = { like: "liked", save: "saved", hide: "hidden" };
  const emptyMarks = () => ({ liked: {}, saved: {}, hidden: {} });
  function normMarks(m) {
    const out = emptyMarks(); if (!m || typeof m !== "object") return out;
    for (const f of ["liked", "saved", "hidden"]) { const o = m[f]; if (o && typeof o === "object") for (const id of Object.keys(o)) if (o[id] === true && /^[\w.\-]+$/.test(id)) out[f][id] = true; }
    for (const id of Object.keys(out.saved)) if (out.hidden[id]) delete out.saved[id]; // Save and Hide exclude each other
    return out;
  }
  // toggle one mark in place and return its new state; turning Save on clears Hide and the other way round (like the X explore view)
  function toggleMark(m, kind, id) {
    const f = MARK_FIELDS[kind]; if (!f || !id) return false;
    const on = !m[f][id];
    if (on) m[f][id] = true; else delete m[f][id];
    if (on && kind === "save") delete m.hidden[id];
    if (on && kind === "hide") delete m.saved[id];
    return on;
  }
  // ---- status filter: the same model as the X page's floating filter. Any of Unseen / Liked / Saved / Hidden, OR-ed; an empty list is the default view.
  // A hidden (dismissed) paper only shows under "hidden"; Unseen = not liked, not saved and not hidden yet.
  const FKEYS = ["unseen", "liked", "saved", "hidden"];
  const parseFlt = (v) => { const a = Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : []; return FKEYS.filter((k) => a.includes(k)); };
  const toggleFlt = (sel, k) => parseFlt(sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k]);
  function fMatch(id, m, sel) {
    if (m.hidden[id]) return sel.includes("hidden");
    if (!sel.length) return true;
    return (sel.includes("unseen") && !m.liked[id] && !m.saved[id]) || (sel.includes("liked") && !!m.liked[id]) || (sel.includes("saved") && !!m.saved[id]);
  }
  function fCounts(rows, m) {
    const c = { unseen: 0, liked: 0, saved: 0, hidden: 0 };
    for (const r of rows) { if (m.hidden[r.id]) { c.hidden++; continue; } if (!m.liked[r.id] && !m.saved[r.id]) c.unseen++; if (m.liked[r.id]) c.liked++; if (m.saved[r.id]) c.saved++; }
    return c;
  }
  // ---- screen wake lock for the hands-free walkthrough (injectable navigator / document, so it is node-tested; every failure is swallowed) ----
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
  // ---- reading list: share link, BibTeX, Markdown (pure; node-tested) ----
  const LIST_BASE = "https://openpick.dev/papers/";
  const LIST_ID = /^\d{4}\.\d{4,6}$/, LIST_MAX = 100;
  // "#list=a,b,c" -> valid arXiv ids in the URL's order, de-duplicated; unknown ids (when known is given) and junk are dropped
  function parseListHash(hash, known) {
    const m = String(hash || "").match(/^#?list=([^&]*)/); if (!m) return [];
    let raw = m[1]; try { raw = decodeURIComponent(raw); } catch (e) { /* keep as is */ }
    const set = known ? (known instanceof Set ? known : new Set(known)) : null, seen = new Set(), out = [];
    for (let id of raw.split(/[,\s]+/)) {
      id = id.trim().replace(/v\d+$/, "");
      if (!LIST_ID.test(id) || seen.has(id) || (set && !set.has(id))) continue;
      seen.add(id); out.push(id); if (out.length >= LIST_MAX) break;
    }
    return out;
  }
  const buildListUrl = (ids, base) => (base || LIST_BASE) + "#list=" + [...new Set((ids || []).filter((x) => LIST_ID.test(String(x))))].join(",");
  const absUrl = (id) => "https://arxiv.org/abs/" + id;
  const BIB_SPECIAL = { "\\": "\\textbackslash{}", "^": "\\textasciicircum{}", "~": "\\textasciitilde{}" };
  const bibEsc = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().replace(/[\\{}&%$#_^~]/g, (c) => BIB_SPECIAL[c] || "\\" + c);
  const asciiKey = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]/g, "").toLowerCase();
  function bibKey(p) {
    const a = String((p.authors || [])[0] || "").trim().split(/\s+/).pop(), yr = String(p.published || "").slice(0, 4);
    return (asciiKey(a) || "paper") + (/^\d{4}$/.test(yr) ? yr : "") + "_" + String(p.id).replace(/\D/g, "");
  }
  function buildBibtex(papers) {
    const list = (papers || []).filter((p) => p && p.id);
    return list.map((p) => {
      const yr = String(p.published || "").slice(0, 4), au = (p.authors || []).map((a) => bibEsc(a)).filter(Boolean);
      if (p.author_count > au.length && au.length) au.push("others");
      return ["@misc{" + bibKey(p) + ",", "  title={" + bibEsc(p.title) + "},", au.length ? "  author={" + au.join(" and ") + "}," : "", /^\d{4}$/.test(yr) ? "  year={" + yr + "}," : "",
        "  eprint={" + p.id + "},", "  archivePrefix={arXiv},", "  url={" + absUrl(p.id) + "}", "}"].filter(Boolean).join("\n");
    }).join("\n\n") + (list.length ? "\n" : "");
  }
  const mdEsc = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().replace(/([\\\[\]*_\x60])/g, "\\$1");
  function oneLineOf(p, lang) {
    const P = normPoster(p), o = P && P.oneliner, l = lang === "en" ? "en" : "ko";
    const t = typeof o === "string" ? o : o ? o[l] || o.en || o.ko : "";
    return String(t || (p.summary || {})[l] || "").replace(/\s+/g, " ").trim();
  }
  function buildMarkdown(papers, lang) {
    const list = (papers || []).filter((p) => p && p.id);
    return list.map((p) => {
      const one = oneLineOf(p, lang);
      return "- **[" + mdEsc(p.title) + "](" + absUrl(p.id) + ")**" + (one ? " — " + one : "") + " (\x60arXiv:" + p.id + "\x60)";
    }).join("\n") + (list.length ? "\n" : "");
  }
  // header reproducibility pills: only what is public or promised (a missing item is never shown as a pill)
  function headRepro(rp) {
    const items = rp && rp.items ? rp.items : [], out = [];
    for (const k of ["code", "data", "weights"]) { const it = items.find((x) => x.k === k); if (it && (it.status === "public" || it.status === "promised")) out.push(it); }
    return out;
  }
  const tagLabel = (t, lang) => (TAG[t] ? TAG[t][lang === "en" ? 1 : 0] : t);

  // ---- evidence, Figure 1 and concept sketch (fields added by collector steps 8-10) ----
  // every asset must live in the dataset's papers/assets/<id>/ folder; anything else is ignored
  const ASSET = "https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/papers/assets/";
  const isAsset = (u, id) => typeof u === "string" && u.indexOf(ASSET + id + "/") === 0 && !/[\s"'<>]/.test(u);
  const okRect = (r) => Array.isArray(r) && r.length === 4 && r.every((n) => typeof n === "number" && n >= 0 && n <= 1) && r[0] < r[2] && r[1] < r[3];
  function normEvidence(e, id) {
    if (!e || typeof e.quote !== "string" || !e.quote.trim()) return null;
    const page = Number(e.page), w = Number(e.w), h = Number(e.h);
    if (!(page >= 1) || page % 1 || !(w > 0) || !(h > 0) || !isAsset(e.img, id)) return null;
    return { quote: e.quote.trim(), ko: typeof e.ko === "string" ? e.ko.trim() : "", page, section: typeof e.section === "string" ? e.section : "",
      part: PARTS.indexOf(e.part) >= 0 ? e.part : "other", secTitle: typeof e.sec_title === "string" ? e.sec_title.trim().slice(0, 80) : "",
      img: e.img, w, h, rects: (Array.isArray(e.rects) ? e.rects : []).filter(okRect), interp: interpOf(e) };
  }
  // interpretation of one quote: how it supports the claim, building on the previous card (interp_en / interp_ko)
  function interpOf(e) {
    const en = e && typeof e.interp_en === "string" ? e.interp_en.trim().slice(0, 400) : "", ko = e && typeof e.interp_ko === "string" ? e.interp_ko.trim().slice(0, 260) : "";
    return en || ko ? { en: en || ko, ko: ko || en } : null;
  }
  // flashcard deck: the deck is a loop, so the front card goes to the back on "next"
  const deckStep = (cur, n, d) => (n > 0 ? (((cur + d) % n) + n) % n : 0);
  const deckDepth = (i, cur, n) => (n > 0 ? (((i - cur) % n) + n) % n : 0);
  // where in the paper a quote comes from (section role, from the section titles) and the four groups the spread map shows
  const PARTS = ["abstract", "intro", "related", "method", "results", "discussion", "other"];
  const PGROUP = { abstract: "intro", intro: "intro", method: "method", results: "results", discussion: "disc", related: "other", other: "other" };
  const PG_ORDER = ["intro", "method", "results", "disc", "other"];
  // evidence spread over the main body: one entry per cited page with its groups; body = main-body page count
  function evSpread(p, claims) {
    const cl = claims || claimsOf(p), pages = {}, groups = {};
    let quotes = 0, maxPage = 0;
    for (const c of cl) for (const e of c.evidence) {
      quotes++; maxPage = Math.max(maxPage, e.page);
      const g = PGROUP[e.part] || "other";
      const q = pages[e.page] || (pages[e.page] = { page: e.page, groups: [], n: 0 });
      q.n++; if (q.groups.indexOf(g) < 0) q.groups.push(g);
      groups[g] = (groups[g] || 0) + 1;
    }
    const bp = Number(p && p.body_pages);
    const body = Math.max(maxPage, bp >= 1 && bp <= 120 && bp % 1 === 0 ? bp : 0);
    const list = Object.keys(pages).map(Number).sort((a, b) => a - b).map((k) => pages[k]);
    return { body, pages: list, distinct: list.length, quotes, groups };
  }
  const claimPages = (c) => c.evidence.map((e) => e.page).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);
  // doodle notes drawn over the concept illustration / Figure 1: normalised boxes on the image, short EN/KO labels
  const DSHAPES = ["c", "u", "a"];
  const okN = (v) => typeof v === "number" && v >= 0 && v <= 1;
  function doodlesOf(p, which) {
    const d = p && p.doodles && Array.isArray(p.doodles[which]) ? p.doodles[which] : [];
    return d.filter((t) => t && okN(t.x) && okN(t.y) && okN(t.w) && okN(t.h) && t.x + t.w <= 1.001 && t.y + t.h <= 1.001 && DSHAPES.indexOf(t.s) >= 0
      && typeof t.en === "string" && t.en.trim() && typeof t.ko === "string" && t.ko.trim())
      .slice(0, 4).map((t) => ({ x: t.x, y: t.y, w: t.w, h: t.h, s: t.s, en: t.en.trim().slice(0, 48), ko: t.ko.trim().slice(0, 40) }));
  }
  // one line per picture saying what the picture as a whole shows (doodles.caption.<kind> = {en, ko})
  function captionOf(p, which) {
    const c = p && p.doodles && p.doodles.caption && p.doodles.caption[which];
    if (!c || typeof c !== "object") return null;
    const en = typeof c.en === "string" ? c.en.trim() : "", ko = typeof c.ko === "string" ? c.ko.trim() : "";
    return en || ko ? { en: (en || ko).slice(0, 260), ko: (ko || en).slice(0, 180) } : null;
  }
  // carousel rotation per slide: concept illustration 5 s, then Figure 1 15 s by default; adjustable 2-30 s per picture
  const ROT = { concept: 5000, fig1: 15000 };
  const ROT_LIM = { min: 2, max: 30 };
  function normTimers(v) { // seconds per picture, clamped to 2-30; anything unreadable falls back to the default
    let o = v; if (typeof o === "string") { try { o = JSON.parse(o); } catch (e) { o = null; } }
    const one = (k) => { const n = o && typeof o === "object" ? Number(o[k]) : NaN; return isFinite(n) && n > 0 ? Math.min(ROT_LIM.max, Math.max(ROT_LIM.min, Math.round(n))) : ROT[k] / 1000; };
    return { concept: one("concept"), fig1: one("fig1") };
  }
  function rotPlan(m, timers) {
    const T2 = normTimers(timers), MS = { concept: T2.concept * 1000, fig1: T2.fig1 * 1000 };
    const seq = []; if (m.concept) seq.push("concept"); if (m.fig1) seq.push("fig1");
    if (!seq.length) return { seq: [], total: MS.fig1, at: () => "" };
    const dur = seq.map((k) => MS[k]);
    const total = dur.reduce((a, b) => a + b, 0);
    const starts = dur.map((_, i) => dur.slice(0, i).reduce((a, b) => a + b, 0));
    return { seq, total, starts, at: (ms) => { let k = seq[0]; for (let i = 0; i < seq.length; i++) if (ms >= starts[i]) k = seq[i]; return k; }, start: (k) => starts[Math.max(0, seq.indexOf(k))] || 0 };
  }
  // claims = the summary sentences (s0, s1…) and key points (k0, k1…), each with at least one verbatim PDF quote
  function claimsOf(p) {
    const out = [];
    for (const c of (p && Array.isArray(p.claims) ? p.claims : [])) {
      if (!c || !/^[sk]\d+$/.test(c.key || "") || c.type !== c.key[0] || typeof c.en !== "string" || !c.en.trim()) continue;
      const ev = (Array.isArray(c.evidence) ? c.evidence : []).map((e) => normEvidence(e, p.id)).filter(Boolean);
      if (!ev.length) continue;
      out.push({ key: c.key, type: c.type, en: c.en.trim(), ko: typeof c.ko === "string" && c.ko.trim() ? c.ko.trim() : c.en.trim(), evidence: ev });
    }
    return out;
  }
  const evLabel = (e, lang) => { const s = e.section === "Abstract" ? (lang === "en" ? "Abstract" : "초록") : e.section; const tt = e.secTitle && e.section !== "Abstract" ? ` ${e.secTitle}` : ""; return `p. ${e.page}${s ? ` · ${s}${tt}` : ""}`; };
  const pdfPage = (p, page) => { const u = (p && p.links && p.links.pdf) || ""; return /^https:\/\/arxiv\.org\/pdf\/[\w.\-]+$/.test(u) && page >= 1 ? `${u}#page=${page}` : ""; };
  // a quote that starts mid-sentence gets a leading ellipsis
  const showQuote = (q) => { const s = String(q || "").trim(); return /^[a-z]/.test(s) ? "…" + s : s; };
  function mediaOf(p) {
    const m = (p && p.media) || {}, id = p && p.id;
    // generated concept illustration (concept.webp); the older SVG concept sketches are kept in the dataset but no longer shown
    const c = m.concept_img && isAsset(m.concept_img.url, id) && String(m.concept_img.url).endsWith("/concept.webp") ? m.concept_img : null;
    const f = m.fig1 && isAsset(m.fig1.url, id) && typeof m.fig1.caption === "string" && m.fig1.caption ? m.fig1 : null;
    return { concept: c, fig1: f };
  }
  // step 9f fields: reproducibility badges, eval reality check, author-stated limitations (all optional per row)
  const SCOPES = {
    model: { ko: "모델 단독", en: "Model only", hko: "모델 자체(학습·가중치)를 바꿔서 얻은 점수야.", hen: "The score comes from changing the model itself (training or weights)." },
    harness: { ko: "하네스 단독", en: "Harness only", hko: "모델은 그대로 두고 감싸는 하네스·프롬프트·도구를 바꾼 점수야.", hen: "The model is unchanged; the score comes from the harness, prompts or tools around it." },
    both: { ko: "모델 + 하네스", en: "Model + harness", hko: "모델과 하네스를 함께 바꿔서, 점수는 시스템 전체 성능이야.", hen: "Both the model and the harness changed, so the score reflects the whole system." },
    benchmark: { ko: "벤치마크", en: "Benchmark", hko: "새 벤치마크를 만들어 기존 모델들을 잰 논문이야.", hen: "The paper builds a benchmark and measures existing models on it." },
    survey: { ko: "서베이", en: "Survey", hko: "새 실험 대신 기존 연구를 정리한 논문이야.", hen: "The paper reviews prior work rather than reporting a new headline experiment." },
    study: { ko: "실증 연구", en: "Empirical study", hko: "기존 시스템이나 방법을 분석한 실증 연구야.", hen: "An empirical study that analyzes existing systems or methods." },
  };
  const str = (v) => (typeof v === "string" ? v.trim() : "");
  const pgOk = (v) => (Number.isInteger(v) && v >= 1 ? v : null);
  function normRepro(p) {
    const r = p && p.repro; if (!r || typeof r !== "object") return null;
    const items = [];
    for (const k of ["code", "weights", "data"]) {
      const v = r[k]; if (!v || (v.status !== "public" && v.status !== "promised")) continue;
      const url = /^https:\/\/[^\s"'<>]+$/.test(str(v.url)) ? str(v.url) : "";
      items.push({ k, status: v.status, url, page: pgOk(v.page) });
    }
    const ce = str(r.compute_en), ck = str(r.compute_ko);
    const compute = ce && ck ? { en: ce, ko: ck, page: pgOk(r.compute_page) } : null;
    const missing = ["code", "weights", "data"].filter((k) => !items.some((x) => x.k === k));
    return { items, compute, missing };
  }
  function normEvalCheck(p) {
    const e = p && p.eval_check; if (!e || !SCOPES[e.scope]) return null;
    const he = str(e.headline_en), hk = str(e.headline_ko), se = str(e.setup_en), sk = str(e.setup_ko);
    if (!he || !hk) return null;
    return { scope: e.scope, label: { ko: SCOPES[e.scope].ko, en: SCOPES[e.scope].en }, hint: { ko: SCOPES[e.scope].hko, en: SCOPES[e.scope].hen },
      headline: { en: he, ko: hk }, setup: se && sk ? { en: se, ko: sk } : null, pages: (Array.isArray(e.page) ? e.page : []).map(pgOk).filter(Boolean).slice(0, 4) };
  }
  function normLimits(p) {
    const l = p && p.limitations; if (!l || typeof l !== "object") return null;
    const items = (Array.isArray(l.items) ? l.items : []).map((x) => (x && str(x.en) && str(x.ko) ? { en: str(x.en), ko: str(x.ko), page: pgOk(x.page) } : null)).filter(Boolean).slice(0, 3);
    return { items, noneStated: !items.length };
  }
  // ---- carousel poster (row.poster, compiled by the collector's posters/schema.py): light re-check here, unknown parts are dropped ----
  const PB_TYPES = ["summary", "flow", "tiles", "split", "bars", "scale", "claims", "bullets", "eval", "lims", "repro", "two"];
  const okL = (x) => (x && typeof x === "object" && str(x.ko) && str(x.en) ? { ko: str(x.ko), en: str(x.en) } : null);
  const okLab = (x) => (typeof x === "string" ? (str(x) ? str(x).slice(0, 60) : null) : okL(x));
  const okNum = (v) => typeof v === "number" && isFinite(v);
  const arr = (v) => (Array.isArray(v) ? v : []);
  function normBlock(b, depth) {
    if (!b || typeof b !== "object" || PB_TYPES.indexOf(b.t) < 0) return null;
    const o = { t: b.t, title: okL(b.title), page: pgOk(b.page), cap: okL(b.cap), capPage: pgOk(b.capPage) };
    if (b.t === "flow") {
      const s = arr(b.steps).map((x) => (x && okL(x.a) && okL(x.b) ? { a: okL(x.a), b: okL(x.b) } : null)).filter(Boolean);
      if (s.length !== 3) return null; o.steps = s;
    } else if (b.t === "tiles") {
      const it = arr(b.items).map((x) => (x && str(x.v) && okL(x.l) ? { v: str(x.v).slice(0, 12), l: okL(x.l), page: pgOk(x.page) } : null)).filter(Boolean).slice(0, 4);
      if (it.length < 2) return null; o.items = it;
    } else if (b.t === "split") {
      const sg = arr(b.segs).map((x) => (x && okNum(x.n) && x.n > 0 && okL(x.l) ? { n: x.n, l: okL(x.l) } : null)).filter(Boolean).slice(0, 3);
      if (sg.length < 2 || !o.title) return null; o.segs = sg;
    } else if (b.t === "bars") {
      const mx = Number(b.max); if (!(mx > 0) || !o.title) return null;
      const it = arr(b.items).map((x) => (x && okNum(x.v) && x.v >= 0 && x.v <= mx && okLab(x.l) ? { l: okLab(x.l), sub: x.sub != null ? okLab(x.sub) : null, v: x.v, d: str(x.d).slice(0, 12), hi: x.hi === true } : null)).filter(Boolean).slice(0, 8);
      if (it.length < 2) return null;
      Object.assign(o, { items: it, max: mx, style: b.style === "plain" ? "plain" : "rank", cols: b.cols === 2 ? 2 : 1, num: b.num === true,
        dp: Number.isInteger(b.dp) && b.dp >= 0 && b.dp <= 3 ? b.dp : null, prefix: str(b.prefix).slice(0, 3), unit: okL(b.unit), pageLabel: okL(b.pageLabel),
        ref: b.ref && okNum(b.ref.v) && b.ref.v >= 0 && b.ref.v <= mx && okL(b.ref.l) ? { v: b.ref.v, l: okL(b.ref.l) } : null });
    } else if (b.t === "scale") {
      const mn = Number(b.min), mx = Number(b.max); if (!(isFinite(mn) && isFinite(mx) && mn < mx) || !o.title) return null;
      const mk = arr(b.marks).filter((x) => x && (x.k === "best" || x.k === "ref") && okNum(x.v) && x.v >= mn && x.v <= mx && okL(x.l)).slice(0, 2).map((x) => ({ k: x.k, v: x.v, l: okL(x.l) }));
      if (!mk.length || (mk.length === 2 && mk[0].k === mk[1].k)) return null;
      Object.assign(o, { min: mn, max: mx, marks: mk, lo: okL(b.lo), hi: okL(b.hi) });
    } else if (b.t === "bullets") {
      const it = arr(b.items).map((x) => (x && okL(x.t) ? { t: okL(x.t), page: pgOk(x.page) } : null)).filter(Boolean).slice(0, 4);
      if (!it.length) return null; o.items = it;
    } else if (b.t === "two") {
      if (depth) return null;
      const bs = arr(b.blocks).map((x) => normBlock(x, 1)).filter(Boolean);
      if (!bs.length) return null; if (bs.length === 1) return bs[0]; o.blocks = bs.slice(0, 2);
    }
    return o;
  }
  function normPoster(p) {
    const P = p && p.poster; if (!P || typeof P !== "object" || P.v !== 1 || !Array.isArray(P.sections) || P.sections.length !== 4) return null;
    const one = okL(P.oneliner); if (!one) return null;
    const sections = P.sections.map((s, i) => {
      const x = s && typeof s === "object" ? s : {};
      const blocks = arr(x.blocks).map((b) => normBlock(b, 0)).filter(Boolean);
      const ev = i < 3 ? arr(x.ev).filter((k) => typeof k === "string" && /^[sk]\d+$/.test(k)).slice(0, 8) : [];
      const evidence = i === 3 ? arr(x.evidence).map((e) => { const n = normEvidence(e, p.id), c = e && okL(e.claim); return n && c ? Object.assign(n, { claim: c }) : null; }).filter(Boolean).slice(0, 6) : [];
      return { n: i + 1, title: okL(x.title), blocks, ev, evidence };
    });
    if (sections.some((s) => !s.title || !s.blocks.length)) return null;
    const guides = Array.isArray(P.guides) && P.guides.length === 4 && P.guides.every(okL) ? P.guides.map(okL) : null;
    return { oneliner: one, guides, computePill: okL(P.compute_pill), computeShort: okL(P.compute_short), sections };
  }
  // display value of a bar: its own label (d) or prefix + number + unit
  function barVal(b, x, lang) {
    if (x.d) return x.d;
    const dp = b.dp != null ? b.dp : Number.isInteger(x.v) ? 0 : 1;
    return (b.prefix || "") + x.v.toFixed(dp) + (b.unit ? b.unit[lang === "en" ? "en" : "ko"] : "");
  }
  // split carousel (wide-and-short viewports): how many whole summary lines fit the room left in the text column
  // stacked (text band above the picture) or side-by-side split (text column | picture)? Whichever shows the pictures
  // bigger in this card box, weighted by how long each picture is on screen. aspects: [[width/height, weight], ...]
  function pickSplit(o) {
    const fit = (w, h, a) => { if (!(w > 0) || !(h > 0) || !(a > 0)) return 0; const ww = Math.min(w, h * a); return ww * ww / a; };
    let st = 0, sp = 0, tw = 0;
    (o.aspects || []).forEach(([a, wt]) => {
      if (!(wt > 0) || !(a > 0)) return;
      st += wt * fit(o.W - 2 * o.padS, o.H - o.textH - o.padT - o.padB, a);
      sp += wt * fit(o.W - o.infoW - 2 * o.padS, o.H - o.padT - o.padB, a);
      tw += wt;
    });
    if (!tw) return { split: false, stacked: 0, side: 0 };
    st /= tw; sp /= tw;
    const roomy = o.H >= (o.minH || 230) && o.W - o.infoW >= 220; // the split needs a usable text column and picture column
    return { split: roomy && sp > st * (1 + (o.bias == null ? 0.04 : o.bias)), stacked: Math.round(st), side: Math.round(sp) };
  }
  // text column width of the split: compact on tablets / foldables, a comfortable 360–420px on desktops
  const infoWidth = (W) => Math.round(W < 1100 ? Math.max(236, Math.min(400, W * 0.38)) : Math.max(360, Math.min(420, W * 0.32)));
  // typical picture shapes of a list: the concept illustration and the median Figure 1 aspect ratio
  function listAspects(list, timers) {
    const T2 = normTimers(timers), fa = [], ca = [];
    (list || []).forEach((p) => { const m = mediaOf(p); if (m.concept && m.concept.w && m.concept.h) ca.push(m.concept.w / m.concept.h); if (m.fig1 && m.fig1.w && m.fig1.h) fa.push(m.fig1.w / m.fig1.h); });
    const med = (a, d) => { if (!a.length) return d; const b = a.slice().sort((x, y) => x - y), k = b.length >> 1; return b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2; };
    return [[med(ca, 4 / 3), T2.concept], [med(fa, 1.8), T2.fig1]];
  }
  function sumLines(avail, lineH, max) {
    if (!(lineH > 0) || !(avail > 0)) return 0;
    return Math.max(0, Math.min(max || 6, Math.floor((avail + 0.5) / lineH)));
  }
  // ---------- next update (pure; node-tested): the paper routine (open-pick-ai) runs once a day at 09:00 KST (UTC+9, no DST) ----------
  const KST_MS = 9 * 3600e3, DAY_MS = 864e5;
  function nextDailyInfo(now, hour) {
    const h = Number.isInteger(hour) && hour >= 0 && hour < 24 ? hour : 9;
    const kst = Number(now) + KST_MS;
    const into = (((kst - h * 3600e3) % DAY_MS) + DAY_MS) % DAY_MS;
    const remain = DAY_MS - into; // exactly on 09:00 -> the next day's run
    const totalMin = Math.max(1, Math.ceil(remain / 60e3));
    return { hours: Math.floor(totalMin / 60), mins: totalMin % 60, slot: String(h).padStart(2, "0") + ":00", at: Number(now) + remain };
  }
  // ---------- search (pure; node-tested): the X page's finder scoring (every word must hit somewhere; the best field per word counts) ----------
  const sNorm = (s) => String(s == null ? "" : s).normalize("NFKC").toLowerCase();
  const searchTokens = (q) => sNorm(q).split(/\s+/).map((s) => s.replace(/^(arxiv:|@)/, "")).filter(Boolean);
  const SEARCH_W = { title: 10, id: 9, author: 7, tags: 6, sum: 4, body: 1 };
  const hayCache = typeof WeakMap === "function" ? new WeakMap() : null;
  function paperHay(p) {
    if (hayCache && hayCache.has(p)) return hayCache.get(p);
    const o = (p && p.poster && p.poster.oneliner) || {}, sm = (p && p.summary) || {}, kp = (p && p.key_points) || {};
    const lst = (v) => (Array.isArray(v) ? v : []);
    const axes = lst(p.axes).map(axisKey), grps = GROUPS.filter((g) => g.axis && (axes.includes(g.axis) || lst(p.subtags).some((t) => (g.tags || []).includes(t))));
    const h = {
      title: sNorm([p.title, o.ko, o.en].join(" \n ")),
      id: sNorm([p.id, "arxiv " + p.id, "arxiv:" + p.id].join(" \n ")),
      author: sNorm(lst(p.authors).concat(lst(p.affiliations)).join(" \n ")),
      tags: sNorm(lst(p.subtags).map((t) => [t, tagLabel(t, "ko"), tagLabel(t, "en")].join(" ")).concat(axes, grps.map((g) => [g.ko, g.en, g.kos, g.ens].join(" ")), [p.topic || ""]).join(" \n ")),
      sum: sNorm([sm.ko, sm.en].concat(lst(kp.ko), lst(kp.en)).join(" \n ")),
      body: sNorm([p.abstract].concat(lst(p.claims).map((c) => (c ? [c.ko, c.en].join(" \n ") : ""))).join(" \n ")),
    };
    for (const k of Object.keys(SEARCH_W)) h[k + "NS"] = h[k].replace(/\s+/g, "");
    if (hayCache && p && typeof p === "object") hayCache.set(p, h);
    return h;
  }
  function paperScore(p, toks) {
    if (!toks || !toks.length) return 1;
    const h = paperHay(p);
    let total = 0;
    for (const tk of toks) {
      const ns = tk.replace(/\s+/g, "");
      let best = 0;
      for (const k of Object.keys(SEARCH_W)) if (h[k].includes(tk) || (ns && h[k + "NS"].includes(ns))) best = Math.max(best, SEARCH_W[k]);
      if (!best) return 0;
      total += best;
    }
    return total;
  }
  // best match first; ties keep the order they came in (the page's current sort)
  function searchPapers(list, q) {
    const toks = searchTokens(q), arr = Array.isArray(list) ? list : [];
    if (!toks.length) return arr.slice();
    return arr.map((p, i) => [p, paperScore(p, toks), i]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map((x) => x[0]);
  }
  // highlight the words in a plain string (escaped)
  function hlHTML(text, toks) {
    const e = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const s = String(text == null ? "" : text);
    if (!toks || !toks.length) return e(s);
    const low = s.toLowerCase(), marks = [];
    for (const tk of toks) { let i = low.indexOf(tk); while (i >= 0 && marks.length < 40) { marks.push([i, i + tk.length]); i = low.indexOf(tk, i + tk.length); } }
    marks.sort((a, b) => a[0] - b[0]);
    let out = "", at = 0;
    for (const [a, b] of marks) { if (a < at) continue; out += e(s.slice(at, a)) + "<mark>" + e(s.slice(a, b)) + "</mark>"; at = b; }
    return out + e(s.slice(at));
  }
  // ---------- header utilities: Buy Me a Coffee, Sync, Help (pure parts; node-tested) ----------
  const BMC_URL = "https://buymeacoffee.com/chansung";
  const RET_KEY = "openpick-papers-return";
  // Same pattern as the home page (redirectTo = origin + pathname), normalised to the /papers/ directory URL so the login comes back here
  function oauthRedirectTo(loc) {
    const p = String((loc && loc.pathname) || "/papers/");
    return String((loc && loc.origin) || "") + (/^\/papers(\/|$)/.test(p) ? "/papers/" : p);
  }
  // the OAuth round trip drops the #hash: only a poster link or a reading-list link is ever put back, nothing else
  function safeReturnHash(h) {
    h = String(h || "");
    if (/^#car=[\w.\-]{1,64}$/.test(h)) return h;
    if (/^#list=[\d.,]{1,1200}$/.test(h)) return h;
    return "";
  }
  const markCounts = (m) => ({ liked: Object.keys((m && m.liked) || {}).length, saved: Object.keys((m && m.saved) || {}).length, hidden: Object.keys((m && m.hidden) || {}).length });
  const CHROME_I18N = {
    ko: {
      bmc: "커피 한 잔 사주기", bmcShort: "커피 한 잔", bmcLead: "open-pick이 유용했다면", footNav: "사이트 정보", privacy: "개인정보처리방침", terms: "이용약관", syncLabel: "동기화", close: "닫기", helpBtn: "사용법 보기",
      nextUpd: (t) => "다음 업데이트까지 <b>" + t + "</b>", nextUpdIn: (h, m) => (h ? h + "시간" : "") + (h && m ? " " : "") + (m || !h ? m + "분" : ""), nextUpdAt: (t) => "다음 업데이트 " + t + " KST",
      dataNote: (n, t) => n + "편 · 갱신 " + t,
      fd: {
        find: "검색", findLong: "검색 · 주제별", findTitle: "논문 검색과 주제별 모아보기", kbd: "/ 키로 바로 열기",
        ph: "제목, 저자, 요약, 핵심 주장, 태그, arXiv ID로 찾기", clear: "지우기",
        byAxis: "주제별", byAxisSub: "세 축 중 하나를 누르면 그 주제만 보여줘", papers: "논문", results: (n) => n + "편",
        noRes: "맞는 논문이 없어", noResSub: "다른 말로 찾거나 위 주제에서 골라 봐",
        noteOn: (labs, n, all) => labs + " 필터 적용 중 · " + all + "편 중 " + n + "편", noteAll: "필터 무시하고 모두 보기", noteBack: "필터 다시 적용", noteOff: "필터를 끄고 전체를 보는 중",
        hiddenOut: (n) => "숨긴 논문 " + n + "편은 뺐어",
      },
      gd: {
        title: "사용법 안내", done: "알겠어", next: "다음",
        sw: "Built · Papers · News 전환은 여기서",
        chips: "주제는 딱 세 가지: 리서치·평가·RSI (서베이는 뺐어)",
        dockTabs: "목록·캐러셀로 보기, 트렌딩·최신으로 정렬",
        dockFlt: "안 본 것·관심·북마크·숨김만 골라 봐",
        dock: "아래 독: 목록·캐러셀, 트렌딩·최신, 그리고 안 본 것·관심·북마크·숨김 (여러 개 가능)",
        acts: "관심·북마크·숨김으로 표시하고, 오른쪽 위 공유로 링크·PNG를 가져가",
        actsD: "관심·북마크·숨김 표시, 오른쪽 위 공유. 키보드 j/k(←/→) 이동 · l/s/x 분류 · z 되돌리기",
        ev: "근거: 이 주장이 나온 원문 인용을 확인해",
        nav: "섹션 이동, 자동 읽기 재생·정지. 눌러서 펼쳐",
        find: "검색: 제목·저자·요약·arXiv ID로 바로 찾기",
        sync: "로그인하면 기기끼리 이어져",
      },
    },
    en: {
      bmc: "Buy me a coffee", bmcShort: "Coffee", bmcLead: "If open-pick helps you", footNav: "Site info", privacy: "Privacy", terms: "Terms", syncLabel: "Sync", close: "Close", helpBtn: "How to use",
      nextUpd: (t) => "Next update in <b>" + t + "</b>", nextUpdIn: (h, m) => (h ? h + "h" : "") + (h && m ? " " : "") + (m || !h ? m + "m" : ""), nextUpdAt: (t) => "Next update " + t + " KST",
      dataNote: (n, t) => n + (n === 1 ? " paper" : " papers") + " · updated " + t,
      fd: {
        find: "Search", findLong: "Search · By topic", findTitle: "Search papers and browse by topic", kbd: "Press / to open",
        ph: "Search titles, authors, summaries, claims, tags, arXiv IDs", clear: "Clear",
        byAxis: "By topic", byAxisSub: "Tap one of the three axes to see just that topic", papers: "Papers", results: (n) => n + (n === 1 ? " paper" : " papers"),
        noRes: "Nothing matches", noResSub: "Try other words, or pick a topic above",
        noteOn: (labs, n, all) => labs + " filter on · " + n + " of " + all, noteAll: "Ignore filter, show all", noteBack: "Apply filter again", noteOff: "Filter off, showing everything",
        hiddenOut: (n) => n + " hidden " + (n === 1 ? "paper" : "papers") + " left out",
      },
      gd: {
        title: "How to use", done: "Got it", next: "Next",
        sw: "Switch between Built, Papers and News here",
        chips: "Just 3 topics: Research Agents, Evaluation, RSI. No surveys",
        dockTabs: "List or Carousel to read, Trending or Newest to sort",
        dockFlt: "Show only Unseen, Liked, Saved or Hidden",
        dock: "In the dock: List or Carousel, Trending or Newest, and Unseen, Liked, Saved or Hidden (pick several)",
        acts: "Like, Save or Hide, and share a link or PNG at the top right",
        actsD: "Like, Save or Hide, and share at top right. Keys: j/k (←/→) move · l/s/x triage · z undo",
        ev: "Evidence: the quote in the paper behind each claim",
        nav: "Jump between sections, play or pause auto-read. Tap to unfold",
        find: "Search titles, authors, summaries or arXiv IDs",
        sync: "Sign in to follow your marks across devices",
      },
    },
  };
  // the Sync button / dialog copy (sy*, ml*, pv*) is the X page's, from sync-ui.js: one source for both pages
  if (SyncUI) for (const k of ["ko", "en"]) for (const [kk, v] of Object.entries(SyncUI.STR[k])) if (!(kk in CHROME_I18N[k])) CHROME_I18N[k][kk] = v;

  // ---- carousel walkthrough: hands-free section -> top-level block spotlight (pure helpers; the controller lives in the page part) ----
  // Top-level blocks of a poster section = its direct content children (the section header .ps-sh is skipped):
  //   a titled flow (.ps-flowh + ol.ps-flow) is one block; a two-column row (.ps-two) gives one block per column;
  //   the key-claims list (.ps-claims) gives one block per claim card; anything else (summary, flow, tiles, a .ps-blk card, eval box) is one block.
  // Never deeper (no bullets, cells, chips or spans). At most WALK.maxBlocks per section: extra trailing blocks merge into the last one.
  const WALK = { min: 2600, max: 5200, base: 1700, perChar: 24, top: 2600, maxBlocks: 5, scrollPad: 350 };
  const hasCls = (el, c) => !!(el && el.classList && el.classList.contains(c));
  function walkBlocks(sec) {
    const kids = Array.from((sec && sec.children) || []), out = [];
    for (let i = 0; i < kids.length; i++) {
      const el = kids[i];
      if (!el || hasCls(el, "ps-sh")) continue;
      if (hasCls(el, "ps-flowh")) { const nx = kids[i + 1]; if (nx && hasCls(nx, "ps-flow")) { out.push([el, nx]); i++; } else out.push([el]); continue; }
      if (hasCls(el, "ps-two") || hasCls(el, "ps-claims")) { const cs = Array.from(el.children || []); if (cs.length) cs.forEach((c) => out.push([c])); else out.push([el]); continue; }
      out.push([el]);
    }
    if (out.length > WALK.maxBlocks) { const tail = out.splice(WALK.maxBlocks - 1); out.push([].concat(...tail)); }
    return out;
  }
  // reading length of one block (its visible words, whitespace collapsed)
  const walkTextLen = (els) => (els || []).reduce((n, el) => n + String((el && el.textContent) || "").replace(/\s+/g, " ").trim().length, 0);
  // reading-paced dwell per block: base + per character, clamped to 2.6-5.2 s
// k = the shared pace (advance.js) over its 10 s default (1 = as before): 5 s walks twice as fast, 20 s half as fast; never under 1.2 s
  function walkDwell(len, k) { const n = Math.max(0, Number(len) || 0), f = k > 0 ? k : 1; return Math.round(Math.max(f === 1 ? 0 : 1200, Math.min(WALK.max, Math.max(WALK.min, WALK.base + n * WALK.perChar)) * f)); }
  const walkTopMs = (k) => Math.round(Math.max(k > 0 && k !== 1 ? 1200 : 0, WALK.top * (k > 0 ? k : 1)));
  // next stop after (s, b): next block of the section, else block 0 of the next non-empty section, else { done } (back to the poster top).
  // s < 0 means "at the poster top".
  function walkNext(counts, s, b) {
    const c = Array.isArray(counts) ? counts.map((x) => Math.max(0, x | 0)) : [];
    s = Number.isInteger(s) ? s : -1; b = Number.isInteger(b) ? b : -1;
    if (s >= 0 && s < c.length && b + 1 < c[s]) return { s, b: b + 1, done: false };
    for (let k = Math.max(0, s + 1); k < c.length; k++) if (c[k] > 0) return { s: k, b: 0, done: false };
    return { s: -1, b: -1, done: true };
  }
  // where to scroll the poster so a block sits in the safe zone (below the top edge, above the floating dock):
  // already fully inside -> stay; fits -> centred in the zone; taller than the zone -> its top at the zone top. Clamped to [0, max].
  function walkScrollY(o) {
    const sc = +o.scrollTop || 0, top = +o.top, bot = +o.bottom, zt = +o.safeTop, zb = +o.safeBottom, max = Math.max(0, +o.max || 0);
    if (!(isFinite(top) && isFinite(bot) && zb > zt)) return sc;
    if (top >= zt && bot <= zb) return sc;
    const h = bot - top, room = zb - zt;
    const d = h <= room ? top - (zt + (room - h) / 2) : top - zt;
    return Math.round(Math.max(0, Math.min(max, sc + d)));
  }
  // user gestures that mean "I'm reading by hand": wheel, a real finger drag, scrollbar drag, scrolling keys
  const WALK_KEYS = ["PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown", " "];
  function walkUserGesture(e) {
    if (!e || !e.type) return false;
    if (e.type === "wheel") return Math.abs(+e.deltaY || 0) + Math.abs(+e.deltaX || 0) > 0;
    if (e.type === "touchmove") return Math.abs(+e.dx || 0) > 10 || Math.abs(+e.dy || 0) > 10;
    if (e.type === "pointerdown") return e.onScrollbar === true;
    if (e.type === "keydown") return WALK_KEYS.indexOf(e.key) >= 0 && !e.inControl;
    return false;
  }
  // ---- "?" doodle guide geometry (pure). Ports the home page's hand-drawn guide (x/app.js) so /papers draws and lays out its notes the same way ----
  const GD_COL = { y: "#ffe14d", p: "#ff7ab8", m: "#5ff5cc" };
  function gdSeeded(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const gdF1 = (n) => Math.round(n * 10) / 10;
  // a marker-drawn rectangle: bowed sides, jittered corners, a little overshoot, drawn twice
  function gdRoughBox(r, seed) {
    const R = gdSeeded(seed), j = (m) => (R() * 2 - 1) * m;
    const out = [];
    for (let pass = 0; pass < 2; pass++) {
      const k = pass ? 2.6 : 1.6;
      const P = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]].map(([x, y]) => [x + j(3 * k), y + j(3 * k)]);
      const s = pass ? 2 : 0;
      let d = "M" + gdF1(P[s][0] - 5) + " " + gdF1(P[s][1] + j(2));
      for (let i = 0; i < 4; i++) {
        const a = P[(s + i) % 4], b = P[(s + i + 1) % 4];
        const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
        const b1 = j(Math.min(5, 1.5 + len * 0.02) * k), b2 = j(Math.min(5, 1.5 + len * 0.02) * k);
        const end = i === 3 ? [a[0] + (b[0] - a[0]) + dx / len * 9, b[1] + dy / len * 9] : b;
        d += " C" + gdF1(a[0] + dx / 3 + nx * b1) + " " + gdF1(a[1] + dy / 3 + ny * b1) + " " + gdF1(a[0] + dx * 2 / 3 + nx * b2) + " " + gdF1(a[1] + dy * 2 / 3 + ny * b2) + " " + gdF1(end[0]) + " " + gdF1(end[1]);
      }
      out.push(d);
    }
    return out;
  }
  // a curved arrow from a to its tip b, with a hand-drawn head
  function gdRoughArrow(a, b, seed) {
    const R = gdSeeded(seed), dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    const bend = (R() < .5 ? -1 : 1) * Math.min(46, len * .25);
    const c1 = [a.x + dx * .3 + nx * bend, a.y + dy * .3 + ny * bend], c2 = [a.x + dx * .72 + nx * bend * .7, a.y + dy * .72 + ny * bend * .7];
    const tx = b.x - c2[0], ty = b.y - c2[1], tl = Math.hypot(tx, ty) || 1, ux = tx / tl, uy = ty / tl;
    const head = (ang, hl) => { const c = Math.cos(ang), s = Math.sin(ang); return [b.x - (ux * c - uy * s) * hl, b.y - (ux * s + uy * c) * hl]; };
    const h1 = head(.5 + (R() - .5) * .2, 17), h2 = head(-.5 + (R() - .5) * .2, 15);
    return "M" + gdF1(a.x) + " " + gdF1(a.y) + " C" + gdF1(c1[0]) + " " + gdF1(c1[1]) + " " + gdF1(c2[0]) + " " + gdF1(c2[1]) + " " + gdF1(b.x) + " " + gdF1(b.y) + " M" + gdF1(h1[0]) + " " + gdF1(h1[1]) + " L" + gdF1(b.x) + " " + gdF1(b.y) + " L" + gdF1(h2[0]) + " " + gdF1(h2[1]);
  }
  const gdUnion = (rs) => { const l = Math.min(...rs.map((r) => r.x)), t = Math.min(...rs.map((r) => r.y)), rt = Math.max(...rs.map((r) => r.x + r.w)), b = Math.max(...rs.map((r) => r.y + r.h)); return { x: l, y: t, w: rt - l, h: b - t }; };
  const gdPad = (r, p) => ({ x: r.x - p, y: r.y - p, w: r.w + p * 2, h: r.h + p * 2 });
  const gdOverlap = (a, b, m) => { m = m || 0; return Math.max(0, Math.min(a.x + a.w + m, b.x + b.w) - Math.max(a.x - m, b.x)) * Math.max(0, Math.min(a.y + a.h + m, b.y + b.h) - Math.max(a.y - m, b.y)); };
  // Where each handwritten note goes. specs: [{ boxes: [{ rect, col, pad }], note, sides, mw }]; o: { W, H, M, mobile, placed (rects already taken: the button bar), barH, measure(text, maxW) -> { w, h } }.
  // Every note gets a short list of candidate spots (its preferred sides, a few gaps / alignments / widths) that never touch its own box, the bar or another highlighted box;
  // a small depth-first search then picks one spot per note so that no two notes touch, preferring the cheapest layout. A note with no free spot is compromised last (it may cover a box, then slide up from the bottom).
  function gdPlace(specs, o) {
    const W = o.W, H = o.H, M = o.M || 10, base = (o.placed || []).slice();
    const memo = {}, measure = (text, maxW) => { const k = maxW + "|" + text; return memo[k] || (memo[k] = o.measure(text, maxW)); };
    const clampv = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const holes = specs.flatMap((sp) => sp.boxes.map((b) => gdPad(b.rect, b.pad)));
    const info = specs.map((sp) => {
      const u = gdUnion(sp.boxes.map((b) => b.rect)), own = sp.boxes.map((b) => gdPad(b.rect, b.pad)), up = gdPad(u, Math.max(...sp.boxes.map((b) => b.pad))), mw = Math.min(sp.mw || 320, W - 2 * M - 18); // 18 = the note's side padding
      const otherHoles = holes.filter((h) => !own.includes(h)), cands = [];
      [1, .86, .72, .58, .46, .36].forEach((wf, wi) => {
        const m = measure(sp.note, Math.round(mw * wf)), w = m.w, h = m.h;
        sp.sides.concat(["below", "above", "right", "left"].filter((q) => !sp.sides.includes(q))).forEach((side, sdi) => { // the preferred sides first, the others only when those are taken
          for (const gap of [24, 34, 52, 78, 110, 150, 200]) for (const al of ["c", "s", "e"]) {
            let x, y;
            if (side === "below" || side === "above") {
              x = al === "c" ? up.x + up.w / 2 - w / 2 : al === "s" ? up.x : up.x + up.w - w;
              y = side === "below" ? up.y + up.h + gap : up.y - gap - h;
            } else {
              y = al === "c" ? up.y + up.h / 2 - h / 2 : al === "s" ? up.y : up.y + up.h - h;
              x = side === "right" ? up.x + up.w + gap : up.x - gap - w;
            }
            const e = Math.ceil(w * .032) + 1; // a note is tilted a little: its box grows by what the tilt adds
            x = clampv(x, M, W - M - w); y = clampv(y, M + e, H - M - h - e);
            const nr = { x, y, w, h }, ir = { x, y: y - e, w, h: h + 2 * e };
            if (own.some((q) => gdOverlap(ir, q, 8) > 0) || base.some((q) => gdOverlap(ir, q, 16) > 0)) continue; // the clamp can pull a note back onto its own box
            const hit = otherHoles.reduce((a, q) => a + gdOverlap(ir, q), 0);
            cands.push({ nr, ir, side, hit, cost: sdi * 70 + wi * 18 + gap * .15 + (al === "c" ? 0 : 6) + (hit ? 2000 + hit / 12 : 0) });
          }
        });
      });
      cands.sort((a, b) => a.cost - b.cost);
      const keep = [], seen = {};
      for (const c of cands) { const k = Math.round(c.nr.x / 40) + "," + Math.round(c.nr.y / 40) + "," + Math.round(c.nr.w / 40); if (seen[k]) continue; seen[k] = 1; if (c.hit ? keep.filter((q) => q.hit).length < 3 : keep.filter((q) => !q.hit && q.side === c.side).length < 8) keep.push(c); } // a few per side, so a crowded screen can still pick another side
      return { sp, u, own, mw, cands: keep };
    });
    let best = null, nodes = 0, allowFar = false; const pick = new Array(info.length);
    const far = (it, placed) => { // nothing free: slide it up from the bottom of the screen until it clears the other notes
      const m = measure(it.sp.note, Math.round(it.mw * .7)), w = m.w, h = m.h, x = clampv(it.u.x, M, W - M - w);
      let y = H - M - h - (o.barH ? o.barH + 14 : 0);
      while (y - 12 >= M && placed.some((q) => gdOverlap({ x, y, w, h }, q, 16) > 0)) y -= 12;
      const e = Math.ceil(w * .032) + 1; return { nr: { x, y, w, h }, ir: { x, y: y - e, w, h: h + 2 * e }, side: "far", cost: 100000 };
    };
    // depth first, always continuing with the note that has the fewest free spots left (and giving up at once when one has none)
    const rec = (placed, left, cost) => {
      if (best && cost >= best.cost) return;
      if (!left.length) { best = { cost, pick: pick.slice() }; return; }
      let mi = -1, mf = null;
      for (const si of left) {
        const f = info[si].cands.filter((c) => !placed.some((q) => gdOverlap(c.ir, q, 16) > 0));
        if (!f.length) { if (!allowFar) return; const fr = far(info[si], placed); pick[si] = fr; placed.push(fr.ir); rec(placed, left.filter((x) => x !== si), cost + fr.cost); placed.pop(); return; }
        if (!mf || f.length < mf.length) { mi = si; mf = f; }
      }
      for (const c of mf) {
        if (++nodes > 12000) return;
        pick[mi] = c; placed.push(c.ir); rec(placed, left.filter((x) => x !== mi), cost + c.cost); placed.pop();
      }
    };
    const all = info.map((_, i) => i);
    rec(base.slice(), all, 0);
    if (!best) { allowFar = true; nodes = 0; rec(base.slice(), all, 0); }
    const notes = info.map((it, si) => ({ sp: it.sp, si, nr: best.pick[si].nr, side: best.pick[si].side, u: it.u, own: it.own }));
    return { notes, holes };
  }
  function paperShareUrl(id, lang, base, manifest) {
    const b = String(base || "/papers/").replace(/([^/])$/, "$1/");
    const k = String(id);
    if (manifest && manifest[k]) return b + "p/" + encodeURIComponent(k) + "/" + (lang === "en" ? "en/" : "");
    return b + (lang === "en" ? "?lang=en" : "") + "#p=" + encodeURIComponent(k);
  }
  const core = { paperShareUrl, nextDailyInfo, searchTokens, paperHay, paperScore, searchPapers, hlHTML, SyncUI, WALK, GD_COL, gdPlace, gdRoughBox, gdRoughArrow, gdUnion, gdPad, gdOverlap, gdSeeded, walkBlocks, walkTextLen, walkDwell, walkNext, walkScrollY, walkUserGesture, BMC_URL, oauthRedirectTo, safeReturnHash, markCounts, CHROME_I18N, parseListHash, buildListUrl, buildBibtex, buildMarkdown, bibKey, oneLineOf, headRepro, MARK_FIELDS, emptyMarks, normMarks, toggleMark, FKEYS, parseFlt, toggleFlt, fMatch, fCounts, createWakeLock, SyncCore, sumLines, pickSplit, infoWidth, listAspects, normRepro, normEvalCheck, normLimits, SCOPES, interpOf, deckStep, deckDepth, parseJSONL, sortPapers, trendScore, matchGroup, groupCounts, GROUPS, tagLabel, DATA_URL, claimsOf, normEvidence, evLabel, pdfPage, showQuote, mediaOf, ASSET, evSpread, claimPages, doodlesOf, rotPlan, ROT, PARTS, captionOf, normTimers, ROT_LIM, normPoster, barVal, shortTitle };
  if (!root || !root.document) return core; // node: helpers only

  // ---------- page ----------
  const LANG_KEY = "openpick-x-lang";
  const SB_URL = "https://mbubqlrthckqmqmulpfr.supabase.co";
  const SB_KEY = "sb_publishable_jBC_t5VhX4nm-__C1LXF_w_W9Hb2Ifv"; // public publishable key (same as the home page)
  const SB_LIB = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js";
  const SB_SRI = "sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV";
  const SB_AUTH_KEY = "sb-mbubqlrthckqmqmulpfr-auth-token";
  const I = {
    ko: {
      doc: "논문 · open-pick",
      eyebrow: "PAPERS · AGENTIC AI", title: "에이전틱 AI 논문", tag: "논문",
      sub: (n, d) => `Hugging Face Daily Papers, arXiv, X에서 모은 에이전트 연구 ${n}편${d ? ` · ${d} 업데이트` : ""}`,
      trending: "트렌딩", newest: "최신", all: "전체", sortLabel: "정렬", fltLabel: "큐레이션 축",
      loading: "논문을 불러오는 중…", err: "논문 목록을 못 불러왔어.", retry: "다시 시도", none: "이 주제의 논문이 아직 없어.",
      authors: (a, n) => (n > a.length ? `${a.join(", ")} 외 ${n - a.length}명` : a.join(", ")),
      hf: "HF 추천", xl: "X 좋아요", code: "코드", back: "목록으로", summary: "한눈에 보기",
      kp: "핵심 포인트", abs: "초록 (원문)", links: "링크", xposts: "X에서 나온 이야기", noX: "아직 눈에 띄는 X 글이 없어.",
      hfOrg: "HF 조직", published: "arXiv 공개", openX: "X에서 보기", fromHF: "HF Daily", fromX: "X 발굴",
      pdf: "PDF", arxiv: "arXiv", hfPage: "Hugging Face", project: "프로젝트", note: "요약 문장과 핵심 포인트마다 논문 PDF의 원문 근거를 달았어. 근거를 못 찾은 주장은 고쳐 쓰거나 뺐어.",
      viewList: "목록", viewCar: "캐러셀", viewLabel: "보기 방식", tabTip: { list: "목록: 논문을 카드 목록으로 훑어보기", car: "캐러셀: 논문을 하나씩 포스터로 넘겨보기", trend: "트렌딩: 반응이 큰 순서로 보기", new: "최신: 새로 나온 순서로 보기" }, details: "자세히", posterView: "포스터 보기", readL: "논문 원문", prevS: "이전", nextS: "다음",
      mConcept: "개념 일러스트", mFig1: "Figure 1", mConceptS: "컨셉", mFig1S: "Fig 1", mediaLabel: "그림",
      figs: "그림으로 보기", conceptLab: "개념 일러스트 (AI 생성)", conceptBy: "논문 본문을 바탕으로 이미지 생성 모델이 그린 그림", fig1Lab: "논문 Figure 1", fig1By: "논문에 실린 그림",
      credit: (a, id) => `출처: ${a}, arXiv ${id} (Figure 1)`, openPaper: "논문 보기", enlarge: "크게 보기", close: "닫기",
      ev: "근거", evT: "근거 · 논문 원문", evClaim: (k) => (k === "s" ? "요약 문장" : "핵심 포인트"), evPdf: (n) => `PDF ${n}쪽 열기`, tr: "번역", orig: "원문", qView: "번역·원문 보기", interp: "해석", cardOf: (i, n) => `${i} / ${n}`, prevC: "이전 근거", nextC: "다음 근거", cardsL: "근거 카드", goCard: (l) => `${l} 근거로 이동`, zoomC: "원문 조각 크게 보기", tapNext: "카드를 누르거나 밀어서 넘기기",
      evNote: "논문 PDF 페이지를 잘라 형광펜을 칠했어. 인용문은 PDF 원문 그대로야.",
      rpT: "재현성·자원", rpK: { code: "코드", weights: "가중치", data: "데이터" }, rpPub: "공개", rpProm: "공개 예정", rpComp: "자원",
      rpMiss: (ks) => `명시 없음: ${ks.join("·")}`, rpBadge: (k, s) => `${k} ${s}`,
      ecT: "평가 조건 해부", ecHead: "헤드라인 숫자가 재는 것", ecSetup: "설정·조건", ecPages: "근거 쪽",
      lmT: "저자가 인정한 한계", lmNone: "저자가 별도 한계 섹션을 명시하지 않았음", pgPill: (n) => `p.${n}`, pgOpen: (n) => `PDF ${n}쪽 열기`,
      spT: "근거 분포", spSub: (d, b, q) => `인용 ${q}개가 본문 ${b}쪽 가운데 ${d}쪽에서 나왔어`, spClaim: (d, q) => `이 문장의 근거 ${q}개 · ${d}개 쪽`,
      spG: { intro: "초록·서론", method: "방법", results: "실험·결과", disc: "논의·한계", other: "기타 본문" },
      partL: { abstract: "초록", intro: "서론", related: "관련 연구", method: "방법", results: "실험·결과", discussion: "논의·한계", other: "본문" },
      pageN: (n) => `${n}쪽`, spPage: (n, g) => `${n}쪽: ${g}`, spNone: "근거 없음", evBtn: (l) => `근거 보기, ${l}`, etal: (a) => `${a} 외`,
      more: "펼치기", less: "접기", prevP: "이전 논문", nextP: "다음 논문",
      actsL: "논문 반응", like: "관심", save: "북마크", saveOn: "북마크됨", hide: "숨김", hideOn: "숨김 해제",
      fLbl: { unseen: "안 본 것", liked: "관심", saved: "북마크", hidden: "숨김" },
      fTip: { unseen: "안 본 것: 아직 표시 안 한 논문만 보기", liked: "관심: 관심 표시한 논문만 보기", saved: "북마크: 북마크한 논문만 보기", hidden: "숨김: 숨긴 논문과, 도착 후 24시간이 지나 자동으로 보관된 안 본 논문" },
      hidNote: "도착 후 24시간이 지난 안 본 글은 자동으로 여기 보관돼요. 관심·북마크한 글은 그대로 유지돼요. 최신 묶음 논문은 계속 보여요.",
      fltL: "상태 필터", fltOpen: "상태 필터 열기", fltClose: "상태 필터 닫기", fltReset: "기본 보기로", fltAll: "필터 풀기",
      fltNote: (n, l) => `${l} 논문 ${n}편`,
      ubShare: "리딩 리스트 공유", ubBib: "BibTeX 복사", ubMd: "Markdown 복사", copied: "복사됨", copyFail: "복사 실패", ubL: "북마크한 논문 내보내기",
      lbT: (n) => `공유된 리딩 리스트 · ${n}편`, lbSave: "모두 북마크하기", lbSaved: (n) => `북마크했어 (${n}편)`, lbAll: "전체 논문 보기", lbL: "공유된 리딩 리스트",
      toastSaved: "북마크했어", toastUnsaved: "북마크를 풀었어", toastHidden: "숨겼어", toastRestored: "숨김을 풀었어", undo: "되돌리기", huBtn: "안 본 것 모두 숨김", huNone: "숨길 안 본 논문이 없어", huDone: (n) => "안 본 논문 " + n + "편을 숨겼어",
      feH: "고른 조건에 맞는 논문이 없어", feP: "아래 필터에서 다른 상태를 켜거나 꺼 봐. 아니면 기본 보기로 돌아갈 수도 있어.", fePRail: "왼쪽 필터에서 다른 상태를 켜거나 꺼 봐. 아니면 기본 보기로 돌아갈 수도 있어.", feBtn: "기본 보기로",
      emUnseenT: "다 봤어! 새로 안 본 논문이 없어", emUnseenP: "새 논문이 올라오면 여기에 먼저 떠. 관심·북마크·숨김으로 정리한 논문은 각 필터에서 볼 수 있어.", emLikedT: "아직 관심 표시한 논문이 없어", emLikedP: "관심을 누르면 여기에 모여.", emFltT: "이 조합에 맞는 논문이 없어", emFltP: "필터를 바꾸거나 풀어 봐.",
      emSavedT: "아직 북마크한 논문이 없어", emSavedP: "논문에서 북마크를 누르면 여기에 모여.", emHiddenT: "숨긴 논문이 없어", emHiddenP: "숨김을 누른 논문이 여기에 쌓여. 언제든 되돌릴 수 있어.",
      emAllHiddenT: "지금은 볼 논문이 없어", emAllHiddenP: "새 논문이 오면 여기 뜰 거야. 숨긴 논문은 아래 버튼이나 숨김 필터에서 다시 볼 수 있어.", viewHidden: (n) => `숨긴 논문 보기 (${n})`, allTopics: "전체 주제 보기",
      emAxisT: (a) => `‘${a}’에 지금 볼 논문이 없어`, emAxisP: "이 축에서 숨긴 논문은 아래 버튼이나 숨김 필터에서 다시 볼 수 있어. 다른 축을 골라도 돼.",
      emAxisNoneT: (a) => `‘${a}’에 맞는 논문이 없어`, emAxisNoneP: "다른 축을 고르거나 기본 보기로 돌아갈 수 있어.",
      emMixT: (a) => `${a}에 맞는 논문이 없어`, emMixP: "필터를 바꾸거나 풀어서 다시 볼 수 있어.",
      syLocal: "이 브라우저에만 저장돼", syBusy: "동기화 중…", syDone: "기기 간 동기화됨", syOff: "오프라인 · 연결되면 동기화돼", syErr: "동기화 실패 · 다시 시도할게",
    },
    en: {
      doc: "Papers · open-pick",
      eyebrow: "PAPERS · AGENTIC AI", title: "Agentic AI papers", tag: "Papers",
      sub: (n, d) => `${n} agent research papers from Hugging Face Daily Papers, arXiv and X${d ? ` · updated ${d}` : ""}`,
      trending: "Trending", newest: "Newest", all: "All", sortLabel: "Sort", fltLabel: "Curation axis",
      loading: "Loading papers…", err: "Couldn't load the papers.", retry: "Try again", none: "No papers on this topic yet.",
      authors: (a, n) => (n > a.length ? `${a.join(", ")} +${n - a.length} more` : a.join(", ")),
      hf: "HF upvotes", xl: "X likes", code: "Code", back: "Back to list", summary: "In short",
      kp: "Key points", abs: "Abstract (original)", links: "Links", xposts: "What people said on X", noX: "No notable X posts yet.",
      hfOrg: "HF org", published: "On arXiv", openX: "View on X", fromHF: "HF Daily", fromX: "Found on X",
      pdf: "PDF", arxiv: "arXiv", hfPage: "Hugging Face", project: "Project", note: "Every summary sentence and key point links to its source text in the paper's PDF. Claims we couldn't ground were rewritten or dropped.",
      viewList: "List", viewCar: "Carousel", viewLabel: "View", tabTip: { list: "List: skim the papers as cards", car: "Carousel: flip through the papers one poster at a time", trend: "Trending: most traction first", new: "Newest: most recent first" }, details: "Details", posterView: "View poster", readL: "Read the paper", prevS: "Previous", nextS: "Next",
      mConcept: "Concept illustration", mFig1: "Figure 1", mConceptS: "Concept", mFig1S: "Fig 1", mediaLabel: "Figure",
      figs: "Figures", conceptLab: "Concept illustration (AI-generated)", conceptBy: "Made by an image model from the main body of the paper", fig1Lab: "Figure 1 · From the paper", fig1By: "As printed in the paper",
      credit: (a, id) => `Credit: ${a}, arXiv ${id} (Figure 1)`, openPaper: "Open paper", enlarge: "Enlarge", close: "Close",
      ev: "Evidence", evT: "Evidence · from the paper", evClaim: (k) => (k === "s" ? "Summary sentence" : "Key point"), evPdf: (n) => `Open PDF at p. ${n}`, tr: "Translation", orig: "Original", qView: "Translation or original", interp: "Interpretation", cardOf: (i, n) => `${i} / ${n}`, prevC: "Previous evidence", nextC: "Next evidence", cardsL: "Evidence cards", goCard: (l) => `Go to evidence at ${l}`, zoomC: "Enlarge the page crop", tapNext: "Tap or swipe the card to see the next one",
      evNote: "Cropped from the paper's PDF page and highlighted; the quote is verbatim.",
      rpT: "Reproducibility & resources", rpK: { code: "Code", weights: "Weights", data: "Data" }, rpPub: "public", rpProm: "promised", rpComp: "Compute",
      rpMiss: (ks) => `Not stated: ${ks.join(", ").toLowerCase()}`, rpBadge: (k, s) => `${k} ${s}`,
      ecT: "Eval Reality Check", ecHead: "What the headline number measures", ecSetup: "Setup & conditions", ecPages: "Pages",
      lmT: "Author-Stated Limitations", lmNone: "No limitations section stated by the authors", pgPill: (n) => `p.${n}`, pgOpen: (n) => `Open PDF page ${n}`,
      spT: "Where the evidence comes from", spSub: (d, b, q) => `${q} quotes from ${d} of ${b} main-body pages`, spClaim: (d, q) => `${q} quotes for this sentence · ${d} pages`,
      spG: { intro: "Abstract · intro", method: "Method", results: "Experiments · results", disc: "Discussion · limits", other: "Other body text" },
      partL: { abstract: "Abstract", intro: "Introduction", related: "Related work", method: "Method", results: "Results", discussion: "Discussion", other: "Body" },
      pageN: (n) => `p. ${n}`, spPage: (n, g) => `p. ${n}: ${g}`, spNone: "no evidence", evBtn: (l) => `Show evidence, ${l}`, etal: (a) => `${a} et al.`,
      more: "Show", less: "Hide", prevP: "Previous paper", nextP: "Next paper",
      actsL: "Paper reactions", like: "Like", save: "Save", saveOn: "Saved", hide: "Hide", hideOn: "Unhide",
      fLbl: { unseen: "Unseen", liked: "Liked", saved: "Saved", hidden: "Hidden" },
      fTip: { unseen: "Unseen: only papers you haven't marked yet", liked: "Liked: only papers you liked", saved: "Saved: only papers you saved", hidden: "Hidden: papers you hid, plus unseen papers auto-hidden after 24h" },
      hidNote: "Unseen items older than 24h move here automatically. Liked and saved items stay. The latest batch stays visible.",
      fltL: "Status filter", fltOpen: "Open status filter", fltClose: "Close status filter", fltReset: "Back to default", fltAll: "Clear filters",
      fltNote: (n, l) => `${n} paper${n === 1 ? "" : "s"} · ${l}`,
      ubShare: "Share list", ubBib: "Copy BibTeX", ubMd: "Copy Markdown", copied: "Copied", copyFail: "Copy failed", ubL: "Export saved papers",
      lbT: (n) => `Shared reading list · ${n} paper${n === 1 ? "" : "s"}`, lbSave: "Save all to my list", lbSaved: (n) => `Saved (${n})`, lbAll: "Show all papers", lbL: "Shared reading list",
      toastSaved: "Saved", toastUnsaved: "Removed from saved", toastHidden: "Hidden", toastRestored: "Unhidden", undo: "Undo", huBtn: "Hide all unseen", huNone: "Nothing unseen to hide", huDone: (n) => "Hid " + n + " unseen " + (n === 1 ? "paper" : "papers"),
      feH: "No papers match this filter", feP: "Turn other statuses on or off in the filter below, or go back to the default view.", fePRail: "Toggle another status in the left filter, or jump back to the default view.", feBtn: "Back to default",
      emUnseenT: "All caught up", emUnseenP: "New papers land here first. The ones you liked, saved or hid live under their own filters.", emLikedT: "No liked papers yet", emLikedP: "Tap Like on a paper and it shows up here.", emFltT: "No papers match this mix", emFltP: "Change or clear the filters.",
      emSavedT: "No saved papers yet", emSavedP: "Tap Save on a paper and it shows up here.", emHiddenT: "No hidden papers", emHiddenP: "Papers you hide pile up here. You can restore them any time.",
      emAllHiddenT: "No papers to see right now", emAllHiddenP: "New papers will show up here. Hidden ones can be brought back with the button below or the Hidden filter.", viewHidden: (n) => `View hidden (${n})`, allTopics: "Show all topics",
      emAxisT: (a) => `No ${a} papers to see right now`, emAxisP: "Hidden papers in this axis can be brought back with the button below or the Hidden filter, or pick another axis.",
      emAxisNoneT: (a) => `No papers in ${a} right now`, emAxisNoneP: "Pick another axis, or go back to the default view.",
      emMixT: (a) => `No papers match ${a}`, emMixP: "Change or clear the filters to see papers again.",
      syLocal: "Saved in this browser only", syBusy: "Syncing…", syDone: "Synced across devices", syOff: "Offline · syncs when you're back", syErr: "Sync failed · will retry",
    },
  };
  function detectLang() {
    try { const q = new URLSearchParams(location.search).get("lang"); if (q === "ko" || q === "en") { try { localStorage.setItem(LANG_KEY, q); } catch (e) { /* ignore */ } return q; } } catch (e) { /* ignore */ }
    try { const s = localStorage.getItem(LANG_KEY); if (s === "ko" || s === "en") return s; } catch (e) { /* ignore */ }
    let tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { /* ignore */ }
    const langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
    return tz === "Asia/Seoul" || langs.some((l) => /^ko\b/i.test(l || "")) ? "ko" : "en";
  }
  let LANG = detectLang();
  const lang = () => LANG;
  const T = () => I[LANG];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (u) => (/^https:\/\//.test(String(u || "")) ? String(u) : "");
  // compact counts: same K / M / B rules as the X page's and News' fmtCompact (one decimal at most)
  const fmtN = (v) => {
    let n = Number(v || 0); if (!isFinite(n)) n = 0;
    const sign = n < 0 ? "-" : "", a0 = Math.abs(n);
    if (Math.round(a0) < 1000) return sign + String(Math.round(a0));
    const one = (x) => { const r = Math.round(x * 10) / 10; return r % 1 === 0 ? String(r) : r.toFixed(1); };
    let a = a0;
    for (const [div, suf, next] of [[1e3, "K", 1e6], [1e6, "M", 1e9], [1e9, "B", Infinity]]) {
      if (a < next || next === Infinity) { const r = Math.round((a / div) * 10) / 10; if (r < 1000 || next === Infinity) return sign + one(a / div) + suf; a = r * div; }
    }
    return sign + String(a);
  };
  function fmtDate(s) {
    const t = dayOf(s); if (!t) return "";
    const d = new Date(t);
    return LANG === "en" ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
  }
  const svg = (b) => `<svg class="pp-i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
  const IC = {
    up: svg('<path d="M12 5l7 8h-4.5v6h-5v-6H5z"/>'), heart: svg('<path d="M12 20.3s-7.3-4.5-9.1-9C1.7 8.2 3.8 4.8 7.2 4.8c1.9 0 3.4 1 4.8 2.8 1.4-1.8 2.9-2.8 4.8-2.8 3.4 0 5.5 3.4 4.3 6.5-1.8 4.5-9.1 9-9.1 9z"/>'),
    rp: svg('<path d="M4 9l3-3 3 3M7 6v9a3 3 0 0 0 3 3h5M20 15l-3 3-3-3M17 18V9a3 3 0 0 0-3-3H9"/>'),
    code: svg('<path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5"/>'), back: svg('<path d="M14.5 5.5L8 12l6.5 6.5"/>'),
    ext: svg('<path d="M14 4.5h5.5V10M19.5 4.5L11 13M17.5 14v4.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1H10"/>'),
    doc: svg('<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4M9.5 12h6M9.5 15.5h6"/>'), flask: svg('<path d="M9 3.5h6M10 3.5v5.2L5.2 17a2.4 2.4 0 0 0 2.1 3.5h9.4a2.4 2.4 0 0 0 2.1-3.5L14 8.7V3.5"/>'),
    cube: svg('<path d="M12 3.5l7.5 4.2v8.6L12 20.5l-7.5-4.2V7.7z"/><path d="M4.5 7.7L12 12l7.5-4.3M12 12v8.5"/>'),
    db: svg('<ellipse cx="12" cy="6.5" rx="7" ry="2.8"/><path d="M5 6.5v11c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-11M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8"/>'),
    chip: svg('<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3.5V7M14 3.5V7M10 17v3.5M14 17v3.5M3.5 10H7M3.5 14H7M17 10h3.5M17 14h3.5"/>'),
    scope: svg('<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>'),
    warn: svg('<path d="M12 4l9 15.5H3z"/><path d="M12 10v4.5M12 17.2v.3"/>'),
    chev: svg('<path d="M9.5 5.5L16 12l-6.5 6.5"/>'),
    up: svg('<path d="M12 14.5V4M7.5 8.5L12 4l4.5 4.5"/><path d="M5 12.5v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>'), img: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5-8.5 8.5"/>'),
    share: svg('<path d="M10 14a3.6 3.6 0 0 0 5.1 0l3.4-3.4a3.6 3.6 0 0 0-5.1-5.1l-1 1"/><path d="M14 10a3.6 3.6 0 0 0-5.1 0l-3.4 3.4a3.6 3.6 0 0 0 5.1 5.1l1-1"/>'), check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18"/>'), zoom: svg('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5M10.5 8v5M8 10.5h5"/>'),
    ev: svg('<path d="M4 5.5h10M4 10h7"/><path d="M13.5 13.5l2.2-6.5 6 6-6.5 2.2z" fill="currentColor" stroke-width="1.2"/><path d="M4 14.5h5M4 19h11"/>'),
    grid: svg('<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>'),
    layers: svg('<path d="M12 3.8l8.5 4.4L12 12.6 3.5 8.2z"/><path d="M3.5 12.4L12 16.8l8.5-4.4M3.5 16.4L12 20.8l8.5-4.4"/>'),
    spark: svg('<path d="M12 3.5l2.4 5.8 5.9.6-4.5 3.9 1.4 5.8L12 16.6l-5.2 3 1.4-5.8-4.5-3.9 5.9-.6z"/>'),
    shield: svg('<path d="M12 3.5l7.5 2.8v5.4c0 4.4-3.1 7.6-7.5 9-4.4-1.4-7.5-4.6-7.5-9V6.3z"/><path d="M8.6 12.2l2.5 2.5 4.4-4.9"/>'),
    list: svg('<path d="M4 6h16M4 12h16M4 18h16"/>'), car: svg('<rect x="6" y="5" width="12" height="14" rx="2.5"/><path d="M2.5 8v8M21.5 8v8"/>'),
  };
  IC.play = svg('<path d="M8 5.8v12.4L18.2 12z" fill="currentColor"/>'); IC.pause = svg('<path d="M9 6.5v11M15 6.5v11" stroke-width="2.6"/>');
  IC.bm = svg('<path d="M7 3.8h10a1 1 0 0 1 1 1V20.2l-6-4-6 4V4.8a1 1 0 0 1 1-1z"/>');
  IC.undo = svg('<path d="M9.5 6.5L4.5 11.5l5 5"/><path d="M5 11.5h9a5 5 0 0 1 0 10h-2"/>');
  // gate: always "open" (/papers is public)
  const VIEW_KEY = "openpick-papers-view", FLT_KEY = "openpick-papers-filter-v1";
  const reduced = () => !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);
  let savedFlt = []; try { savedFlt = parseFlt(localStorage.getItem(FLT_KEY)); } catch (e) { /* ignore */ }
  let savedView = "list"; try { savedView = localStorage.getItem(VIEW_KEY) === "car" ? "car" : "list"; } catch (e) { /* ignore */ }
  const st = { spy: 0, gate: "open", rows: null, err: "", loading: false, sort: "new", grp: "", meta: null,
    view: savedView, ci: 0, carMedia: "fig1", ps: 0, carHash: "", flt: savedFlt, keep: new Set(), sig: "", list: null, listRaw: "" };
  const $view = () => document.getElementById("view");

  function load() {
    if (st.gate !== "open" || st.rows || st.loading) return;
    st.loading = true; st.err = "";
    fetch(DATA_URL, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
      .then((t) => { st.rows = parseJSONL(t); st.meta = st.rows.reduce((m, r) => (r.collected_at > m ? r.collected_at : m), ""); })
      .catch((e) => { st.err = String((e && e.message) || e); })
      .finally(() => { st.loading = false; render(); ahStart(); });
  }
  // legacy & fallback links: /papers/#paper=<id> and /papers/#p=<id> open the poster as /papers/#car=<id> (no new history entry)
  function legacyPaperHash() {
    const m = (location.hash || "").match(/^#(?:paper|p)=([\w.\-]+)/); if (!m) return;
    history.replaceState(history.state, "", location.pathname + location.search + "#car=" + encodeURIComponent(decodeURIComponent(m[1])));
  }
  // a shared reading list (#list=...) shows exactly its papers, in the link's order, whatever was dismissed or filtered here
  const cur = () => {
    if (!st.rows) return [];
    if (st.list) { const m = new Map(st.rows.map((r) => [r.id, r])); return st.list.map((id) => m.get(id)).filter(Boolean); }
    return sortPapers(st.rows.filter((p) => matchGroup(p, st.grp) && (fMatch(p.id, mk, st.flt) || st.keep.has(p.id))), st.sort === "new" ? "new" : "trend");
  };
  const savedPapers = () => (st.rows ? sortPapers(st.rows.filter((p) => mk.saved[p.id]), st.sort === "new" ? "new" : "trend") : []);
  // #list=<id,id,...>: open a shared reading list; any other hash (a #car= link, none) leaves list mode again. Unknown ids are ignored, a link with no valid id is cleared.
  function applyListHash() {
    const h = location.hash || "";
    if (/^#list=/.test(h)) {
      if (!st.rows || (st.list && h === st.listRaw)) return;
      const ids = parseListHash(h, st.rows.map((r) => r.id)); st.listRaw = h;
      if (!ids.length) { st.list = null; history.replaceState(history.state, "", location.pathname + location.search); return; }
      st.list = ids; st.grp = ""; st.keep.clear(); st.ci = 0; st.ps = 0; st.spy = 0; st.carHash = "";
    } else if (st.list) { st.list = null; st.listRaw = ""; st.ci = 0; st.ps = 0; }
  }
  function exitList() {
    st.list = null; st.listRaw = ""; st.ci = 0; st.ps = 0; st.carHash = ""; hideToast();
    history.replaceState(history.state, "", location.pathname + location.search); render();
  }
  const carId = () => { const m = (location.hash || "").match(/^#car=([\w.\-]+)/); return m ? decodeURIComponent(m[1]) : ""; };
  // deep link: #car=<id> opens the carousel on that poster; while the carousel is shown the hash follows the poster (replaceState, so Back history stays clean)
  function applyCarHash() {
    const cid = carId(); if (!cid || cid === st.carHash) return;
    st.view = "car";
    if (!st.rows) return;
    st.carHash = cid;
    let list = cur(), i = list.findIndex((p) => p.id === cid);
    if (i < 0 && st.rows.some((p) => p.id === cid)) { st.grp = ""; st.flt = mk.hidden[cid] ? ["hidden"] : []; list = cur(); i = list.findIndex((p) => p.id === cid); } // a shared link never hides its poster behind a filter
    if (i >= 0) { st.ci = i; st.ps = 0; st.spy = 0; }
  }
  function syncHash() {
    if (!st.rows || st.list) return;
    if (Back.busy()) { Back.after(syncHash); return; } // an overlay's entry is still being popped: rewrite the URL once it is gone
    const cid = carId();
    if (st.view === "car") {
      const l = cur(); if (!l.length) return;
      const p = l[mod(st.ci, l.length)]; st.carHash = p.id;
      if (cid !== p.id) history.replaceState(history.state, "", location.pathname + location.search + "#car=" + encodeURIComponent(p.id));
    } else if (cid) { st.carHash = ""; history.replaceState(history.state, "", location.pathname + location.search); }
  }

  function headHTML(n, sub) {
    const t = T(); const d = st.meta ? fmtDate(st.meta.slice(0, 10)) : "";
    return `<header class="pp-head"><p class="eyebrow">${esc(t.eyebrow)}</p>
      <h1>${esc(t.title)}</h1>
      <p class="pp-sub">${esc(sub || t.sub(n, d))}</p></header>`;
  }
  // curation-axis chips (counts follow the box in view) + the Saved / Hidden boxes, pinned to the right end
  function chipsInner() {
    const all = st.rows || [], c = groupCounts(all.filter((p) => fMatch(p.id, mk, st.flt))), on = st.grp || "all";
    return GROUPS.map((g) => { const off = g.k !== "all" && !c[g.k] && on !== g.k; return `<button type="button" class="pp-chip ${on === g.k ? "on" : ""}${off ? " zero" : ""}" data-pp="grp" data-v="${g.k}" aria-pressed="${on === g.k}"${off ? " disabled" : ""} aria-label="${esc(g[LANG] + " " + c[g.k])}"><span class="pp-cl">${esc(g[LANG])}</span><span class="pp-cs" aria-hidden="true">${esc(g[LANG + "s"])}</span><b>${c[g.k]}</b></button>`; }).join("");
  }
  function refreshChips() { const el = document.querySelector(".pp-chips"); if (el && st.rows) el.innerHTML = chipsInner(); dockPaint(); }
  function controlsHTML(all) {
    const t = T();
    if (st.list) return ""; // the view / sort toggles live in the floating dock now (like the X page)
    return `<div class="pp-ctl"><div class="pp-chips" role="group" aria-label="${esc(t.fltLabel)}">${chipsInner()}</div></div>`;
  }
  function statsHTML(p, big) {
    const t = T();
    const xl = p.x_posts.reduce((s, x) => s + (x.likes || 0), 0);
    return `<div class="pp-stats${big ? " big" : ""}">
      ${p.hf_upvotes ? `<span class="pp-st hf" title="${esc(t.hf)}">${IC.up}<b>${fmtN(p.hf_upvotes)}</b><small>${esc(t.hf)}</small></span>` : ""}
      ${xl ? `<span class="pp-st xl" title="${esc(t.xl)}">${IC.heart}<b>${fmtN(xl)}</b><small>${esc(t.xl)}</small></span>` : ""}
      ${big && normRepro(p) ? "" : rpMini(p)}
    </div>`;
  }
  // list / carousel: subtle icons for what is public; falls back to the code link when a row has no repro field yet
  function rpMini(p) {
    const t = T(), r = normRepro(p);
    if (!r) return p.links && p.links.code ? `<span class="pp-st cd">${IC.code}<small>${esc(t.code)}</small></span>` : "";
    const ic = { code: IC.code, weights: IC.cube, data: IC.db };
    const pub = r.items.filter((x) => x.status === "public");
    return pub.map((x, i) => `<span class="pp-st rp ${x.k}${i ? " ico" : ""}" title="${esc(t.rpBadge(t.rpK[x.k], t.rpPub))}" aria-label="${esc(t.rpBadge(t.rpK[x.k], t.rpPub))}">${ic[x.k]}${i ? "" : `<small>${esc(t.rpK[x.k])}</small>`}</span>`).join("");
  }
  function byline(p) {
    const t = T();
    const a = esc(t.authors(p.authors.slice(0, 3), p.author_count || p.authors.length));
    const aff = (p.affiliations || [])[0];
    return `<p class="pp-by"><span>${a}</span>${aff ? `<span class="pp-aff">${esc(aff)}${(p.affiliations || []).length > 1 ? ` +${p.affiliations.length - 1}` : ""}</span>` : ""}</p>`;
  }
  function cardHTML(p) {
    const t = T();
    const tags = p.subtags.slice(0, 3).map((x) => `<span class="pp-t">${esc(tagLabel(x, LANG))}</span>`).join("");
    return `<article class="pp-card glass"><a class="pp-hit" href="#car=${encodeURIComponent(p.id)}" aria-label="${esc(p.title + " · " + t.posterView)}"></a>
      <div class="pp-top"><time>${esc(fmtDate(p.published))}</time><span class="pp-tags">${tags}</span></div>
      <h2 class="pp-title">${esc(p.title)}</h2>
      ${byline(p)}
      <p class="pp-sum">${esc((p.summary || {})[LANG] || "")}</p>
      ${statsHTML(p)}
      ${actsHTML(p.id, "in-card")}
    </article>`;
  }
  // NB-599: every empty list (a status bucket, a topic, or both) uses Built's filter empty-state card: same markup + classes (.flt-empty.glass, .es-ico, .ghost-btn in app.css)
  const ES_CHECK = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function emptyHTML() {
    const t = T(), rows = st.rows || [], f = st.flt, c = fCounts(rows.filter((r) => matchGroup(r, st.grp)), mk);
    // the default view hid everything the user dismissed: offer that bucket next to the reset
    const allHidden = !f.length && !st.list && c.hidden;
    // Round 12: the Unseen filter alone ran out while hidden papers exist: same one-tap jump to Hidden as the default view
    const unseenEmpty = f.length === 1 && f[0] === "unseen" && !st.list && c.hidden;
    const extra = allHidden || unseenEmpty ? '<button type="button" class="fe-go" data-pp="flt" data-v="hidden">' + esc(t.viewHidden(c.hidden)) + '</button>' : "";
    const reset = st.list ? "" : '<button type="button" class="ghost-btn' + (extra ? " fe-alt" : "") + '" data-pp="default">' + esc(t.feBtn) + '</button>';
    // an axis (or a status filter) narrowed the list to nothing: name that filter, so the card never reads as "the site has no papers"
    const g = st.grp && !st.list ? GROUPS.find((x) => x.k === st.grp && x.k !== "all") : null;
    let h = allHidden ? t.emAllHiddenT : t.feH, p = allHidden ? t.emAllHiddenP : railOn() ? t.fePRail : t.feP;
    if (g && !f.length) { h = allHidden ? t.emAxisT(g[LANG]) : t.emAxisNoneT(g[LANG]); p = allHidden ? t.emAxisP : t.emAxisNoneP; }
    else if (!st.list && (g || f.length) && !(allHidden)) { const names = (g ? [g[LANG]] : []).concat(f.map((k) => t.fLbl[k])); h = t.emMixT(names.join(" · ")); p = t.emMixP; }
    return '<div class="flt-empty glass pp-flt-empty"><div class="es-ico">' + ES_CHECK + '</div><h3>' + esc(h) + '</h3><p>' + esc(p) + '</p>' + (extra || reset ? '<div class="fe-btns">' + extra + reset + '</div>' : "") + '</div>';
  }
  const ubBtn = (v, ic, label, cls) => `<button type="button" class="pp-ubtn${cls ? " " + cls : ""}" data-pp="${v === "save" ? "lsave" : v === "exit" ? "lexit" : "ucopy"}" data-v="${v}" data-l="${esc(label)}">${ic}<span>${esc(label)}</span></button>`;
  // Saved view: share the reading list as a link, or copy it as BibTeX / Markdown
  function ubarHTML() {
    if (st.list || !(st.flt.length === 1 && st.flt[0] === "saved") || !st.rows || !savedPapers().length) return "";
    const t = T();
    return `<div class="pp-ubar" role="group" aria-label="${esc(t.ubL)}">${ubBtn("list", IC.share, t.ubShare)}${ubBtn("bib", IC.doc, t.ubBib)}${ubBtn("md", IC.list, t.ubMd)}</div>`;
  }
  // shared reading list banner: save all, copy BibTeX / Markdown, leave the list
  function listBarHTML(n) {
    const t = T();
    return `<div class="pp-lbar" role="region" aria-label="${esc(t.lbL)}"><p class="pp-lb-t"><span class="pp-lb-ic" aria-hidden="true">${IC.list}</span><b>${esc(t.lbT(n))}</b></p>
      <div class="pp-ubar pp-ub-in">${ubBtn("save", IC.bm, t.lbSave, "pri")}${ubBtn("bib", IC.doc, t.ubBib)}${ubBtn("md", IC.list, t.ubMd)}${ubBtn("exit", IC.back, t.lbAll, "ghost")}</div></div>`;
  }
  function flashBtn(btn, label, ok) {
    const sp = btn && btn.querySelector("span"); if (!sp) return;
    clearTimeout(btn._ft); sp.textContent = label; btn.classList.toggle("done", !!ok); btn.classList.toggle("bad", !ok);
    btn._ft = setTimeout(() => { if (btn.isConnected) { sp.textContent = btn.dataset.l; btn.classList.remove("done", "bad"); } }, 1800);
  }
  function copyList(kind, btn) {
    const papers = st.list ? cur() : savedPapers(); if (!papers.length) return;
    const txt = kind === "list" ? buildListUrl(papers.map((p) => p.id)) : kind === "bib" ? buildBibtex(papers) : buildMarkdown(papers, LANG);
    copyText(txt).then((ok) => flashBtn(btn, ok ? T().copied : T().copyFail, ok));
  }
  function saveAllShared(btn) {
    const ids = st.list || []; if (!ids.length) return;
    for (const id of ids) if (!mk.saved[id]) toggleMark(mk, "save", id);
    marksStore(); refreshChips();
    document.querySelectorAll(".pp-act").forEach((a) => paintAct(a, a.dataset.id));
    flashBtn(btn, T().lbSaved(ids.length), true);
  }
  function boxNoteHTML(n) {
    if (!st.flt.length || st.view === "car") return "";
    const t = T(), ic = st.flt.length === 1 ? { unseen: IC.spark, liked: IC.heart, saved: IC.bm, hidden: IC.x }[st.flt[0]] : IC.list;
    return `<p class="pp-boxnote" role="status"><span class="pp-bn-ic" aria-hidden="true">${ic}</span><b>${esc(t.fltNote(n, st.flt.map((k) => t.fLbl[k]).join(" · ")))}</b><span class="pp-bn-sy sy-${sy.status}">${esc(syLabel())}</span></p>`;
  }
  function listHTML() {
    const t = T();
    if (!st.rows) {
      if (st.err) return `${headHTML(0, " ")}<div class="pp-empty glass"><p>${esc(t.err)}</p><button type="button" class="pp-btn" data-pp="retry">${esc(t.retry)}</button></div>`;
      return `${headHTML(0, t.loading)}<div class="pp-grid">${'<div class="pp-card glass pp-skel"><i></i><i></i><i></i><i></i></div>'.repeat(4)}</div>`;
    }
    const list = cur();
    return `${headHTML(st.rows.length)}${controlsHTML(st.rows)}
      ${st.list ? listBarHTML(list.length) : ubarHTML()}
      ${!list.length ? emptyHTML() : st.view === "car" ? posterHTML(list) : `${boxNoteHTML(list.length)}<div class="pp-grid">${list.map(cardHTML).join("")}</div>`}
      <p class="pp-note">${esc(t.note)}</p>`;
  }
  // ---------- carousel ----------
  const firstAuthor = (p) => T().etal(String((p.authors || [])[0] || "").split(" ").slice(-1)[0] || "?");
  // both pictures sit stacked in the slide and crossfade; each has its own doodle layer
  // ---------- carousel: one paper per screen, browsed by hand ----------
  const mod = (i, n) => ((i % n) + n) % n;
  const defMedia = (p) => { const m = mediaOf(p); return m.fig1 ? "fig1" : m.concept ? "concept" : ""; };
  // first one or two affiliations, each cut at a word boundary; "+N" for the rest
  function affShort(p) {
    const a = (p && Array.isArray(p.affiliations) ? p.affiliations : []).map(str).filter(Boolean);
    const cut = (s) => (s.length > 40 ? s.slice(0, 40).replace(/\s+\S*$/, "") + "…" : s);
    return a.length ? cut(a[0]) + (a[1] ? ` · ${cut(a[1])}` : "") + (a.length > 2 ? ` +${a.length - 2}` : "") : "";
  }
  function figHTML(p, k, on) {
    const x = mediaOf(p)[k]; if (!x) return "";
    const isF = k === "fig1", t = T();
    const alt = isF ? x.caption.slice(0, 200) : ((x.alt || {})[LANG] || "");
    return `<button type="button" class="dk-fig${on ? " on" : ""}" data-pp="czoom" data-m="${k}" aria-label="${esc(`${t.enlarge} · ${isF ? t.fig1Lab : t.conceptLab}`)}"${on ? "" : ' aria-hidden="true" tabindex="-1"'}><img src="${esc(x.url)}" alt="${esc(alt)}" decoding="async" draggable="false" width="${+x.w || (isF ? 800 : 1152)}" height="${+x.h || (isF ? 500 : 864)}"></button>`;
  }
  function mediaHTML(p, k) {
    const m = mediaOf(p);
    if (!m.concept && !m.fig1) return `<div class="dk-media dk-none"><p>${esc(p.title)}</p></div>`;
    return `<div class="dk-media${k === "fig1" ? " light" : ""}">${figHTML(p, "fig1", k === "fig1")}${figHTML(p, "concept", k === "concept")}</div>`;
  }
  // text band: date · affiliation · eval scope · tags, title, summary, stats + Details
  function textHTML(p) {
    const t = T(), href = `#car=${encodeURIComponent(p.id)}`, ec = normEvalCheck(p), aff = affShort(p);
    const tags = (p.subtags || []).slice(0, 2).map((x) => `<span class="pp-t">${esc(tagLabel(x, LANG))}</span>`).join("");
    return `<div class="dk-text">
        <div class="dk-top"><time>${esc(fmtDate(p.published))}</time>${aff ? `<span class="dk-aff" title="${esc((p.affiliations || []).join(" · "))}">${esc(aff)}</span>` : ""}${ec ? `<span class="dk-scope" title="${esc(ec.hint[LANG])}">${IC.scope}<span>${esc(ec.label[LANG])}</span></span>` : ""}${tags ? `<span class="pp-tags">${tags}</span>` : ""}</div>
        <h2 class="dk-title"><a class="pp-go" href="${href}">${esc(p.title)}</a></h2>
        <p class="dk-sum">${esc((p.summary || {})[LANG] || "")}</p>
        <div class="dk-foot">${statsHTML(p)}<a class="dk-go pp-go" href="${href}"><span>${esc(t.details)}</span>${IC.chev}</a></div>
      </div>`;
  }
  const slideHTML = (p, k) => `<article class="dk-card glass" data-id="${esc(p.id)}" role="group" aria-roledescription="slide">${mediaHTML(p, k)}${textHTML(p)}</article>`;
  function togHTML(p, k) {
    const m = mediaOf(p); if (!(m.fig1 && m.concept)) return "";
    const t = T();
    return `<div class="dk-seg" role="group" aria-label="${esc(t.mediaLabel)}">${[["fig1", t.mFig1S, t.fig1Lab], ["concept", t.mConceptS, t.conceptLab]].map(([v, l, ti]) => `<button type="button" data-pp="cmedia" data-v="${v}" class="${k === v ? "on" : ""}" aria-pressed="${k === v}" title="${esc(ti)}">${esc(l)}</button>`).join("")}</div>`;
  }
  function carHTML(list) {
    const t = T(), n = list.length;
    st.ci = mod(st.ci, n);
    const p = list[st.ci];
    if (!mediaOf(p)[st.carMedia]) st.carMedia = defMedia(p);
    return `<section class="pp-car" aria-roledescription="carousel" aria-label="${esc(t.title)}">
      <div class="dk-stage" id="dkStage">${slideHTML(p, st.carMedia)}</div>
      <div class="dk-bar">
        <button type="button" class="dk-nav" data-pp="cstep" data-d="-1" aria-label="${esc(t.prevS)}"${n < 2 ? " disabled" : ""}>${IC.back}</button>
        <span class="dk-cnt" id="dkCnt" aria-live="polite"><b>${st.ci + 1}</b> / ${n}</span>
        <span class="dk-track" id="dkTrack" aria-hidden="true"><i style="width:${(((st.ci + 1) / n) * 100).toFixed(2)}%"></i></span>
        <button type="button" class="dk-nav" data-pp="cstep" data-d="1" aria-label="${esc(t.nextS)}"${n < 2 ? " disabled" : ""}>${IC.chev}</button>
        <div class="dk-tog" id="dkTog">${togHTML(p, st.carMedia)}</div>
      </div>
    </section>`;
  }
  // ---------- carousel: every paper of the current list as a pure HTML/CSS poster (row.poster; numbers and p.N come from the paper) ----------
  // No pictures and no SVG charts inside a poster: flows, tiles, stacked bars, bar charts and scales are plain HTML/CSS.
  // ‹ › / ←→ / swipe move between papers; the pill bar, 1-4 / 0 / Esc and tapping a section move the spotlight inside one poster.
  const PS = {
    ko: {
      evAria: (ti, n) => `${ti} 근거 ${n}개 보기`, evSec: (n, ti) => `${["①", "②", "③", "④"][n - 1]} ${ti}의 근거`, evLim: "저자가 밝힌 한계",
      steps: ["전체 보기", "① 구성", "② 주장", "③ 평가", "④ 한계"], stepsS: ["전체", "구성", "주장", "평가", "한계"],
      jumpT: "논문 바로가기", jumpOpen: "논문 목록 열기", jumpClose: "닫기", goP: (i, ti) => `${i}번 논문 · ${ti}`, prevTo: "이전", nextTo: "다음",
      prevP: "이전 논문", nextP: "다음 논문", shareL: "공유", shareMenuL: "공유 옵션", shareT: "공유하기", xT: "X에 공유", xS: "미리보기 카드와 함께 게시", ogAlt: (t) => `링크 미리보기 카드: ${t}`, linkT: "링크 복사", linkS: "미리보기 카드가 붙는 링크", posterT: "포스터 전체 공유", posterS: "포스터 전체 · 고해상도 PNG", copied: "복사됨", saved: "저장됨", shared: "공유됨", loadingImg: "이미지 불러오는 중…", imgFail: "불러오기 실패 · 다시 시도", tapAgain: "준비됨 · 한 번 더 누르기", copyFail: "복사 실패", papersL: "논문 이동", stepsLabel: "포스터 섹션",
      cnt: (i, n) => `논문 ${i} / ${n}`, limT: "저자가 밝힌 한계", wkPause: "자동 읽기 일시정지", wkPlay: "자동 읽기 재생", wkPauseS: "정지", wkPlayS: "재생", dkOpen: (l) => `현재 섹션: ${l} · 섹션 메뉴 열기`, dkClose: "섹션 메뉴 닫기",
      rpT: "재현성 체크", rpYes: "공개", rpProm: "공개 예정", rpNo: "명시 없음",
    },
    en: {
      evAria: (ti, n) => `Show ${n} pieces of evidence for ${ti}`, evSec: (n, ti) => `Evidence for ${["①", "②", "③", "④"][n - 1]} ${ti}`, evLim: "Author-stated limitation",
      steps: ["Overview", "① Setup", "② Claims", "③ Eval", "④ Limits"], stepsS: ["All", "Setup", "Claims", "Eval", "Limits"],
      jumpT: "Jump to a paper", jumpOpen: "Open the paper list", jumpClose: "Close", goP: (i, ti) => `Paper ${i} · ${ti}`, prevTo: "Prev", nextTo: "Next",
      prevP: "Previous paper", nextP: "Next paper", shareL: "Share", shareMenuL: "Share options", shareT: "Share", xT: "Post on X", xS: "Post it with the preview card", ogAlt: (t) => `Link preview card: ${t}`, linkT: "Copy link", linkS: "Link with a preview card", posterT: "Share full poster", posterS: "Whole poster · high-res PNG", copied: "Copied", saved: "Saved", shared: "Shared", loadingImg: "Loading image…", imgFail: "Couldn't load · try again", tapAgain: "Ready · tap again", copyFail: "Copy failed", papersL: "Paper navigation", stepsLabel: "Poster sections",
      cnt: (i, n) => `Paper ${i} of ${n}`, limT: "Author-stated limitations", wkPause: "Pause walkthrough", wkPlay: "Play walkthrough", wkPauseS: "Pause", wkPlayS: "Play", dkOpen: (l) => `Section: ${l} · open section menu`, dkClose: "Close section menu",
      rpT: "Reproducibility checklist", rpYes: "Public", rpProm: "Promised", rpNo: "Not stated",
    },
  };
  const PS_DT = [{ ko: "핵심 아이디어 & 구성", en: "Core Idea & Setup" }, { ko: "핵심 주장", en: "Key Claims" }, { ko: "평가 현실 체크", en: "Eval Reality Check" }, { ko: "한계 & 재현성", en: "Limitations & Reproducibility" }];
  // a short name for tooltips and the jump list: the part before a colon / dash, else the first words
  function shortTitle(t) {
    let s = String(t || "").replace(/\s+/g, " ").trim();
    const m = s.match(/^(.{3,40}?)\s*(?::|—|–| - )\s/);
    if (m) s = m[1];
    if (s.length <= 34) return s;
    const cut = s.slice(0, 34), sp = cut.lastIndexOf(" ");
    return (sp > 14 ? cut.slice(0, sp) : cut).replace(/(?:[\s,;:·–—-]+(?:and|or|of|the|for|to|a|an|in|on|with|vs|at|by|from|is|are|do|does|can|how|via))+$/i, "").replace(/[\s,;:·–—-]+$/, "") + "…";
  }
  const pst = () => PS[LANG === "en" ? "en" : "ko"];
  const lt = (x) => (typeof x === "string" ? x : x ? x[LANG === "en" ? "en" : "ko"] || x.en || x.ko || "" : "");
  const posterList = () => (st.view === "car" ? cur() : []);
  const posterPaper = () => { const l = posterList(); return l.length ? l[mod(st.ci, l.length)] : null; };
  // a paper without a compiled poster still gets one: summary, key claims, eval check, limitations and reproducibility
  function autoPoster(p) {
    const cl = claimsOf(p);
    return { oneliner: null, guides: null, computePill: null, computeShort: null, sections: [
      { n: 1, title: PS_DT[0], blocks: [{ t: "summary" }], ev: cl.filter((c) => c.type === "s").map((c) => c.key), evidence: [] },
      { n: 2, title: PS_DT[1], blocks: [{ t: "claims" }], ev: cl.filter((c) => c.type === "k").map((c) => c.key), evidence: [] },
      { n: 3, title: PS_DT[2], blocks: [{ t: "eval" }], ev: [], evidence: [] },
      { n: 4, title: PS_DT[3], blocks: [{ t: "lims" }, { t: "repro" }], ev: [], evidence: [] }] };
  }
  const posterOf = (p) => normPoster(p) || autoPoster(p);
  const pgLink = (p, n, label) => { const u = pdfPage(p, n); const l = label || T().pgPill(n); return u ? `<a class="ps-pg" href="${esc(u)}" target="_blank" rel="noopener" aria-label="${esc(T().pgOpen(n))}">${esc(l)}</a>` : `<span class="ps-pg">${esc(l)}</span>`; };
  function psEvidence(p, P, n) {
    if (n === 4) return P.sections[3].evidence.map((e) => Object.assign({}, e, { ctext: e.claim, ctype: "l" }));
    const cl = claimsOf(p), items = [], seen = new Set();
    for (const k of P.sections[n - 1].ev) {
      const c = cl.find((x) => x.key === k); if (!c) continue;
      for (const e of c.evidence) { if (seen.has(e.img)) continue; seen.add(e.img); items.push(Object.assign({}, e, { ctype: c.type, ctext: { en: c.en, ko: c.ko } })); }
    }
    return items;
  }
  function openPosterEvidence(n, from) {
    const p = posterPaper(); if (!p || !(n >= 1 && n <= 4)) return;
    const P = posterOf(p), t = T(), s = pst(), items = psEvidence(p, P, n), cnt = items.length, multi = cnt > 1;
    if (!cnt) return;
    const title = lt(P.sections[n - 1].title);
    const cards = items.map((e, i) => {
      const pdf = pdfPage(p, e.page);
      const rects = e.rects.map((r) => `<i style="left:${(r[0] * 100).toFixed(2)}%;top:${(r[1] * 100).toFixed(2)}%;width:${((r[2] - r[0]) * 100).toFixed(2)}%;height:${((r[3] - r[1]) * 100).toFixed(2)}%"></i>`).join("");
      const it = e.interp ? e.interp[LANG] : "";
      const cl = e.ctext ? e.ctext[LANG] : "";
      const cll = e.ctype === "l" ? s.evLim : e.ctype ? t.evClaim(e.ctype) : "";
      return `<article class="pp-fc" data-i="${i}" aria-roledescription="card" aria-label="${esc(t.cardOf(i + 1, cnt))}"${i ? ' aria-hidden="true"' : ""}>
        ${cl ? `<div class="pp-evc ps-evclaim"><small>${esc(cll)}</small><p>${esc(cl)}</p></div>` : ""}
        <div class="pp-evm"><span class="pp-evpt" style="--c:var(--g-${PGROUP[e.part] || "other"})">${esc(t.partL[e.part] || t.partL.other)}</span><span class="pp-evl">${esc(evLabel(Object.assign({}, e, { secTitle: "" }), LANG))}${e.secTitle && e.section !== "Abstract" ? ` <span class="pp-evst">${esc(e.secTitle)}</span>` : ""}</span>${multi ? `<span class="pp-fcn">${esc(t.cardOf(i + 1, cnt))}</span>` : ""}</div>
        ${it ? `<div class="pp-fci"><span class="pp-fcil">${esc(t.interp)}</span><p>${esc(it)}</p></div>` : ""}
        <button type="button" class="pp-evimg" data-fz="${i}" aria-label="${esc(t.zoomC)}" style="aspect-ratio:${e.w} / ${e.h}"><img src="${esc(e.img)}" alt="" width="${e.w}" height="${e.h}" decoding="async"><span class="pp-evr" aria-hidden="true">${rects}</span><span class="pp-fzi" aria-hidden="true">${IC.zoom}</span></button>
        ${LANG === "ko" && e.ko ? `<div class="pp-fqt"><div class="pp-fqs" role="group" aria-label="${esc(t.qView)}"><button type="button" data-fq="tr" aria-pressed="true">${esc(t.tr)}</button><button type="button" data-fq="orig" aria-pressed="false">${esc(t.orig)}</button></div>
          <p class="pp-evko pp-fq-tr">${esc(e.ko)}</p><blockquote class="pp-evq pp-fq-orig" lang="en">${esc(showQuote(e.quote))}</blockquote></div>`
        : `<blockquote class="pp-evq" lang="en">${esc(showQuote(e.quote))}</blockquote>`}
        ${pdf ? `<a class="pp-fcpdf" href="${esc(pdf)}" target="_blank" rel="noopener">${esc(t.evPdf(e.page))}${IC.ext}</a>` : ""}
      </article>`;
    }).join("");
    const pills = multi ? `<div class="pp-fpills" role="tablist" aria-label="${esc(t.cardsL)}">${items.map((e, i) => `<button type="button" role="tab" data-fj="${i}" aria-selected="${i ? "false" : "true"}" aria-label="${esc(t.goCard(evLabel(e, LANG)))}"><b>${i + 1}</b>p.${e.page}${e.section && e.section !== "Abstract" ? ` <small>${esc(e.section)}</small>` : e.section === "Abstract" ? ` <small>${esc(LANG === "ko" ? "초록" : "Abs.")}</small>` : ""}</button>`).join("")}</div>` : "";
    const ctl = multi ? `<div class="pp-fctl"><button type="button" class="pp-fb" data-fs="-1" aria-label="${esc(t.prevC)}">${IC.back}</button><span class="pp-fcount" aria-live="polite"><b>1</b> / ${cnt}</span><button type="button" class="pp-fb" data-fs="1" aria-label="${esc(t.nextC)}">${IC.chev}</button></div><p class="pp-fhint">${esc(t.tapNext)}</p>` : "";
    openOverlay(`<section class="pp-panel pp-evpanel ps-evpanel" role="dialog" aria-modal="true" aria-labelledby="ppEvT" data-sec="${n}" data-id="${esc(p.id)}">
      <header class="pp-ph"><p class="pp-eyb" id="ppEvT">${IC.ev}${esc(s.evSec(n, title))}</p><button type="button" class="pp-x-btn" data-close="1" aria-label="${esc(t.close)}">${IC.x}</button></header>
      <div class="pp-pbody">
        <div class="pp-deck${multi ? " multi" : " single"}" data-n="${cnt}" style="--n:${cnt}">${pills}<div class="pp-fstack" tabindex="${multi ? 0 : -1}">${cards}</div>${ctl}</div>
        <p class="pp-evn">${esc(t.evNote)}</p></div>
    </section>`, "pp-ev", from);
    if (ovl) { mountDeck(ovl.el.querySelector(".pp-deck")); ovl.lang = LANG; ovl.poster = { n, from, id: p.id }; }
  }
  // ----- poster blocks -----
  function blockHead(p, b, extra) {
    const pg = b.page ? pgLink(p, b.page, b.pageLabel ? lt(b.pageLabel) : "") : "";
    if (!b.title && !pg && !extra) return "";
    return `<div class="ps-bt"><span>${esc(lt(b.title))}</span>${extra || ""}${pg}</div>`;
  }
  const capHTML = (p, b) => (b.cap ? `<p class="ps-cap">${esc(lt(b.cap))}${b.capPage ? " " + pgLink(p, b.capPage) : ""}</p>` : "");
  // Stat-tile value width in "digit units": digits are tabular (~0.6em in the display font), so the CSS can size
  // the value from the tile's own width (container query units) and keep wide values such as 445,000+ inside the card.
  const TILE_EM = { " ": 0.25, ",": 0.3, ".": 0.3, ":": 0.3, "·": 0.36, "/": 0.4, "−": 0.5, "-": 0.4, "–": 0.55, "~": 0.6, "×": 0.6, "+": 0.62, "<": 0.62, ">": 0.62, "≤": 0.62, "≥": 0.62, "%": 0.8 };
  function tileUnits(v) {
    let u = 0;
    for (const ch of String(v == null ? "" : v).trim()) {
      if (/[0-9]/.test(ch)) u += 0.6;
      else if (TILE_EM[ch] != null) u += TILE_EM[ch];
      else if (/[A-Z]/.test(ch)) u += 0.72;
      else if (/[a-z]/.test(ch)) u += 0.58;
      else u += 0.95;
    }
    return Math.max(1, Math.ceil((u / 0.6) * 10) / 10);
  }
  function blockHTML(p, P, b) {
    const t = T(), s = pst();
    switch (b.t) {
      case "summary": return `<p class="ps-sum">${esc((p.summary || {})[LANG] || "")}</p>`;
      case "flow": {
        const head = b.title || b.page ? `<div class="ps-bt ps-flowh"><span>${esc(lt(b.title))}</span>${b.page ? pgLink(p, b.page) : ""}</div>` : "";
        return `${head}<ol class="ps-flow">${b.steps.map((x, i) => `<li class="ps-fl"><b>${esc(lt(x.a))}</b><small>${esc(lt(x.b))}</small>${i < 2 ? `<span class="ps-arr" aria-hidden="true"></span>` : ""}</li>`).join("")}</ol>`;
      }
      case "tiles": {
        const tiles = `<div class="ps-tiles n-${b.items.length}">${b.items.map((x) => `<div class="ps-tile"><b style="--vn:${tileUnits(x.v)}">${esc(x.v)}</b><span>${esc(lt(x.l))}</span>${x.page ? `<em class="ps-tilepg">${pgLink(p, x.page)}</em>` : ""}</div>`).join("")}</div>`;
        if (b.title) return `<div class="ps-blk">${blockHead(p, b)}${tiles}</div>`;
        return `<div class="ps-tilewrap">${tiles}${b.page ? `<p class="ps-src">${pgLink(p, b.page)}</p>` : ""}</div>`;
      }
      case "split": {
        const tot = b.segs.reduce((a, x) => a + x.n, 0);
        const pc = (x) => (x.n / tot) * 100;
        return `<div class="ps-blk">${blockHead(p, b)}
          <div class="ps-stack" role="img" aria-label="${esc(b.segs.map((x) => `${lt(x.l)} ${x.n} (${pc(x).toFixed(1)}%)`).join(", "))}">${b.segs.map((x, i) => `<i class="sg-${i}${pc(x) < 12 ? " ps-sm" : ""}" style="width:${pc(x).toFixed(2)}%"><b>${esc(x.n.toLocaleString("en-US"))}</b></i>`).join("")}</div>
          <div class="ps-leg">${b.segs.map((x, i) => `<span><i class="sg-${i}"></i>${esc(lt(x.l))} <b>${esc(x.n.toLocaleString("en-US"))}</b> · ${pc(x).toFixed(1)}%</span>`).join("")}</div>${capHTML(p, b)}</div>`;
      }
      case "bars": {
        const w = (v) => ((v / b.max) * 100).toFixed(2);
        if (b.style === "plain") {
          return `<div class="ps-blk">${blockHead(p, b)}<ul class="ps-hbars ${b.cols === 2 ? "ps-dom" : ""}">${b.items.map((x) => `<li class="${x.hi ? "hi" : ""}"><span class="ps-hl">${esc(lt(x.l))}</span><span class="ps-ht"><i style="width:${w(x.v)}%"></i></span><b class="ps-hv">${esc(barVal(b, x, LANG))}</b></li>`).join("")}</ul>${capHTML(p, b)}</div>`;
        }
        const vals = b.items.map((x) => barVal(b, x, LANG)), lw = Math.max(40, Math.max(...vals.map((v) => v.length)) * 10 + 6);
        const key = b.ref ? `<span class="ps-refkey"><i></i>${esc(lt(b.ref.l))}</span>` : "";
        return `<div class="ps-blk ps-lbblk">${blockHead(p, b, key)}
          <ol class="ps-lb ${b.num ? "" : "nonum"}" style="--lv:${lw}px">${b.items.map((x, i) => `<li class="${x.hi ? "top" : ""}">${b.num ? `<span class="ps-rk">${i + 1}</span>` : ""}<span class="ps-nm"><b>${esc(lt(x.l))}</b>${x.sub ? `<small>${esc(lt(x.sub))}</small>` : ""}</span>
            <span class="ps-lt"><i style="width:${w(x.v)}%"></i>${b.ref ? `<em class="ps-ref" style="left:${w(b.ref.v)}%" aria-hidden="true"></em>` : ""}</span><b class="ps-lv">${esc(vals[i])}</b></li>`).join("")}</ol>${capHTML(p, b)}</div>`;
      }
      case "scale": {
        const pos = (v) => (((v - b.min) / (b.max - b.min)) * 100);
        const best = b.marks.find((m) => m.k === "best"), ref = b.marks.find((m) => m.k === "ref");
        const lab = (m) => `<span class="ps-lab ${m.k}" style="left:${Math.min(90, Math.max(10, pos(m.v))).toFixed(2)}%"><b>${m.v}</b><small>${esc(lt(m.l))}</small></span>`;
        const aria = [`${b.min}${b.lo ? " " + lt(b.lo) : ""}`].concat(b.marks.map((m) => `${m.v} ${lt(m.l)}`), [`${b.max}${b.hi ? " " + lt(b.hi) : ""}`]).join(", ");
        return `<div class="ps-blk ps-scaleblk">${blockHead(p, b)}
          <div class="ps-scale" role="img" aria-label="${esc(aria)}">
            <div class="ps-sc-top">${best ? lab(best) : ""}${ref ? lab(ref) : ""}</div>
            <div class="ps-sc-track">${best ? `<i class="ps-sc-fill" style="width:${pos(best.v).toFixed(2)}%"></i>` : ""}<i class="ps-sc-m zero" style="left:0%"></i>${best ? `<i class="ps-sc-m best" style="left:${pos(best.v).toFixed(2)}%"></i>` : ""}${ref ? `<i class="ps-sc-m ref" style="left:${pos(ref.v).toFixed(2)}%"></i>` : ""}<i class="ps-sc-m end" style="left:100%"></i></div>
            <div class="ps-sc-bot"><span class="ps-lab0"><b>${b.min}</b>${b.lo ? `<small>${esc(lt(b.lo))}</small>` : ""}</span><span class="ps-lab100"><b>${b.max}</b>${b.hi ? `<small>${esc(lt(b.hi))}</small>` : ""}</span></div>
          </div>${capHTML(p, b)}</div>`;
      }
      case "claims": {
        const cl = claimsOf(p).filter((c) => c.type === "k");
        const kps = cl.length ? cl.map((c) => ({ text: c[LANG], pages: [...new Set(c.evidence.map((e) => e.page))].sort((a, z) => a - z) }))
          : ((p.key_points || {})[LANG] || []).map((k) => ({ text: k, pages: [] }));
        if (!kps.length) return "";
        return `<ol class="ps-claims">${kps.slice(0, 3).map((k, i) => `<li><span class="ps-ci" aria-hidden="true">${i + 1}</span><p>${esc(k.text)}</p><span class="ps-pgs">${k.pages.slice(0, 3).map((n) => pgLink(p, n)).join("")}</span></li>`).join("")}</ol>`;
      }
      case "bullets":
        return `<div class="ps-blk">${blockHead(p, b)}<ul class="ps-buls">${b.items.map((x) => `<li><p>${esc(lt(x.t))}</p>${x.page ? pgLink(p, x.page) : ""}</li>`).join("")}</ul>${capHTML(p, b)}</div>`;
      case "eval": {
        const ec = normEvalCheck(p); if (!ec) return "";
        return `<div class="ps-ev">
          <div class="ps-scoperow"><span class="pp-spill">${esc(ec.label[LANG])}</span><span class="ps-hint">${esc(ec.hint[LANG])}</span></div>
          <p class="ps-ehead">${esc(ec.headline[LANG])}</p>
          ${ec.setup ? `<p class="ps-esetup">${esc(ec.setup[LANG])}</p>` : ""}
          ${ec.pages.length ? `<span class="ps-pgs">${ec.pages.map((n) => pgLink(p, n)).join("")}</span>` : ""}</div>`;
      }
      case "lims": {
        const lm = normLimits(p);
        const inner = lm && lm.items.length ? `<ul class="ps-lims">${lm.items.map((x) => `<li><p>${esc(x[LANG])}</p>${x.page ? pgLink(p, x.page) : ""}</li>`).join("")}</ul>`
          : `<p class="ps-lmnone">${esc(t.lmNone)}</p>`;
        return `<div class="ps-blk ps-limblk"><div class="ps-bt"><span>${esc(s.limT)}</span></div>${inner}</div>`;
      }
      case "repro": {
        const rp = normRepro(p), chk = [];
        for (const k of ["code", "weights", "data"]) {
          const it = rp && rp.items.find((x) => x.k === k);
          const ok = !!it && it.status === "public", prom = !!it && it.status === "promised";
          const inner = `<i class="ps-ck ${ok ? "ok" : prom ? "prom" : "no"}" aria-hidden="true">${ok ? "✓" : prom ? "…" : "–"}</i><span class="ps-ckk">${esc(t.rpK[k])}</span><b class="ps-ckv">${esc(ok ? s.rpYes : prom ? s.rpProm : s.rpNo)}</b>`;
          chk.push(it && it.url ? `<li><a class="ps-ckr" href="${esc(it.url)}" target="_blank" rel="noopener">${inner}${IC.ext}</a></li>` : `<li><span class="ps-ckr">${inner}${it && it.page ? pgLink(p, it.page) : ""}</span></li>`);
        }
        const cv = P.computeShort ? lt(P.computeShort) : rp && rp.compute ? rp.compute[LANG] : "";
        chk.push(`<li class="ps-ckc"><span class="ps-ckr"><i class="ps-ck ${cv ? "info" : "no"}" aria-hidden="true">${cv ? "◷" : "–"}</i><span class="ps-ckk">${esc(t.rpComp)}</span><b class="ps-ckv">${esc(cv || s.rpNo)}</b>${rp && rp.compute && rp.compute.page ? pgLink(p, rp.compute.page) : ""}</span></li>`);
        return `<div class="ps-blk"><div class="ps-bt"><span>${esc(s.rpT)}</span></div><ul class="ps-chks">${chk.join("")}</ul></div>`;
      }
      case "two": return `<div class="ps-two ${b.blocks[0].t === "eval" ? "ps-ev2" : ""}">${b.blocks.map((x) => blockHTML(p, P, x)).join("")}</div>`;
    }
    return "";
  }
  function psSecHTML(p, P, sec) {
    const s = pst(), t = T(), n = sec.n, ti = lt(sec.title), cnt = psEvidence(p, P, n).length;
    const btn = cnt ? `<button type="button" class="ps-evb" data-pp="psev" data-s="${n}" aria-haspopup="dialog" aria-label="${esc(s.evAria(ti, cnt))}">${IC.ev}<span>${esc(t.ev)}</span><b>${cnt}</b></button>` : "";
    return `<section class="ps-sec ps-s${n}" data-ps-sec="${n}" data-step="${n}" aria-label="${esc(ti)}"><div class="ps-sh"><h3 class="ps-h"><span class="ps-n" aria-hidden="true">${["①", "②", "③", "④"][n - 1]}</span><span>${esc(ti)}</span></h3>${btn}</div>${sec.blocks.map((b) => blockHTML(p, P, b)).join("")}</section>`;
  }
  function posterArticle(p, P) {
    const t = T(), s = pst(), ec = normEvalCheck(p), rp = normRepro(p), lk = p.links || {};
    const uArxiv = safeUrl(lk.arxiv), uPdf = safeUrl(lk.pdf), uRead = uArxiv || uPdf;
    const affs = (p.affiliations || []).join(" · ");
    const ic = { code: IC.code, weights: IC.cube, data: IC.db }, pills = [];
    for (const it of headRepro(rp)) {
      const k = it.k;
      if (it.status === "public") pills.push(it.url ? `<a class="ps-rp ok" href="${esc(it.url)}" target="_blank" rel="noopener">${ic[k]}<span>${esc(t.rpK[k])} ${esc(s.rpYes)}</span>${IC.ext}</a>` : `<span class="ps-rp ok">${ic[k]}<span>${esc(t.rpK[k])} ${esc(s.rpYes)}</span></span>`);
      else pills.push(`<span class="ps-rp prom">${ic[k]}<span>${esc(t.rpK[k])} ${esc(s.rpProm)}</span></span>`);
    }
    // direct reading links first: arXiv · PDF · Hugging Face · Project (only the ones the paper has)
    const reads = [["arxiv", uArxiv, t.arxiv], ["pdf", uPdf, t.pdf], ["hf", safeUrl(lk.hf), t.hfPage], ["project", safeUrl(lk.project), t.project]]
      .filter((x) => x[1]).map(([k, u, l]) => `<a class="ps-rd ps-rd-${k}" href="${esc(u)}" target="_blank" rel="noopener">${k === "hf" ? IC.up : k === "project" ? IC.ext : IC.doc}<span>${esc(l)}</span>${k === "hf" || k === "project" ? "" : IC.ext}</a>`);
    if (reads.length) pills.unshift(`<span class="ps-rds" role="group" aria-label="${esc(t.readL)}">${reads.join("")}</span>`);
    const cp = P.computePill ? lt(P.computePill) : rp && rp.compute ? rp.compute[LANG] : "";
    if (cp) pills.push(`<span class="ps-rp comp">${IC.chip}<span>${esc(t.rpComp)} · ${esc(cp)}</span></span>`);
    return `<article class="ps-poster glass" data-id="${esc(p.id)}" data-focus="${st.ps}" role="group" aria-roledescription="slide" aria-label="${esc(p.title)}">
          <header class="ps-head">
            <div class="ps-htop"><span class="ps-scope">${IC.scope}<span>${esc(ec ? ec.label[LANG] : t.tag)}</span></span>
              ${uArxiv ? `<a class="ps-id ps-idl" href="${esc(uArxiv)}" target="_blank" rel="noopener" aria-label="arXiv ${esc(p.id)}">arXiv ${esc(p.id)} · ${esc(p.published)}${IC.ext}</a>` : `<span class="ps-id">arXiv ${esc(p.id)} · ${esc(p.published)}</span>`}</div>
            <h2 class="ps-title">${uRead ? `<a href="${esc(uRead)}" target="_blank" rel="noopener">${esc(p.title)}</a>` : esc(p.title)}</h2>
            ${P.oneliner ? `<p class="ps-oneliner"><span>${esc(lt(P.oneliner))}</span></p>` : ""}
            <p class="ps-by"><span>${esc(t.authors(p.authors, p.author_count || p.authors.length))}</span>${affs ? `<span class="ps-aff">${esc(affs)}</span>` : ""}</p>
            <div class="ps-hbot"><div class="ps-rps">${pills.join("")}</div></div>
          </header>
          <div class="ps-grid">${P.sections.map((x) => psSecHTML(p, P, x)).join("")}</div>
        </article>`;
  }
  const DOCK_IC = () => [IC.grid, IC.layers, IC.spark, IC.shield, IC.warn];
  function psTipHTML(list, i, dir) {
    const s = pst(), q = list[mod(i + dir, list.length)];
    return `<small>${esc(dir < 0 ? s.prevTo : s.nextTo)}</small><span>${esc(shortTitle(q.title))}</span>`;
  }
  const storyHTML = (list) => list.map((q, i) => `<button type="button" class="ps-seg${i < st.ci ? " past" : ""}${i === st.ci ? " on" : ""}" data-pp="psjump" data-i="${i}" title="${esc((i + 1) + " · " + shortTitle(q.title))}" aria-label="${esc(pst().goP(i + 1, shortTitle(q.title)))}"${i === st.ci ? ' aria-current="true"' : ""}><i></i></button>`).join("");
  function posterHTML(list) {
    const t = T(), s = pst(), n = list.length;
    st.ci = mod(st.ci, n);
    const p = list[st.ci], P = posterOf(p), step = st.ps, dis = n < 2 ? " disabled" : "", ic = DOCK_IC();
    dkOpen = false; dkLast.act = step; // a fresh navigator starts collapsed, and its first paint is not a "change"
    return `<section class="pp-car ps-car" aria-roledescription="carousel" aria-label="${esc(t.title)}">
      <div class="ps-top">
        <div class="ps-story" id="psStory" role="group" aria-label="${esc(s.papersL)}">${storyHTML(list)}</div>
        <div class="ps-pn" role="group" aria-label="${esc(s.papersL)}">
          <button type="button" class="ps-nav" data-pp="pspaper" data-d="-1" aria-label="${esc(s.prevP)}"${dis}>${IC.back}</button>
          <button type="button" class="ps-cnt" id="psCnt" data-pp="psjumpopen" aria-haspopup="dialog" aria-label="${esc(s.jumpOpen + " · " + s.cnt(st.ci + 1, n))}"${dis}><b>${st.ci + 1}</b> / ${n}</button>
          <button type="button" class="ps-nav" data-pp="pspaper" data-d="1" aria-label="${esc(s.nextP)}"${dis}>${IC.chev}</button>
        </div>
        ${actsHTML(p.id, "ps-act", "psAct")}
        <div class="ps-shw"><button type="button" class="ps-share" id="psShare" data-pp="psshare" aria-haspopup="dialog" aria-expanded="false" aria-controls="psShareMenu" aria-label="${esc(s.shareL)}" title="${esc(s.shareL)}">${IC.up}</button><span class="ps-copied" id="psCopied" role="status" aria-live="polite"></span></div>
      </div>
      <div class="ps-scroll" id="psScroll">${posterArticle(p, P)}</div>
      <button type="button" class="ps-side prev" data-pp="pspaper" data-d="-1" aria-label="${esc(s.prevP)}"${dis}${n <= 1 ? " hidden" : ""}>${IC.back}<span class="ps-tip" id="psTipP" aria-hidden="true">${psTipHTML(list, st.ci, -1)}</span></button>
      <button type="button" class="ps-side next" data-pp="pspaper" data-d="1" aria-label="${esc(s.nextP)}"${dis}${n <= 1 ? " hidden" : ""}>${IC.chev}<span class="ps-tip" id="psTipN" aria-hidden="true">${psTipHTML(list, st.ci, 1)}</span></button>
      <nav class="ps-dock${step ? " spot" : ""}" id="psDock" data-open="false" aria-label="${esc(s.stepsLabel)}"><button type="button" class="ps-dtrig" id="psDTrig" data-pp="psdock" aria-haspopup="true" aria-expanded="false" aria-controls="psDMenu" aria-label="${esc(s.dkOpen(s.stepsS[step]))}" title="${esc(s.dkOpen(s.stepsS[step]))}">${ic[step]}</button><div class="ps-dmenu" id="psDMenu" role="group" aria-label="${esc(s.stepsLabel)}">${walkBtnHTML()}<i class="ps-dsep" aria-hidden="true"></i>${s.steps.map((l, i) => `<button type="button" class="ps-dk${i === step ? " on" : ""}" data-pp="psstep" data-s="${i}" aria-label="${esc(l)}" title="${esc(l)}" aria-pressed="${i === step}">${ic[i]}<span>${esc(s.stepsS[i])}</span></button>`).join("")}${Adv ? '<i class="ps-dsep" aria-hidden="true"></i>' + Adv.html({ variant: "row", lang: LANG, cls: "ps-adv" }) : ""}</div></nav>
    </section>`;
  }
  // the poster area fills what is left of the screen; the poster itself scrolls inside it, the floating dock rides on top of it
  function fitPoster() {
    const sec = document.querySelector(".ps-car"); if (!sec) return;
    const vh = root.innerHeight, top = sec.getBoundingClientRect().top + root.scrollY;
    sec.style.setProperty("--ps-h", Math.max(300, Math.round(vh - top - 8)) + "px");
  }
  // section navigator (bottom right): one translucent circle showing the active section's icon; a click unfolds it upward into the full list + Play/Pause.
  // It turns opaque with a springy pop whenever something changes (section, paper, Play/Pause) and fades back to translucent a moment later.
  let dkOpen = false, dkPopT = 0;
  const dkLast = { act: -1 };
  const dkEl = () => document.getElementById("psDock");
  function psDockPop() {
    const d = dkEl(); if (!d) return;
    clearTimeout(dkPopT); d.classList.remove("pop"); void d.offsetWidth; d.classList.add("pop");
    dkPopT = setTimeout(() => { const e = dkEl(); if (e) e.classList.remove("pop"); }, 1300);
  }
  function psDockOpen(open, focusTrig) {
    const d = dkEl(); dkOpen = !!open && !!d; if (!d) return;
    if (dkOpen) d.style.setProperty("--ps-dh", Math.ceil(d.scrollHeight) + "px");
    d.dataset.open = String(dkOpen);
    if (dkOpen) Back.open("dock", () => psDockOpen(false)); else Back.closed("dock");
    psDockPaint();
    if (!dkOpen && focusTrig) { const t = document.getElementById("psDTrig"); if (t) t.focus({ preventScroll: true }); }
  }
  // dock: the lit item is the spotlighted section, or - in the overview - the section currently in view (scroll-spy)
  function psDockPaint() {
    const dock = dkEl(); if (!dock) return;
    const act = st.ps || st.spy, s = pst();
    dock.classList.toggle("spot", st.ps > 0); dock.dataset.sec = String(act);
    dock.querySelectorAll(".ps-dk").forEach((b) => { const k = +b.dataset.s; b.classList.toggle("on", k === act); b.setAttribute("aria-pressed", String(k === st.ps)); });
    const t = document.getElementById("psDTrig");
    if (t) { const l = dkOpen ? s.dkClose : s.dkOpen(s.stepsS[act]); t.innerHTML = dkOpen ? IC.x : DOCK_IC()[act]; t.setAttribute("aria-label", l); t.title = l; t.setAttribute("aria-expanded", String(dkOpen)); }
    if (dkLast.act !== act) { if (dkLast.act >= 0 && !dkOpen) psDockPop(); dkLast.act = act; }
  }
  let spyHold = 0; // while the poster glides back to the top, the dock keeps showing Overview instead of flickering through sections
  function psSpy() {
    const box = document.getElementById("psScroll"); if (!box || st.ps || performance.now() < spyHold) return;
    let k = 0;
    if (box.scrollTop > 8) {
      const bt = box.getBoundingClientRect().top, h = box.clientHeight, y0 = bt + h * 0.12, y1 = bt + h * 0.62;
      let best = 0, last = 0;
      box.querySelectorAll(".ps-sec[data-ps-sec]").forEach((el) => {
        const r = el.getBoundingClientRect(), ov = Math.min(r.bottom, y1) - Math.max(r.top, y0);
        last = +el.dataset.psSec;
        if (ov > best + 8) { best = ov; k = +el.dataset.psSec; }
      });
      if (box.scrollTop + h >= box.scrollHeight - 6) k = last;
    }
    if (k !== st.spy) { st.spy = k; psDockPaint(); }
  }
  let spyRaf = 0;
  function psSpyLater() { if (spyRaf) return; spyRaf = requestAnimationFrame(() => { spyRaf = 0; psSpy(); }); }
  function psPaint(scroll) {
    const post = psCur(); if (!post) return;
    const k = st.ps;
    post.dataset.focus = String(k);
    psDockPaint();
    const box = document.getElementById("psScroll"); if (!box || !scroll) return;
    const beh = reduced() ? "auto" : "smooth";
    if (!k) { box.scrollTo({ top: 0, behavior: beh }); return; }
    const el = post.querySelector(`.ps-sec[data-ps-sec="${k}"]`); if (!el) return;
    const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 10;
    box.scrollTo({ top: Math.max(0, top), behavior: beh });
  }
  // spotlight section k (1-4) at its top-level block b, or the poster top (k = 0); the walkthrough keeps going from there if it is playing
  function psGo(k, b) { k = Math.max(0, Math.min(4, k | 0)); if (k) walkSet(k - 1, Math.max(0, b | 0), true); else walkTop(true); }
  function psOverview(scroll) { st.ps = 0; st.spy = 0; spyHold = performance.now() + 1100; psPaint(scroll); setTimeout(psSpy, 1150); }
  // ---------- walkthrough controller: hands-free section -> top-level block spotlight inside the current poster ----------
  const WALK_KEY = "openpick-papers-walk";
  const Adv = window.OpenPickAdvance || null; // one auto-advance pace for every view (advance.js)
  const TP = window.OpenPickTitlePop || null; // NB-621: the title pops in grapheme by grapheme before the block walkthrough starts
  let tpIntro = 0, tpStart = 0; // intro length (ms) still owed to the title pop of the poster that just became active, and when it started
  const advK = () => (Adv ? Adv.scale() : 1);
  const wk = { auto: (() => { try { return localStorage.getItem(WALK_KEY) !== "0"; } catch (e) { return true; } })(), run: false, id: "", s: -1, b: -1, t: 0, ms: 0 };
  const walkIn = (s) => `${wk.run ? IC.pause : IC.play}<span>${esc(wk.run ? s.wkPauseS : s.wkPlayS)}</span>`;
  function walkBtnHTML() {
    const s = pst(), l = wk.run ? s.wkPause : s.wkPlay;
    return `<button type="button" class="ps-wk${wk.run ? " on" : ""}" id="psWalk" data-pp="pswalk" aria-pressed="${wk.run}" aria-label="${esc(l)}" title="${esc(l)}">${walkIn(s)}</button>`;
  }
  function walkBtnPaint() {
    const b = document.getElementById("psWalk"); if (!b) { wakeSync(); return; }
    const s = pst(), l = wk.run ? s.wkPause : s.wkPlay;
    b.classList.toggle("on", wk.run); b.setAttribute("aria-pressed", String(wk.run)); b.setAttribute("aria-label", l); b.title = l; b.innerHTML = walkIn(s);
    const post = psCur(); if (post && post.dataset.walk) post.dataset.walk = wk.run ? "run" : "pause";
    wakeSync();
  }
  const walkMap = (post) => (post ? [...post.querySelectorAll(".ps-sec[data-ps-sec]")].map((sec) => walkBlocks(sec)) : []);
  // keep the screen awake while the hands-free walkthrough is actually moving (carousel, visible tab, no dialog holding it)
  const wl = createWakeLock(typeof navigator !== "undefined" ? navigator : null, document);
  const wakeWanted = () => !!wk.run && st.view === "car" && !!psCur() && document.visibilityState === "visible" && !walkBlocked();
  function wakeSync() { try { wl.set(wakeWanted()); } catch (e) { /* ignore */ } }
  function walkBlocked() {
    if (document.hidden || ovl || sheet || shareMenu || hd.sync.open || gd.open || fd.open) return true;
    const m = document.getElementById("brandSwMenu"); return !!(m && !m.hidden);
  }
  function walkClear() { clearTimeout(wk.t); wk.t = 0; }
  function walkArm(ms) { walkClear(); if (!wk.run) return; wk.ms = ms; wk.t = setTimeout(walkTick, ms); }
  function walkTick() {
    wk.t = 0; if (!wk.run) return;
    wakeSync();
    const post = psCur(); if (!post || st.view !== "car") { walkStop(); return; }
    if (walkBlocked()) { if (post.dataset.walk) post.dataset.walk = "hold"; wk.t = setTimeout(walkTick, 700); return; }
    if (post.dataset.walk === "hold") { walkSet(wk.s, wk.b, true); return; } // a dialog closed: read the block again from the start
    const nx = walkNext(walkMap(post).map((g) => g.length), wk.s, wk.b);
    if (nx.done) walkTop(true); else walkSet(nx.s, nx.b, true);
  }
  function walkUnpaint(post) {
    if (!post) return;
    post.querySelectorAll(".ps-wb").forEach((el) => { el.classList.remove("ps-wb", "ps-wb-on", "ps-wb-re"); el.style.removeProperty("--wk-ms"); });
    delete post.dataset.walk;
  }
  // Paint the step in one synchronous pass and never strip a block that stays in the lit section: walkUnpaint() used to remove .ps-wb
  // from every block and the forced reflow for the pace bar ran before the later siblings got .ps-wb back, so those siblings were
  // committed at opacity 1 and then faded to .62 - a visible flash right before the target block lit up.
  function walkPaintBlocks(post, map, s, b, ms, entering) {
    // every top-level block of every section carries .ps-wb while the walk is on (CSS dims the non-lit ones only inside the lit section),
    // so a section that becomes lit already has its blocks dimmed instead of starting bright and fading
    const keep = new Set(map.flat(2)), on = new Set(map[s][b]), again = [];
    post.querySelectorAll(".ps-wb").forEach((el) => { if (!keep.has(el)) { el.classList.remove("ps-wb", "ps-wb-on", "ps-wb-re"); el.style.removeProperty("--wk-ms"); } });
    keep.forEach((el) => {
      el.classList.add("ps-wb");
      if (on.has(el)) {
        el.style.setProperty("--wk-ms", ms + "ms");
        if (el.classList.contains("ps-wb-on")) again.push(el); else { el.classList.remove("ps-wb-re"); el.classList.add("ps-wb-on"); }
      } else { el.classList.remove("ps-wb-on", "ps-wb-re"); el.style.removeProperty("--wk-ms"); }
    });
    const snap = entering ? map[s].flat().filter((el) => !on.has(el)) : [];
    if (snap.length) snap.forEach((el) => el.classList.add("ps-wb-snap"));
    if (again.length) again.forEach((el) => el.classList.add("ps-wb-re")); // same block lit again (a dialog closed): restart only its pace bar
    if (again.length || snap.length) {
      void post.offsetWidth; // commit the snapped .62 / the cleared bar while every sibling keeps its dimming
      snap.forEach((el) => el.classList.remove("ps-wb-snap"));
      again.forEach((el) => el.classList.remove("ps-wb-re"));
    }
  }
  // light section s / block b: the section is spotlighted (others soften), the block gets the accent ring and brighter ink, siblings are subdued
  function walkSet(s, b, scroll) {
    const post = psCur(); if (!post) return;
    const map = walkMap(post);
    if (!map[s] || !map[s].length) { walkTop(scroll); return; }
    b = Math.min(Math.max(0, b | 0), map[s].length - 1);
    // entering a section from the top or from another section: its non-lit blocks are still at opacity 1 (their section was only
    // dimmed as a whole). Snap them to .62 before the section brightens, otherwise they swell to ~.74 effective opacity mid-transition.
    const entering = wk.s !== s;
    wk.s = s; wk.b = b; wk.id = post.dataset.id || wk.id;
    st.ps = s + 1; st.spy = 0; spyHold = 0;
    // no full unpaint here: blocks that stay in the lit section keep their .ps-wb (and their dimming) across the step
    post.dataset.walk = wk.run ? "run" : "pause";
    psPaint(false);
    const ms = walkDwell(walkTextLen(map[s][b]), advK());
    walkPaintBlocks(post, map, s, b, ms, entering);
    const moved = scroll ? walkScrollTo(post, s, map[s][b], b === 0) : false;
    walkArm(ms + (moved && !reduced() ? WALK.scrollPad : 0));
  }
  // back to the poster top: no spotlight, a short breather on the header, then section 1 again
  // the top breather lasts at least as long as the title pop of a poster that just became active
  function walkTopWait() { const left = tpIntro ? Math.max(0, tpIntro - (performance.now() - tpStart)) : 0; return Math.max(walkTopMs(advK()), Math.round(left)); }
  function walkTop(scroll) {
    const post = psCur(); walkClear();
    wk.s = -1; wk.b = -1;
    walkUnpaint(post);
    psOverview(scroll);
    walkArm(walkTopWait() + (scroll && !reduced() ? WALK.scrollPad : 0));
    tpIntro = 0;
  }
  function walkZone() {
    const box = document.getElementById("psScroll"); if (!box) return null;
    const br = box.getBoundingClientRect();
    let lim = br.bottom;
    for (const el of [document.getElementById("psDTrig"), railOn() ? null : document.querySelector("#ppSDock:not([hidden]) .dock-pill")]) { const r = el && el.getBoundingClientRect(); if (r && r.height && r.top < lim && r.top > br.top) lim = r.top; } // navigator circle, and the bottom-centre status dock when it is not the desktop rail
    return { box, br, safeTop: br.top + 10, safeBottom: lim - 14 };
  }
  function walkScrollTo(post, s, els, withHead) {
    const z = walkZone(); if (!z || !els || !els.length) return false;
    let top = Infinity, bot = -Infinity;
    els.forEach((el) => { const r = el.getBoundingClientRect(); top = Math.min(top, r.top); bot = Math.max(bot, r.bottom); });
    if (withHead) { const h = post.querySelector(`.ps-sec[data-ps-sec="${s + 1}"]`); if (h) { const t = h.getBoundingClientRect().top; if (bot - t <= z.safeBottom - z.safeTop) top = t; } }
    top -= 8; bot += 8; // room for the ring
    const y = walkScrollY({ scrollTop: z.box.scrollTop, top, bottom: bot, safeTop: z.safeTop, safeBottom: z.safeBottom, max: z.box.scrollHeight - z.box.clientHeight });
    if (Math.abs(y - z.box.scrollTop) < 2) return false;
    z.box.scrollTo({ top: y, behavior: reduced() ? "auto" : "smooth" });
    return true;
  }
  function walkStore() { try { localStorage.setItem(WALK_KEY, wk.auto ? "1" : "0"); } catch (e) { /* ignore */ } }
  // resume: from the current block when it is still on screen, else from the first block in view (or the top breather near the top)
  function walkResume() {
    const post = psCur(), z = walkZone(); if (!post || !z) return;
    const map = walkMap(post), vis = (g) => g.some((el) => { const r = el.getBoundingClientRect(); return r.bottom > z.safeTop + 24 && r.top < z.safeBottom - 24; });
    if (wk.s >= 0 && map[wk.s] && map[wk.s][wk.b] && vis(map[wk.s][wk.b])) { walkSet(wk.s, wk.b, true); return; }
    if (z.box.scrollTop <= 8) { walkTop(false); return; }
    for (let s = 0; s < map.length; s++) for (let b = 0; b < map[s].length; b++) if (vis(map[s][b])) { walkSet(s, b, true); return; }
    walkTop(true);
  }
  function walkPlay() { wk.auto = true; walkStore(); wk.run = true; walkBtnPaint(); walkResume(); }
  function walkPause(byUser) { wk.run = false; walkClear(); if (byUser) { wk.auto = false; walkStore(); } walkBtnPaint(); }
  function walkToggle() { if (wk.run) walkPause(true); else walkPlay(); psDockPop(); }
  function walkStop() { wk.run = false; walkClear(); wk.id = ""; wk.s = -1; wk.b = -1; tpIntro = 0; wakeSync(); }
  // the reader took over (wheel / finger drag / scrollbar / scroll keys): stop at once and drop the dimming so nothing fights the thumb
  function walkUser() {
    const post = psCur(); if (!post) return;
    if (!wk.run && !post.dataset.walk) return;
    if (wk.run) walkPause(false);
    if (post.dataset.walk) { walkUnpaint(post); st.ps = 0; st.spy = 0; spyHold = 0; psPaint(false); psSpyLater(); }
  }
  // a poster was (re)drawn: a new paper starts at its top (and plays if the walkthrough is on); a redraw of the same paper keeps its place
  // a new pace restarts the block that is lit (or the breather at the poster top) with the new timing
  if (Adv) Adv.on(() => { psDockPop(); if (!wk.run || !psCur()) return; if (wk.s >= 0) walkSet(wk.s, wk.b, false); else walkArm(walkTopWait()); });
  function walkMount() {
    const post = psCur(); if (!post || st.view !== "car") { walkStop(); return; }
    const id = post.dataset.id || "";
    if (id !== wk.id) {
      wk.id = id; wk.s = -1; wk.b = -1; wk.run = wk.auto; walkBtnPaint();
      // a new poster (or the carousel shown again): the title pops in first, then the walkthrough starts as usual
      tpIntro = TP ? TP.play(post, { pace: Adv ? Adv.get() : 10, reduced: reduced(), delay: reduced() ? 0 : 160 }) : 0; tpStart = performance.now();
      if (tpIntro) tpIntro += reduced() ? 0 : 160;
      walkTop(false); return;
    }
    walkBtnPaint();
    if (wk.s >= 0) walkSet(wk.s, wk.b, false); else if (wk.run) walkArm(walkTopMs(advK()));
  }
  const psCur = () => document.querySelector("#psScroll > .ps-poster:not(.ps-leaving)");
  // ---------- paper-to-paper transition: the same directional vertical cover as the X explore carousel (app.css "carousel v2") ----------
  // next (→, next, swipe left, a later paper in the story bar / jump list): the current poster sinks down (moves down 14% of the
  // visible poster area, scales to .94, fades) while the next poster comes in from above on top of it and covers it.
  // previous (←, prev, swipe right, an earlier paper): the current poster rises up and fades on top while the previous poster rises from below.
  // Transform + opacity only, .46 s in / .44 s out, cubic-bezier(.25,.9,.3,1); reduced motion: a simple crossfade.
  const PS_SLIDE_MS = 440;
  let psAnimT = 0;
  function psRetire(box, old, kind) {
    // a poster still sliding out from an earlier, faster change goes at once
    box.querySelectorAll(":scope > .ps-leaving").forEach((n) => { if (n !== old) n.remove(); });
    const from = getComputedStyle(old).transform, fromOp = getComputedStyle(old).opacity;
    const drag = old.style.translate; // mid-drag feedback (touch) continues into the exit instead of snapping
    const sc = box.scrollTop; // read before the poster leaves the flow (taking it out resets the scroll position)
    old.getAnimations().forEach((a) => { try { a.cancel(); } catch (e) { /* ignore */ } });
    clearTimeout(old._tswT);
    old.style.transition = ""; old.style.translate = ""; old.style.opacity = "";
    old.classList.remove("ps-cover-in", "ps-rise-in");
    old.classList.add("ps-leaving");
    if (TP) TP.reset(old); // a poster leaving mid-pop shows its plain title
    old.classList.toggle("ps-leave-prev", kind === "prev");
    // pin the leaving poster where it is on screen and clip it to the visible slice of the poster, so it leaves like a full-screen card
    const cs = getComputedStyle(box), vh = box.clientHeight;
    old.style.top = (parseFloat(cs.paddingTop) || 0) - sc + "px";
    old.style.clipPath = "inset(" + sc + "px 0 " + Math.max(0, old.offsetHeight - sc - vh) + "px 0)";
    old.style.left = (parseFloat(cs.paddingLeft) || 0) + "px";
    old.style.width = old.offsetWidth + "px";
    box.style.setProperty("--ps-vh", vh + "px");
    let start = { transform: "none", opacity: 1 };
    if (from && from !== "none") start.transform = from;
    const op = parseFloat(fromOp); if (isFinite(op)) start.opacity = op;
    let moved = 0;
    try { const m = new DOMMatrixReadOnly(start.transform === "none" ? undefined : start.transform); moved = Math.abs(m.m42) / Math.max(1, vh); } catch (e) { moved = 0; }
    const dur = Math.round(PS_SLIDE_MS * Math.max(0.35, 1 - moved));
    const ease = "cubic-bezier(.25, .9, .3, 1)";
    const dx = drag ? "translateX(" + drag.split(" ")[0] + ") " : "";
    if (old.animate) {
      if (reduced()) old.animate([{ opacity: start.opacity }, { opacity: 0 }], { duration: 300, easing: "ease", fill: "forwards" });
      else if (kind === "prev") old.animate([start, { transform: dx + "translate3d(0, " + (-vh) + "px, 0)", opacity: 0 }], { duration: dur, easing: ease, fill: "forwards" });
      else old.animate([start, { transform: dx + "translate3d(0, " + (vh * 0.14).toFixed(1) + "px, 0) scale(.94)", opacity: 0 }], { duration: dur, easing: ease, fill: "forwards" });
    }
    old.setAttribute("aria-hidden", "true");
    old.inert = true;
    let gone = false;
    const done = () => { if (gone) return; gone = true; old.remove(); if (!box.querySelector(":scope > .ps-leaving")) { box.classList.remove("ps-anim"); box.style.removeProperty("--ps-vh"); } };
    setTimeout(done, PS_SLIDE_MS + 260);
  }
  // show paper i (previous / next / story segment / jump list); the spotlight goes back to the overview and the poster to its top
  function psShow(i, d) {
    const list = posterList(), n = list.length; if (!n) return;
    const was = st.ci;
    i = mod(i, n); if (i === st.ci && !d) return;
    closeShare();
    // direction of the transition: the button / key / swipe direction, else where the target sits in the list
    const dir = d || (i === was ? 0 : i > was ? 1 : -1);
    st.ci = i; st.ps = 0; st.spy = 0;
    const sec = document.querySelector(".ps-car"); if (!sec) { render(); return; }
    const act = document.activeElement, inFl = act && act.closest && act.closest(".ps-side"), inPn = act && act.closest && act.closest(".ps-pn");
    const box = document.getElementById("psScroll"), p = list[st.ci], P = posterOf(p), s = pst();
    const old = box && psCur();
    const slide = !!(box && old && dir && old.animate);
    if (box) {
      if (slide) {
        psRetire(box, old, dir < 0 ? "prev" : "next");
        old.insertAdjacentHTML("afterend", posterArticle(p, P));
        const fresh = psCur();
        fresh.classList.add(dir < 0 ? "ps-rise-in" : "ps-cover-in");
        fresh.addEventListener("animationend", (e) => { if (e.target === fresh) fresh.classList.remove("ps-cover-in", "ps-rise-in"); });
        box.classList.add("ps-anim");
        clearTimeout(psAnimT);
        psAnimT = setTimeout(() => { if (box.isConnected && !box.querySelector(":scope > .ps-leaving")) { box.classList.remove("ps-anim"); box.style.removeProperty("--ps-vh"); } }, PS_SLIDE_MS + 320);
      } else { box.querySelectorAll(":scope > .ps-leaving").forEach((x) => x.remove()); box.classList.remove("ps-anim"); box.innerHTML = posterArticle(p, P); }
      box.scrollTop = 0;
    }
    const c = document.getElementById("psCnt"); if (c) { c.innerHTML = `<b>${st.ci + 1}</b> / ${n}`; c.setAttribute("aria-label", s.jumpOpen + " · " + s.cnt(st.ci + 1, n)); }
    document.querySelectorAll("#psStory .ps-seg").forEach((b, j) => { b.classList.toggle("on", j === st.ci); b.classList.toggle("past", j < st.ci); if (j === st.ci) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
    const tp = document.getElementById("psTipP"), tn = document.getElementById("psTipN");
    if (tp) tp.innerHTML = psTipHTML(list, st.ci, -1);
    if (tn) tn.innerHTML = psTipHTML(list, st.ci, 1);
    psPaint(false); psDockPop();
    document.querySelectorAll("#psAct .pp-act").forEach((b) => paintAct(b, p.id));
    const post = psCur();
    if (!slide && post && post.animate && !reduced()) post.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 160, easing: "ease-out" });
    syncHash();
    if (d && (inFl || inPn)) { const b = document.querySelector(inFl ? `.ps-side[data-d="${d}"]` : `.ps-pn .ps-nav[data-d="${d}"]`); if (b) b.focus({ preventScroll: true }); }
    walkMount();
  }
  // Share sheet (button in .ps-top): a frosted dialog, like the X-news share sheet, showing the X-style link preview
  // (the 1200x630 og card of the static share page + domain / title / one-liner), then Copy link, Post on X and Share full poster.
  // "Copy link" copies the static share page (rich 1200x630 preview card, redirects to #car=<id>);
  // "Share full poster" fetches the full-height poster PNG from HF and hands it to the Web Share API (files) or downloads it
  let shareTimer = 0;
  function copyText(txt) {
    return new Promise((res) => {
      const fb = () => {
        try {
          const ta = document.createElement("textarea"); ta.value = txt; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
          document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, txt.length);
          const ok = document.execCommand && document.execCommand("copy"); ta.remove(); res(!!ok);
        } catch (e) { res(false); }
      };
      try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).then(() => res(true), fb); return; } } catch (e) { /* fall through */ }
      fb();
    });
  }
  const POSTER_IMG = "https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/papers/poster-img/";
  const OG_IMG = "https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/papers/og/";
  let shareManifest = null, shareManifestP = null;
  function loadShareManifest() {
    if (shareManifest !== null) return Promise.resolve(shareManifest);
    if (!shareManifestP) {
      const u = location.origin + location.pathname.replace(/[^/]*$/, "") + "p/manifest.json";
      shareManifestP = fetch(u, { cache: "no-cache" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { shareManifest = (j && (j.posts || j.papers)) || {}; return shareManifest; })
        .catch(() => { shareManifest = {}; return shareManifest; });
    }
    return shareManifestP;
  }
  const shareUrlOf = (p, manifest) => paperShareUrl(p.id, LANG, location.origin + location.pathname.replace(/[^/]*$/, ""), manifest === undefined ? shareManifest : manifest);
  const ogImgUrl = (id, lang) => OG_IMG + encodeURIComponent(id) + (lang === "en" ? "-en" : "") + ".jpg?v=2";
  const oneLinerOf = (p) => { const P = posterOf(p); return P && P.oneliner ? String(lt(P.oneliner) || "").trim() : ""; };
  // X post text: title, then the one-liner; kept short so title + text + the link (counted as 23) stay well inside 280
  function xTextOf(p) {
    const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "").replace(/[\s,;:·\-–—]+$/, "") + "…" : s);
    const t = cut(String(p.title || "").trim(), 110), one = cut(oneLinerOf(p), 90);
    return one ? t + "\n" + one : t;
  }
  const xIntentOf = (p) => "https://x.com/intent/tweet?text=" + encodeURIComponent(xTextOf(p)) + "&url=" + encodeURIComponent(shareUrlOf(p));
  const posterImgUrl = (id, lang) => POSTER_IMG + encodeURIComponent(id) + "-" + (lang === "en" ? "en" : "ko") + ".png?v=2";
  const posterFiles = new Map(); // "<id>-<lang>" -> Promise<File>, prefetched when the sheet opens so navigator.share keeps the tap's user activation
  function posterFile(id, lang) {
    const k = id + "-" + lang;
    if (!posterFiles.has(k)) {
      const pr = fetch(posterImgUrl(id, lang), { mode: "cors", credentials: "omit" }).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.blob(); })
        .then((b) => new File([b.type === "image/png" ? b : b.slice(0, b.size, "image/png")], id + "-poster-" + lang + ".png", { type: "image/png" }));
      pr.catch(() => posterFiles.delete(k));
      posterFiles.set(k, pr);
    }
    return posterFiles.get(k);
  }
  let shareMenu = null;
  const IC_XL = '<svg class="pp-i ps-xl" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>';
  function closeShare(focus) {
    setTimeout(wakeSync, 0); // a dialog opening / closing holds / resumes the walkthrough, and so the wake lock
    if (!shareMenu) return;
    const m = shareMenu; shareMenu = null; Back.closed("share");
    clearTimeout(m.t1); clearTimeout(m.t2);
    m.el.remove();
    document.documentElement.classList.remove("ps-sheet-open");
    const b = document.getElementById("psShare"); if (b) { b.setAttribute("aria-expanded", "false"); if (focus) b.focus({ preventScroll: true }); }
  }
  function smState(btn, state, sub) {
    if (!btn) return;
    btn.dataset.st = state || "";
    const s = btn.querySelector("small"); if (s && sub != null) s.textContent = sub;
  }
  function flashShare(msg, ok) {
    const b = document.getElementById("psShare"), pill = document.getElementById("psCopied"); if (!b || !pill) return;
    clearTimeout(shareTimer);
    b.classList.toggle("ok", ok); b.innerHTML = ok ? IC.check : IC.up;
    pill.textContent = msg; pill.classList.toggle("bad", !ok); pill.classList.add("show");
    shareTimer = setTimeout(() => { const b2 = document.getElementById("psShare"), p2 = document.getElementById("psCopied"); if (b2) { b2.classList.remove("ok"); b2.innerHTML = IC.up; } if (p2) p2.classList.remove("show"); }, 1600);
  }
  function openShare() {
    setTimeout(wakeSync, 0); // a dialog opening / closing holds / resumes the walkthrough, and so the wake lock
    const p = posterPaper(), b = document.getElementById("psShare"); if (!p || !b || sheet || ovl) return;
    closeShare();
    const s = pst(), lang = LANG === "en" ? "en" : "ko", one = oneLinerOf(p);
    const el = document.createElement("div");
    el.className = "ps-sheet ps-shm"; el.id = "psShareMenu"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "psShT"); el.lang = LANG;
    const act = (k, tag, cls, ic, t, sub) => "<" + tag + (tag === "a" ? ' href="' + esc(xIntentOf(p)) + '" target="_blank" rel="noopener noreferrer"' : ' type="button"') + ' class="ps-shb ' + cls + '" data-sm="' + k + '"><span class="ps-shbic">' + ic + '</span><span class="ps-shbt"><b>' + esc(t) + "</b><small>" + esc(sub) + "</small></span></" + tag + ">";
    el.innerHTML = '<div class="ps-sbd"></div><div class="ps-spanel ps-shpanel"><div class="ps-sgrab" aria-hidden="true"></div>' +
      '<div class="ps-shd"><b id="psShT">' + esc(s.shareT) + '</b><button type="button" class="ps-sx" aria-label="' + esc(s.jumpClose) + '">' + IC.x + "</button></div>" +
      '<div class="ps-shbody"><div class="ps-xc"><div class="ps-xcimg"><img src="' + esc(ogImgUrl(p.id, lang)) + '" alt="' + esc(s.ogAlt(p.title)) + '" width="1200" height="630" decoding="async"></div>' +
      '<div class="ps-xcmeta"><span class="ps-xdom">openpick.dev</span><b class="ps-xct">' + esc(p.title) + "</b>" + (one ? '<span class="ps-xco">' + esc(one) + "</span>" : "") + "</div></div>" +
      '<div class="ps-shacts">' + act("link", "button", "primary", IC.share, s.linkT, s.linkS) + act("x", "a", "", IC_XL, s.xT, s.xS) + act("poster", "button", "wide", IC.img, s.posterT, s.posterS) + "</div></div></div>";
    document.body.appendChild(el);
    const m = { el, id: p.id, lang, t1: 0, t2: 0 };
    shareMenu = m; Back.open("share", () => closeShare(false));
    b.setAttribute("aria-expanded", "true");
    document.documentElement.classList.add("ps-sheet-open");
    const img = el.querySelector(".ps-xcimg img"), frame = el.querySelector(".ps-xcimg");
    const loaded = () => frame.classList.add("ok");
    if (img.complete && img.naturalWidth) loaded(); else { img.addEventListener("load", loaded); img.addEventListener("error", () => frame.classList.add("bad")); }
    el.addEventListener("click", (e) => {
      if (e.target.closest(".ps-sbd, .ps-sx")) { closeShare(true); return; }
      const it = e.target.closest("[data-sm]"); if (!it) return;
      if (it.dataset.sm === "link") shareLink(p, it);
      else if (it.dataset.sm === "poster") sharePoster(p, it);
    });
    posterFile(p.id, lang).catch(() => {}); // warm the image so the tap that shares it still counts as a user gesture
    requestAnimationFrame(() => { el.classList.add("show"); const f = el.querySelector('[data-sm="link"]'); if (f) f.focus({ preventScroll: true }); });
  }
  function shareLink(p, btn) {
    const s = pst();
    loadShareManifest().then((m) => copyText(shareUrlOf(p, m))).then((ok) => {
      if (!shareMenu || !shareMenu.el.contains(btn)) return;
      const m = shareMenu, ic = btn.querySelector(".ps-shbic");
      smState(btn, ok ? "ok" : "bad", s.linkS);
      if (ic) ic.innerHTML = ok ? IC.check : IC.share;
      const bb = btn.querySelector("b"); if (bb) bb.textContent = ok ? s.copied : s.copyFail;
      clearTimeout(m.t1);
      m.t1 = setTimeout(() => { if (shareMenu !== m || !btn.isConnected) return; smState(btn, "", s.linkS); if (ic) ic.innerHTML = IC.share; if (bb) bb.textContent = s.linkT; }, 1800);
    });
  }
  function sharePoster(p, btn) {
    const s = pst(), lang = LANG === "en" ? "en" : "ko";
    if (btn.dataset.st === "busy") return;
    smState(btn, "busy", s.loadingImg);
    const done = (msg) => {
      smState(btn, "ok", msg);
      const m = shareMenu; if (!m) return;
      clearTimeout(m.t2);
      m.t2 = setTimeout(() => { if (shareMenu === m && btn.isConnected) { smState(btn, "", s.posterS); flashShare(msg, true); } }, 900);
    };
    posterFile(p.id, lang).then((file) => {
      const data = { files: [file], title: p.title, url: shareUrlOf(p) };
      if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
        return navigator.share(data).then(() => done(s.shared), (err) => {
          if (err && err.name === "AbortError") { smState(btn, "", s.posterS); return; }
          if (err && err.name === "NotAllowedError") { smState(btn, "ready", s.tapAgain); return; } // the fetch outlived the tap's activation: the file is cached, the next tap shares at once
          throw err;
        });
      }
      const a = document.createElement("a"), u = URL.createObjectURL(file);
      a.href = u; a.download = file.name; a.rel = "noopener"; a.style.display = "none";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 4000);
      done(s.saved);
    }).catch(() => smState(btn, "bad", s.imgFail));
  }
  function psShare() { if (shareMenu) closeShare(true); else openShare(); }
  function psPaper(d) { const n = posterList().length; if (n < 2) return; psShow(st.ci + d, d); }
  function psJump(i) { psShow(i, 0); }
  // quick paper jump: a frosted sheet listing every paper of the current list; one tap jumps, Esc / backdrop closes
  let sheet = null;
  function openSheet(from) {
    setTimeout(wakeSync, 0); // a dialog opening / closing holds / resumes the walkthrough, and so the wake lock
    const list = posterList(), n = list.length; if (n < 2 || sheet || ovl) return;
    const s = pst(), el = document.createElement("div");
    el.className = "ps-sheet"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", s.jumpT); el.lang = LANG;
    const items = list.map((q, i) => {
      const P = posterOf(q), one = P && P.oneliner ? lt(P.oneliner) : "";
      return `<li><button type="button" class="ps-sit${i === st.ci ? " on" : ""}" data-i="${i}"${i === st.ci ? ' aria-current="true"' : ""}><span class="ps-sn">${i + 1}</span><span class="ps-stx"><b>${esc(shortTitle(q.title))}</b>${one ? `<em>${esc(one)}</em>` : ""}</span></button></li>`;
    }).join("");
    el.innerHTML = `<div class="ps-sbd"></div><div class="ps-spanel"><div class="ps-sgrab" aria-hidden="true"></div><div class="ps-shd"><b>${esc(s.jumpT)}</b><span>${n}</span><button type="button" class="ps-sx" aria-label="${esc(s.jumpClose)}">${IC.x}</button></div><ol class="ps-slist">${items}</ol></div>`;
    sheet = { el, from: from || null }; Back.open("sheet", () => closeSheet());
    el.addEventListener("click", (e) => {
      if (e.target.closest(".ps-sbd, .ps-sx")) { closeSheet(); return; }
      const it = e.target.closest(".ps-sit"); if (!it) return;
      const i = +it.dataset.i; closeSheet(true); psJump(i);
      const c = document.getElementById("psCnt"); if (c) c.focus({ preventScroll: true });
    });
    document.body.appendChild(el);
    document.documentElement.classList.add("ps-sheet-open");
    const on = el.querySelector(".ps-sit.on"); if (on) { on.focus({ preventScroll: true }); on.scrollIntoView({ block: "center" }); }
    requestAnimationFrame(() => el.classList.add("show"));
  }
  function closeSheet(quiet) {
    setTimeout(wakeSync, 0); // a dialog opening / closing holds / resumes the walkthrough, and so the wake lock
    if (!sheet) return;
    const { el, from } = sheet; sheet = null; Back.closed("sheet");
    el.remove(); document.documentElement.classList.remove("ps-sheet-open");
    if (!quiet) { const b = from && document.contains(from) ? from : document.getElementById("psCnt"); if (b) b.focus({ preventScroll: true }); }
  }
  // Round 7: while the Hidden filter is on, a compact note above the list / poster explains the 24h auto-hide (the latest batch stays visible)
  function syncHidNote(view) {
    const on = !!st.rows && st.flt.includes("hidden") && st.gate === "open";
    let el = document.getElementById("hidNote");
    if (!on) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("p"); el.id = "hidNote"; el.className = "hid-note"; el.setAttribute("role", "note"); }
    if (el.textContent !== T().hidNote) el.textContent = T().hidNote;
    if (view.firstElementChild !== el) view.insertBefore(el, view.firstChild);
  }
  function render() {
    closeShare();
    const view = $view(); if (!view) return;
    closeSheet(true);
    document.body.dataset.gate = st.gate;
    load();
    legacyPaperHash();
    applyListHash();
    applyCarHash();
    dockPaint();
    view.innerHTML = `<div class="pp-view${st.rows && st.view === "car" ? " pp-car-mode" : ""}">${listHTML()}</div>`;
    syncHidNote(view);
    document.title = T().doc;
    mountCar();
    dockTop(); // the poster / grid now exist: re-align the rail with them
    renderDataNote(); if (fd.open) fdRender();
    syncHash();
    st.sig = st.rows ? cur().map((q) => q.id).join(",") : "";
  }
  // ---------- overlays: evidence pop-out and figure lightbox (attached to <body>, outside the re-rendered view) ----------
  let ovl = null;
  function closeOverlay(instant, gone) {
    setTimeout(wakeSync, 0); // a dialog opening / closing holds / resumes the walkthrough, and so the wake lock
    if (!ovl) return;
    const o = ovl; ovl = null; if (gone) Back.drop("ovl"); else Back.closed("ovl"); // gone: the hash changed under it, its history entry is already behind us
    document.documentElement.classList.remove("pp-lock");
    const done = () => { o.el.remove(); if (o.back && document.contains(o.back)) o.back.focus({ preventScroll: true }); };
    if (instant || reduced()) return done();
    o.el.classList.remove("in"); o.el.classList.add("out");
    setTimeout(done, 260);
  }
  function openOverlay(html, cls, from) {
    setTimeout(wakeSync, 0); // a dialog opening / closing holds / resumes the walkthrough, and so the wake lock
    closeOverlay(true);
    const el = document.createElement("div");
    el.className = `pp-ovl ${cls}`;
    el.innerHTML = `<div class="pp-ovl-bg" data-close="1"></div>${html}`;
    document.body.appendChild(el);
    const panel = el.querySelector(".pp-panel");
    // the panel grows out of the tapped chip
    if (from && panel) {
      const r = from.getBoundingClientRect(), pr = panel.getBoundingClientRect();
      panel.style.transformOrigin = `${Math.round(r.left + r.width / 2 - pr.left)}px ${Math.round(r.top + r.height / 2 - pr.top)}px`;
    }
    ovl = { el, back: from || null }; Back.open("ovl", () => closeOverlay());
    document.documentElement.classList.add("pp-lock");
    el.addEventListener("click", (e) => {
      if (e.target.closest("[data-close]")) { e.preventDefault(); closeOverlay(); return; }
      const img = e.target.closest(".pp-lbimg"); if (img) el.classList.toggle("zoomed");
    });
    void el.offsetWidth; el.classList.add("in");
    const x = el.querySelector(".pp-x-btn"); if (x) x.focus({ preventScroll: true });
  }
  // ---------- evidence cards: switching to another card is a plain 150 ms crossfade ----------
  let deck = null;
  function mountDeck(el) {
    if (!el) { deck = null; return; }
    const cards = Array.from(el.querySelectorAll(".pp-fc")), n = cards.length;
    deck = { el, cards, n, cur: 0 };
    layDeck();
    const stack = el.querySelector(".pp-fstack");
    el.addEventListener("click", (e) => {
      const z = e.target.closest("[data-fz]"); if (z) { e.preventDefault(); zoomCrop(z); return; }
      const q = e.target.closest("[data-fq]");
      if (q) { e.preventDefault(); const o = q.dataset.fq === "orig"; el.classList.toggle("pp-show-orig", o); el.querySelectorAll("[data-fq]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.fq === "orig") === o))); return; }
      const s = e.target.closest("[data-fs]"); if (s) { e.preventDefault(); deckGo(+s.dataset.fs); return; }
      const j = e.target.closest("[data-fj]"); if (j) { e.preventDefault(); deckTo(+j.dataset.fj); return; }
      if (n > 1 && e.target.closest(".pp-fstack") && !e.target.closest("a, button") && !(root.getSelection && String(root.getSelection()).length)) deckGo(1);
    });
    if (n < 2) return;
    let sx = 0, sy = 0, on = false, moved = false;
    stack.addEventListener("pointerdown", (e) => { if (e.button) return; on = true; moved = false; sx = e.clientX; sy = e.clientY; });
    stack.addEventListener("pointermove", (e) => { if (on && Math.abs(e.clientX - sx) > 10) moved = true; });
    stack.addEventListener("pointerup", (e) => {
      if (!on) return; on = false;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) { deck.swallow = true; setTimeout(() => { if (deck) deck.swallow = false; }, 60); deckGo(dx < 0 ? 1 : -1); }
    });
    stack.addEventListener("pointercancel", () => { on = false; });
    stack.addEventListener("click", (e) => { if (deck && deck.swallow) { e.stopPropagation(); e.preventDefault(); } }, true);
  }
  function layDeck() {
    const d = deck; if (!d) return;
    d.cards.forEach((c, i) => {
      const k = deckDepth(i, d.cur, d.n);
      c.dataset.d = k > 3 ? 3 : k;
      c.style.zIndex = String(d.n - k);
      c.setAttribute("aria-hidden", k ? "true" : "false");
      c.inert = !!k;
    });
    const cnt = d.el.querySelector(".pp-fcount b"); if (cnt) cnt.textContent = String(d.cur + 1);
    d.el.querySelectorAll("[data-fj]").forEach((b) => { const on = +b.dataset.fj === d.cur; b.setAttribute("aria-selected", on ? "true" : "false"); b.classList.toggle("on", on); });
  }
  function deckGo(dir) { if (deck && deck.n > 1) deckTo(deckStep(deck.cur, deck.n, dir)); }
  function deckTo(j) {
    const d = deck; if (!d || d.n < 2 || j === d.cur) return;
    // a press during a crossfade simply retargets it to the newly chosen card
    d.cur = j; layDeck();
    const sc = d.el.closest(".pp-pbody"), top = d.el.getBoundingClientRect().top - (sc ? sc.getBoundingClientRect().top : 0);
    if (sc && top < 0) sc.scrollBy({ top: top - 8, behavior: reduced() ? "auto" : "smooth" });
  }
  function zoomCrop(btn) {
    if (!ovl) return;
    const img = btn.querySelector("img"); if (!img) return;
    const z = document.createElement("div");
    z.className = "pp-fzoom"; z.setAttribute("role", "dialog"); z.setAttribute("aria-label", T().zoomC);
    z.innerHTML = `<div class="pp-fzbox">${btn.innerHTML.replace(/<span class="pp-fzi"[\s\S]*?<\/span>$/, "")}</div><button type="button" class="pp-x-btn" aria-label="${esc(T().close)}">${IC.x}</button>`;
    const box = z.querySelector(".pp-fzbox"); box.style.aspectRatio = btn.style.aspectRatio;
    const close = () => { z.remove(); btn.focus({ preventScroll: true }); };
    z.addEventListener("click", (e) => { e.stopPropagation(); close(); });
    z.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); close(); } });
    ovl.el.appendChild(z); void z.offsetWidth; z.classList.add("in");
    z.querySelector(".pp-x-btn").focus({ preventScroll: true });
  }
  function openZoom(p, which, from) {
    const t = T(), m = mediaOf(p);
    const isFig = which === "fig1" && m.fig1; if (!isFig && !m.concept) return;
    const src = isFig ? m.fig1.url : m.concept.url;
    const cap = isFig ? `<p class="pp-fcap" lang="en">${esc(m.fig1.caption)}</p><p class="pp-credit">${esc(t.credit(firstAuthor(p), p.id))} · <a href="${esc(safeUrl(m.fig1.source_url) || (p.links || {}).arxiv || "")}" target="_blank" rel="noopener">${esc(t.openPaper)}${IC.ext}</a></p>`
      : `<p class="pp-credit">${esc(t.conceptBy)}</p>`;
    openOverlay(`<section class="pp-panel pp-lbpanel" role="dialog" aria-modal="true" aria-label="${esc(isFig ? t.fig1Lab : t.conceptLab)}">
      <header class="pp-ph"><p class="pp-eyb"><span class="pp-badge ${isFig ? "f" : "c"}">${esc(isFig ? t.fig1Lab : t.conceptLab)}</span></p><button type="button" class="pp-x-btn" data-close="1" aria-label="${esc(t.close)}">${IC.x}</button></header>
      <div class="pp-pbody"><div class="pp-lbimg${isFig ? " light" : ""}"><img src="${esc(src)}" alt="${esc(isFig ? m.fig1.caption.slice(0, 300) : ((m.concept.alt || {})[LANG] || ""))}"></div>${cap}</div>
    </section>`, "pp-lb", from);
  }

  // ---------- carousel controller: buttons, ← →, horizontal swipe; nothing moves by itself, slides change with a plain 150 ms crossfade ----------
  const car = { el: null, fading: false, swipedAt: 0 };
  const FIG_FIRST = { concept: 2, fig1: 30 }; // layout weighs the picture shape of Figure 1 far above the concept art
  const carList = () => (st.view === "car" ? cur() : []);
  const centerP = () => { const l = carList(); return l.length ? l[mod(st.ci, l.length)] : null; };
  // tallest text band of the list at this width: the stacked/split choice must not change from slide to slide
  function measureText(sec, W, list) {
    const box = document.createElement("div");
    box.setAttribute("aria-hidden", "true"); box.style.cssText = `position:absolute;left:-9999px;top:0;visibility:hidden;pointer-events:none;width:${Math.round(W)}px`;
    box.innerHTML = list.slice(0, 80).map(textHTML).join("");
    sec.appendChild(box);
    let h = 0; box.querySelectorAll(".dk-text").forEach((x) => { h = Math.max(h, x.getBoundingClientRect().height); });
    box.remove();
    return h;
  }
  // the card fills what is left of the screen above the control bar; stacked or side-by-side, whichever shows the picture bigger
  function fitCar() {
    if (document.querySelector(".ps-car")) { fitPoster(); return; }
    const sec = document.querySelector(".pp-car"), mode = document.querySelector(".pp-view.pp-car-mode");
    if (!sec || !mode) return;
    const list = carList(); if (!list.length) return;
    const wide = root.innerWidth >= 900;
    const vh = root.innerHeight, top = sec.getBoundingClientRect().top + root.scrollY;
    const bar = sec.querySelector(".dk-bar"), barH = (bar ? bar.offsetHeight : 46) + 10;
    const padB = parseFloat(getComputedStyle(mode).paddingBottom) || 0;
    const minH = vh <= 480 ? 180 : wide ? 300 : 250;
    const H = Math.max(minH, Math.round(vh - top - 4 - padB - barH));
    sec.style.setProperty("--card-h", H + "px");
    sec.classList.remove("dk-split", "dk-short", "dk-tiny", "dk-low");
    const W = sec.getBoundingClientRect().width, infoW = infoWidth(W);
    const pick = pickSplit({ W, H, textH: measureText(sec, W, list), infoW, bias: 0.12, minH: Math.min(230, minH), padS: 14, padT: 10, padB: 10, aspects: listAspects(list, FIG_FIRST) });
    sec.style.setProperty("--dk-info", infoW + "px");
    sec.classList.toggle("dk-split", pick.split);
    sec.dataset.pick = `${pick.stacked}/${pick.side}`;
    if (pick.split) { sec.classList.toggle("dk-low", H < 270); fitSplitText(); return; }
    clearSplitText();
    if (H < 430) sec.classList.add("dk-short");
    if (!wide && H < 330) sec.classList.add("dk-tiny");
  }
  // split layout: the summary takes the whole lines that fit between the title and the Details button (ellipsis on the last)
  function clearSplitText() { document.querySelectorAll("#dkStage .dk-sum, #dkStage .dk-title").forEach((s) => { s.style.removeProperty("-webkit-line-clamp"); s.style.removeProperty("display"); }); }
  function fitSplitText() {
    if (!document.querySelector(".pp-car.dk-split")) return;
    document.querySelectorAll("#dkStage .dk-text").forEach((tx) => {
      const sum = tx.querySelector(".dk-sum"); if (!sum || !sum.textContent.trim()) return;
      const title = tx.querySelector(".dk-title");
      sum.style.removeProperty("display"); sum.style.setProperty("-webkit-line-clamp", "1");
      if (title) title.style.removeProperty("-webkit-line-clamp");
      const cs = getComputedStyle(tx), gap = parseFloat(cs.rowGap) || 0;
      const kids = [...tx.children].filter((k) => k !== sum && getComputedStyle(k).display !== "none");
      const used = kids.reduce((a, k) => a + k.offsetHeight, 0) + gap * kids.length + (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      const lh = parseFloat(getComputedStyle(sum).lineHeight) || 22;
      const n = sumLines(tx.clientHeight - used - 6, lh, 12);
      if (n < 1) sum.style.display = "none"; else sum.style.setProperty("-webkit-line-clamp", String(n));
      // still too tall (long title on a very short screen): the title gives up lines, the Details button always stays
      if (!title) return;
      for (let k = 2; k >= 1 && tx.scrollHeight > tx.clientHeight + 1; k--) title.style.setProperty("-webkit-line-clamp", String(k));
    });
  }
  function warm() { // preload the pictures of the neighbouring papers
    const list = carList(); if (list.length < 2) return;
    [-1, 1, 2].forEach((k) => { const m = mediaOf(list[mod(st.ci + k, list.length)]); [m.fig1, m.concept].forEach((x) => { if (x) { const i = new Image(); i.src = x.url; } }); });
  }
  function mountCar() {
    car.el = document.getElementById("dkStage"); car.fading = false;
    if (!car.el) { fitPoster(); if (document.querySelector(".ps-poster")) psPaint(st.ps > 0); walkMount(); return; }
    walkStop(); fitCar(); warm();
  }
  // paint the current paper into the stage and refresh counter, progress track and picture toggle
  function paintNow() {
    const list = carList(), stage = document.getElementById("dkStage"); if (!stage || !list.length) return;
    const n = list.length; st.ci = mod(st.ci, n);
    const p = list[st.ci];
    if (!mediaOf(p)[st.carMedia]) st.carMedia = defMedia(p);
    stage.innerHTML = slideHTML(p, st.carMedia);
    const cnt = document.getElementById("dkCnt"); if (cnt) cnt.innerHTML = `<b>${st.ci + 1}</b> / ${n}`;
    const tr = document.querySelector("#dkTrack i"); if (tr) tr.style.width = (((st.ci + 1) / n) * 100).toFixed(2) + "%";
    const tg = document.getElementById("dkTog"); if (tg) tg.innerHTML = togHTML(p, st.carMedia);
    fitSplitText(); warm();
  }
  // out 75 ms, swap, in 75 ms; presses during the fade only move the target, the swap shows the latest
  function show() {
    const stage = document.getElementById("dkStage"); if (!stage) return;
    if (reduced() || !stage.animate) { paintNow(); return; }
    if (car.fading) return;
    car.fading = true;
    const out = stage.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 75, easing: "ease-in", fill: "forwards" });
    let done = false;
    const swap = () => {
      if (done) return; done = true;
      paintNow(); out.cancel(); car.fading = false;
      const s2 = document.getElementById("dkStage"); if (s2 && s2.animate) s2.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 75, easing: "ease-out" });
    };
    out.finished.then(swap, swap); setTimeout(swap, 400);
  }
  function step(d) {
    const list = carList(); if (list.length < 2) return;
    st.ci = mod(st.ci + d, list.length);
    st.carMedia = defMedia(list[st.ci]); // every paper opens on Figure 1 (concept art only when there is none)
    const cnt = document.getElementById("dkCnt"); if (cnt) cnt.innerHTML = `<b>${st.ci + 1}</b> / ${list.length}`;
    const tr = document.querySelector("#dkTrack i"); if (tr) tr.style.width = (((st.ci + 1) / list.length) * 100).toFixed(2) + "%";
    show();
  }
  function setMedia(k) {
    const p = centerP(); if (!p || !mediaOf(p)[k]) return;
    st.carMedia = k;
    const sec = document.querySelector(".pp-car"); if (!sec) return;
    sec.querySelectorAll(".dk-fig").forEach((b) => { const on = b.dataset.m === k; b.classList.toggle("on", on); if (on) { b.removeAttribute("aria-hidden"); b.removeAttribute("tabindex"); } else { b.setAttribute("aria-hidden", "true"); b.tabIndex = -1; } });
    const md = sec.querySelector(".dk-media"); if (md) md.classList.toggle("light", k === "fig1");
    sec.querySelectorAll(".dk-seg button").forEach((b) => { const on = b.dataset.v === k; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
  }
  // horizontal swipe on the card (touch / pen); a swipe never counts as a tap on the picture
  function wireCar(view) {
    let d = null;
    view.addEventListener("pointerdown", (e) => {
      const stage = e.target.closest && e.target.closest("#dkStage");
      if (!stage || e.pointerType === "mouse" || (e.button != null && e.button > 0)) { d = null; return; }
      d = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    const up = (e) => {
      const s = d; d = null;
      if (!s || s.id !== e.pointerId || e.type === "pointercancel") return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.4) { car.swipedAt = performance.now(); step(dx < 0 ? 1 : -1); }
    };
    view.addEventListener("pointerup", up); view.addEventListener("pointercancel", () => { d = null; });
    // poster: a horizontal swipe on the poster moves to the next / previous paper; vertical moves scroll the poster.
    // Pen keeps the simple pointer swipe; touch uses the X explore carousel's touch swipe below (drag feedback + direction lock).
    let ps = null;
    view.addEventListener("pointerdown", (e) => {
      const box = e.target.closest && e.target.closest("#psScroll");
      if (!box || e.pointerType !== "pen" || (e.button != null && e.button > 0) || e.target.closest(".ps-rps, .ps-dock, .ps-top, .ps-side")) { ps = null; return; }
      ps = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    view.addEventListener("pointerup", (e) => {
      const s = ps; ps = null;
      if (!s || s.id !== e.pointerId) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { car.swipedAt = performance.now(); psPaper(dx < 0 ? 1 : -1); }
    });
    view.addEventListener("pointercancel", () => { ps = null; });
    // touch swipe, same as the X explore carousel: touchstart / touchmove / touchend / touchcancel, one finger only. Once the finger
    // has moved ~11px the gesture is locked: mostly vertical -> the poster scrolls as usual; clearly horizontal -> the poster follows
    // the finger a little (up to 64px, slight fade), and on release a swipe past 48px (or a quick flick) moves to the next / previous paper.
    const tsw = { s: null };
    const TSW_LOCK = 11, TSW_DIST = 48, TSW_FLICK = 32;
    const tswBlocked = () => !!(shareMenu || sheet || ovl) || posterList().length < 2;
    function tswInnerScrolls(target, card, dx) {
      for (let el = target; el && el !== card && el.nodeType === 1; el = el.parentElement) {
        if (el.scrollWidth > el.clientWidth + 1) {
          const ox = getComputedStyle(el).overflowX;
          if (ox === "auto" || ox === "scroll") {
            const max = el.scrollWidth - el.clientWidth;
            if (dx < 0 ? el.scrollLeft < max - 1 : el.scrollLeft > 1) return true;
          }
        }
      }
      return false;
    }
    function tswClear(card, animate) {
      if (!card) return;
      clearTimeout(card._tswT);
      if (animate && card.isConnected && !reduced()) {
        card.style.transition = "translate .2s cubic-bezier(.2,.8,.2,1), opacity .2s ease";
        card.style.translate = ""; card.style.opacity = "";
        card._tswT = setTimeout(() => { card.style.transition = ""; card.style.translate = ""; card.style.opacity = ""; }, 240);
      } else { card.style.transition = ""; card.style.translate = ""; card.style.opacity = ""; }
    }
    function tswAbort() { const s = tsw.s; tsw.s = null; if (s && s.moved) tswClear(s.card, true); }
    view.addEventListener("touchstart", (e) => {
      if (tsw.s) { tswAbort(); return; } // a second finger (pinch) ends the gesture
      if (e.touches.length !== 1 || tswBlocked()) return;
      const t = e.target;
      const box = t.closest && t.closest("#psScroll");
      const card = box && psCur();
      if (!card || !card.contains(t) || (t.closest && t.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']"))) return;
      const p = e.touches[0];
      tsw.s = { id: p.identifier, x: p.clientX, y: p.clientY, t: performance.now(), card, target: t, lock: "", moved: false };
    }, { passive: true });
    view.addEventListener("touchmove", (e) => {
      const s = tsw.s;
      if (!s) return;
      if (e.touches.length !== 1) { tswAbort(); return; }
      const p = e.touches[0];
      if (p.identifier !== s.id) return;
      const dx = p.clientX - s.x, dy = p.clientY - s.y;
      if (!s.lock) {
        const ax = Math.abs(dx), ay = Math.abs(dy);
        if (Math.max(ax, ay) < TSW_LOCK) return;
        if (ay >= ax) s.lock = "v";
        else if (ax > ay * 1.25) s.lock = tswInnerScrolls(s.target, s.card, dx) ? "inner" : "h";
        else if (Math.max(ax, ay) > 26) s.lock = "v"; // diagonal: leave it to the page
        else return;
      }
      if (s.lock !== "h") return;
      if (e.cancelable) e.preventDefault();
      const card = s.card;
      if (!card.isConnected) return;
      if (!s.moved) { clearTimeout(card._tswT); card.style.transition = ""; }
      s.moved = true;
      const follow = Math.max(-64, Math.min(64, dx * 0.32));
      card.style.translate = follow.toFixed(1) + "px 0";
      card.style.opacity = String(1 - Math.min(0.16, Math.abs(dx) / 1000));
    }, { passive: false });
    view.addEventListener("touchend", (e) => {
      const s = tsw.s;
      if (!s) return;
      tsw.s = null;
      const p = [...e.changedTouches].find((c) => c.identifier === s.id) || e.changedTouches[0];
      const dx = p ? p.clientX - s.x : 0, dy = p ? p.clientY - s.y : 0;
      const dt = performance.now() - s.t;
      const ax = Math.abs(dx), ay = Math.abs(dy);
      let lock = s.lock;
      if (!lock && Math.max(ax, ay) >= TSW_LOCK) lock = ax > ay * 1.25 ? (tswInnerScrolls(s.target, s.card, dx) ? "inner" : "h") : "v";
      const flick = dt <= 280 && ax >= TSW_FLICK && ax / Math.max(dt, 1) >= 0.3;
      const go = lock === "h" && (ax >= TSW_DIST || flick) && ax > ay * 1.25 && !tswBlocked();
      if (go) {
        tswClear(s.card, false);
        car.swipedAt = performance.now();
        psPaper(dx < 0 ? 1 : -1);
        return;
      }
      if (s.moved) tswClear(s.card, true);
    });
    view.addEventListener("touchcancel", tswAbort);
  }

  // ---------- marks: Like / Save / Hide ----------
  // Same model as the X explore view: Like toggles in place; Save toggles in place (a saved paper stays in the carousel and is collected under
  // Saved); Hide removes the paper from the default view, slides the carousel on to the next one and offers Undo, and the hidden
  // papers can be viewed and restored under Hidden. Save and Hide exclude each other.
  // Storage: localStorage (works signed out), plus cross-device sync through public.paper_state (see the sync section below).
  const MK_KEY = "openpick-papers-marks-v1";
  let mk = (() => { try { return normMarks(JSON.parse(localStorage.getItem(MK_KEY) || "null")); } catch (e) { return emptyMarks(); } })();
  function marksStore() { try { localStorage.setItem(MK_KEY, JSON.stringify(mk)); } catch (e) { /* quota or private mode */ } syNote(); hdrPaint(); }
  const actLabel = (k, on) => { const t = T(); return k === "like" ? t.like : k === "save" ? (on ? t.saveOn : t.save) : on ? t.hideOn : t.hide; };
  const ACT_IC = { like: () => IC.heart, save: () => IC.bm, hide: () => IC.x };
  function actBtn(k, id) {
    const on = !!mk[MARK_FIELDS[k]][id], l = actLabel(k, on);
    return `<button type="button" class="pp-act ${k}${on ? " on" : ""}" data-pp="mark" data-k="${k}" data-id="${esc(id)}" aria-pressed="${on}" aria-label="${esc(l)}" title="${esc(l)}">${ACT_IC[k]()}<span>${esc(l)}</span></button>`;
  }
  const actsHTML = (id, cls, elId) => `<div class="pp-acts ${cls}"${elId ? ` id="${elId}"` : ""} role="group" aria-label="${esc(T().actsL)}">${["like", "save", "hide"].map((k) => actBtn(k, id)).join("")}</div>`;
  function paintAct(b, id) {
    const k = b.dataset.k, on = !!mk[MARK_FIELDS[k]][id], l = actLabel(k, on);
    b.dataset.id = id; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); b.setAttribute("aria-label", l); b.title = l;
    const sp = b.querySelector("span"); if (sp) sp.textContent = l;
  }
  const paintActsFor = (id) => document.querySelectorAll(`.pp-act[data-id="${id}"]`).forEach((b) => paintAct(b, id));
  function popAct(b, burst) {
    if (!b || reduced()) return;
    b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop");
    if (burst) { const s = document.createElement("span"); s.className = "pp-burst"; s.setAttribute("aria-hidden", "true"); s.innerHTML = "<i></i><i></i><i></i><i></i><i></i><i></i>"; b.appendChild(s); setTimeout(() => s.remove(), 700); }
  }

  // ----- toast with Undo (same look as the X explore toast) -----
  let toastEl = null, toastT = 0, toastUndo = null;
  function hideToast() { clearTimeout(toastT); toastUndo = null; if (toastEl) toastEl.hidden = true; }
  function toast(msg, undo, bad) {
    const t = T();
    if (!toastEl) {
      toastEl = document.createElement("div"); toastEl.className = "pp-toast"; toastEl.id = "ppToast"; toastEl.setAttribute("role", "status"); toastEl.setAttribute("aria-live", "polite"); toastEl.hidden = true;
      toastEl.addEventListener("click", (e) => { if (e.target.closest("[data-pp=undo]") && toastUndo) { const f = toastUndo; hideToast(); f(); } });
      document.body.appendChild(toastEl);
    }
    toastUndo = undo || null;
    toastEl.innerHTML = `<span class="pp-tico${bad ? " bad" : ""}">${bad ? IC.x : IC.check}</span><span class="pp-tmsg">${esc(msg)}</span>${undo ? `<button type="button" data-pp="undo">${esc(t.undo)}</button>` : ""}`;
    toastEl.hidden = false; toastEl.classList.remove("in"); void toastEl.offsetWidth; toastEl.classList.add("in");
    clearTimeout(toastT); toastT = setTimeout(hideToast, undo ? 4000 : 2400);
  }

  // ----- applying a mark -----
  const curPosterId = () => { const el = psCur(); return el ? el.dataset.id || "" : ""; };
  const byId = (id) => (st.rows ? st.rows.find((r) => r.id === id) : null);
  // one visible paper: the flank arrows go away entirely (a disabled pair would still name the same paper as both Prev and Next)
  function psNavState(n) { document.querySelectorAll(".ps-nav, .ps-side, .ps-cnt").forEach((b) => { b.disabled = n < 2; }); document.querySelectorAll(".ps-side").forEach((b) => { b.hidden = n <= 1; }); }
  // the list under the carousel changed (dismiss / restore / remote change): rebuild the story bar and slide to the paper at index i
  function psResync(i, dir) {
    const list = posterList(), n = list.length;
    if (!n || !document.getElementById("psScroll")) { render(); return; }
    const story = document.getElementById("psStory"); if (story) story.innerHTML = storyHTML(list);
    psNavState(n);
    psShow(i, dir || 1);
    st.sig = list.map((q) => q.id).join(",");
  }
  function markPaper(id, kind, from) {
    const p = byId(id); if (!p || !MARK_FIELDS[kind]) return;
    const t = T();
    const idx = st.view === "car" ? posterList().findIndex((q) => q.id === id) : -1;
    const prev = { liked: !!mk.liked[id], saved: !!mk.saved[id], hidden: !!mk.hidden[id] };
    const on = toggleMark(mk, kind, id);
    marksStore();
    // a paper you are reading never vanishes because of a like or a save: it stays in the deck until the filter changes.
    // Hide, and un-saving inside Saved, still slide on to the next paper (with Undo).
    if (st.list) { /* a shared list shows exactly its papers */ }
    else if (kind === "like" || (kind === "save" && on)) { if (!fMatch(id, mk, st.flt)) st.keep.add(id); }
    else st.keep.delete(id);
    paintActsFor(id); refreshChips();
    if (kind === "like") { if (on) popAct(from, true); return; }
    popAct(from, false);
    const stays = st.list ? true : fMatch(id, mk, st.flt) || st.keep.has(id);
    const msg = kind === "save" ? (on ? t.toastSaved : t.toastUnsaved) : on ? t.toastHidden : t.toastRestored;
    toast(msg, !stays || (kind === "hide" && on) ? () => undoMarks(id, prev) : null, kind === "hide" && on);
    if (stays) return;
    if (st.view === "car" && idx >= 0 && document.getElementById("psScroll")) { const n = posterList().length; if (n) psResync(idx % n, 1); else render(); }
    else leaveCard(id);
  }
  // list view: the card shrinks away, then the grid is rebuilt
  function leaveCard(id) {
    const card = document.querySelector(`.pp-card:has(.pp-act[data-id="${id}"])`);
    if (!card || reduced() || !card.animate) { render(); return; }
    const a = card.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.94)" }], { duration: 180, easing: "ease-in", fill: "forwards" });
    let done = false; const go = () => { if (done) return; done = true; render(); };
    a.finished.then(go, go); setTimeout(go, 400);
  }
  function undoMarks(id, prev) {
    for (const f of ["liked", "saved", "hidden"]) { if (prev[f]) mk[f][id] = true; else delete mk[f][id]; }
    marksStore(); hideToast(); refreshChips();
    const i = cur().findIndex((q) => q.id === id);
    if (i < 0) { render(); return; }
    if (st.view === "car" && document.getElementById("psScroll")) { st.ci = i; psResync(i, -1); }
    else { st.ci = i; render(); }
    paintActsFor(id);
  }
  // pick the status filter (any mix of unseen / liked / saved / hidden): remembered in this browser, the carousel starts again at the first match and the walkthrough restarts with it
  function setFilter(sel) {
    st.flt = parseFlt(sel); st.keep.clear(); st.ci = 0; st.ps = 0; st.spy = 0; hideToast();
    try { if (st.flt.length) localStorage.setItem(FLT_KEY, st.flt.join(",")); else localStorage.removeItem(FLT_KEY); } catch (e) { /* ignore */ }
    render();
  }
  // marks changed from outside (another tab, another device): refresh chips and buttons, rebuild only when the visible list changed
  function marksChanged() {
    if (st.gate !== "open" || !st.rows) return;
    refreshChips();
    const sig = cur().map((q) => q.id).join(",");
    if (sig !== st.sig) {
      const keep = curPosterId(), list = cur(), i = list.findIndex((q) => q.id === keep);
      st.ci = i >= 0 ? i : Math.min(st.ci, Math.max(0, list.length - 1)); st.ps = i >= 0 ? st.ps : 0;
      render();
    } else document.querySelectorAll(".pp-act").forEach((b) => paintAct(b, b.dataset.id));
  }
  if (typeof root.addEventListener === "function") root.addEventListener("storage", (e) => { if (e.key !== MK_KEY) return; try { mk = normMarks(JSON.parse(e.newValue || "null")); } catch (err) { return; } marksChanged(); });

  // ---------- floating status filter ----------
  // The same pill as the X page (app.css .dock-pill / .dk-f: sparkle / heart / bookmark / eye-off, count badges, coloured glow ring on the active ones, top-right x).
  // Desktop (>= 1180px, mouse): the always-open vertical rail just left of the content, like the X page. Everywhere else (Fold, tablets, phones, touch): the X page's
  // bottom-centre horizontal dock, icons only. The x clears the filter (shown while one is on).
  const dsvg = (body) => `<svg class="dk-svg" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  const SD_IC = {
    unseen: dsvg('<path d="M11 3.6l1.9 5.4 5.4 1.9-5.4 1.9L11 18.2l-1.9-5.4L3.7 10.9 9.1 9z"/><path d="M19 15.3l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z"/>'),
    liked: dsvg('<path d="M12 20.3s-7.3-4.5-9.1-9C1.7 8.2 3.8 4.8 7.2 4.8c1.9 0 3.4 1 4.8 2.8 1.4-1.8 2.9-2.8 4.8-2.8 3.4 0 5.5 3.4 4.3 6.5-1.8 4.5-9.1 9-9.1 9z"/>'),
    saved: dsvg('<path d="M6.8 3.8h10.4a1 1 0 0 1 1 1v15.6l-6.2-4-6.2 4V4.8a1 1 0 0 1 1-1z"/>'),
    hidden: dsvg('<path d="M3.5 3.5l17 17"/><path d="M10.4 6.1A9.6 9.6 0 0 1 12 6c5 0 8.4 4 9.5 6-.5 1-1.4 2.3-2.7 3.5M6.4 7.7C4.5 9 3.1 10.8 2.5 12c1.1 2 4.5 6 9.5 6 1.4 0 2.7-.3 3.8-.8"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  };
  const railQ = root.matchMedia ? root.matchMedia("(min-width: 1180px) and (not (any-pointer: coarse))") : { matches: false };
  const railOn = () => !!railQ.matches;
  const RAIL_EDGE = 12, RAIL_TOP = 24;
  let sdEl = null, sdLang = "";
  const sdShow = () => !!st.rows && st.gate === "open";
  // view + sort toggles (they used to sit in the top bar): the X page's tabs pill, above the status pill on the rail, left of it in the bottom dock
  function setView(v) { v = v === "car" ? "car" : "list"; if (st.view === v) return; st.view = v; st.keep.clear(); try { localStorage.setItem(VIEW_KEY, st.view); } catch (err) { /* ignore */ } render(); }
  function setSort(v) { v = v === "new" ? "new" : "trend"; if ((st.sort === "new" ? "new" : "trend") === v) return; st.sort = v; st.keep.clear(); st.ci = 0; st.ps = 0; render(); }
  const TAB_IC = {
    list: dsvg('<path d="M9 6.5h11.5M9 12h11.5M9 17.5h11.5"/><circle cx="4.2" cy="6.5" r="1.1"/><circle cx="4.2" cy="12" r="1.1"/><circle cx="4.2" cy="17.5" r="1.1"/>'),
    car: dsvg('<rect x="6.5" y="4.5" width="11" height="15" rx="2.6"/><path d="M2.5 8.5v7M21.5 8.5v7"/>'),
    trend: dsvg('<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'),
    new: dsvg('<circle cx="12" cy="12" r="8.6"/><path d="M12 7.2V12l3.2 2"/>'),
  };
  function tabGroup(cls, label, items, kind) {
    return `<div class="pp-tg ${cls}" role="tablist" aria-label="${esc(label)}"><span class="tab-ind" aria-hidden="true"></span>${items.map(([k, l]) => `<button type="button" role="tab" class="dk dk-tab" data-sd="${kind}" data-v="${k}" aria-selected="false" aria-label="${esc(l)}" title="${esc(l)}" data-tip="${esc(T().tabTip[k])}">${TAB_IC[k]}<span class="dk-l">${esc(l)}</span></button>`).join("")}</div>`;
  }
  // the white thumb slides under the active tab of each group (position handed to CSS as variables, so the rail can slide vertically)
  function tabInd() {
    if (!sdEl || sdEl.hidden) return;
    sdEl.querySelectorAll(".pp-tg").forEach((g) => {
      const on = g.querySelector(".dk-tab.on"), ind = g.querySelector(".tab-ind"); if (!on || !ind) return;
      ind.style.setProperty("--ix", on.offsetLeft + "px"); ind.style.setProperty("--iw", on.offsetWidth + "px");
      ind.style.setProperty("--iy", on.offsetTop + "px"); ind.style.setProperty("--ih", on.offsetHeight + "px");
    });
    if (!sdEl.classList.contains("ind-ready")) requestAnimationFrame(() => sdEl && sdEl.classList.add("ind-ready"));
  }
  function sdInner() {
    const t = T();
    const tabs = tabGroup("pp-tg-view", t.viewLabel, [["list", t.viewList], ["car", t.viewCar]], "view") + (st.list ? "" : `<i class="pp-dsep2" aria-hidden="true"></i>` + tabGroup("pp-tg-sort", t.sortLabel, [["trend", t.trending], ["new", t.newest]], "sort"));
    const flt = st.list ? "" : `<div class="dock-pill dock-filters pp-sd-panel" id="ppSDPanel" role="group" aria-label="${esc(t.fltL)}">${FKEYS.map((k) => `<button type="button" class="dk dk-f f-${k}" data-sd="flt" data-k="${k}" aria-pressed="false" data-tip="${esc(t.fTip[k])}">${SD_IC[k]}<span class="dk-l">${esc(t.fLbl[k])}</span><b class="dk-n">0</b></button>`).join("")}` + '<button type="button" class="dk hu-btn" data-sd="hu" aria-label="' + esc(t.huBtn) + '" data-tip="' + esc(t.huBtn) + '" title="' + esc(t.huBtn) + '">' + HU_IC + '</button>' + '<button type="button" class="dk-reset" data-sd="x" hidden data-tip="' + esc(t.fltReset) + '">' + IC.x + '</button></div>';
    const find = `<div class="dock-pill dock-find" id="ppSDFind"><button type="button" class="dk dk-find" data-sd="find" aria-haspopup="dialog" aria-expanded="false" data-tip="${esc(CH().fd.find + " (/)")}">${dsvg('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/>')}<span class="dk-l"></span></button></div>`;
    sdEl.innerHTML = `<div class="dock-in"><nav class="dock-pill dock-tabs pp-sd-tabs">${tabs}</nav>${flt}${find}</div>`;
    sdEl.classList.remove("ind-ready");
  }
  const DOCKSEL = { dock: "#ppSDock", tip: "ppDockTip" };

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
  // 24h auto-hide: an unseen paper (not liked, saved or hidden) collected 24h ago or earlier (collected_at) gets the usual hidden mark, so it
  // moves to the Hidden filter like a manual hide. A paper the user un-hid by hand when it was already older than 24h stays visible
  // (sync-core keptBack reads that unhide from the papers sync document). Signed in, it waits for the first sync of this visit, so likes /
  // saves made on another device protect their papers first.
  let ahHold = false, ahTimer = 0;
  function ahDoc() {
    if (sy.doc) return sy.doc;
    try { const meta = JSON.parse(localStorage.getItem(SYNC_KEY) || "null"); return meta && meta.doc ? meta.doc : null; } catch (e) { return null; }
  }
  function autoHideOld() {
    if (ahHold || !SyncCore || !SyncCore.autoHideIds || !st.rows || !st.rows.length) return 0;
    const ids = SyncCore.autoHideIds(st.rows, mk, ahDoc(), Date.now(), "papers");
    if (!ids.length) return 0;
    ids.forEach((id) => { mk.hidden[id] = true; });
    marksStore(); // saves the marks and stamps them into the sync document (uploads when signed in)
    refreshChips(); render();
    return ids.length;
  }
  function ahRelease() { if (!ahHold) return; ahHold = false; autoHideOld(); }
  function ahStart() {
    if (!ahTimer) ahTimer = setInterval(autoHideOld, 60 * 1000); // a page left open still hides papers as they pass 24h
    autoHideOld();
  }

  // "hide all unseen": every paper with no reaction yet (not liked, saved or hidden), the same bucket as the unseen filter. Stored as the usual hidden mark.
  const HU_IC = '<svg class="dk-svg hu-svg" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6.5h16"/><path d="M6 12h8"/><path d="M7.5 17.5h5"/><path d="M15.5 15.5l5 5M20.5 15.5l-5 5"/></svg>';
  function hideAllUnseen() {
    const ids = (st.rows || []).filter((r) => !mk.hidden[r.id] && !mk.liked[r.id] && !mk.saved[r.id]).map((r) => r.id);
    if (!ids.length) { toast(T().huNone); return; }
    ids.forEach((id) => { mk.hidden[id] = true; });
    marksStore();
    st.ci = 0; st.ps = 0;
    refreshChips(); render();
    clearTimeout(toastT);
    toast(T().huDone(ids.length), () => {
      ids.forEach((id) => { delete mk.hidden[id]; });
      marksStore(); st.ci = 0; st.ps = 0; refreshChips(); render();
    });
    clearTimeout(toastT); toastT = setTimeout(hideToast, 6000);
  }
  function sdWire() {
    bindDockTips(sdEl);
    sdEl.addEventListener("click", (e) => {
      const b = e.target.closest("[data-sd]"); if (!b) return;
      if (b.dataset.sd === "view" || b.dataset.sd === "sort") { if (e.detail > 0) b.blur(); if (b.dataset.sd === "view") setView(b.dataset.v); else setSort(b.dataset.v); }
      else if (b.dataset.sd === "flt") { if (e.detail > 0) b.blur(); setFilter(toggleFlt(st.flt, b.dataset.k)); } // a mouse / touch pick hands the keyboard back to the poster (P, arrows); Enter / Space keep focus
      else if (b.dataset.sd === "x") setFilter([]);
      else if (b.dataset.sd === "hu") hideAllUnseen();
      else if (b.dataset.sd === "find") fdToggle(e.detail === 0 || !!(root.matchMedia && root.matchMedia("(pointer: fine)").matches));
    });
    const onRail = () => dockPaint();
    root.addEventListener("resize", () => { tabInd(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => tabInd());
    if (railQ.addEventListener) railQ.addEventListener("change", onRail); else if (railQ.addListener) railQ.addListener(onRail);
  }
  // repaint the pill in place (so keyboard focus survives): counts follow the topic in view, like the list does
  function dockPaint() {
    if (!sdEl) { sdEl = document.createElement("div"); sdEl.className = "pp-sdock"; sdEl.id = "ppSDock"; sdEl.hidden = true; document.body.appendChild(sdEl); sdWire(); }
    const show = sdShow();
    sdEl.hidden = !show;
    if (!show) { dockLayout(); return; }
    const t = T();
    const sig = LANG + (st.list ? "|list" : ""); if (sdLang !== sig) { sdInner(); sdLang = sig; }
    sdEl.querySelectorAll('[data-sd="view"]').forEach((b) => { const on = b.dataset.v === st.view; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); });
    sdEl.querySelectorAll('[data-sd="sort"]').forEach((b) => { const on = b.dataset.v === (st.sort === "new" ? "new" : "trend"); b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); });
    const c = fCounts(st.rows.filter((r) => matchGroup(r, st.grp)), mk);
    sdEl.querySelectorAll(".dk-f").forEach((b) => {
      const k = b.dataset.k, on = st.flt.includes(k), tip = t.fTip[k];
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); b.setAttribute("aria-label", tip + " (" + c[k] + ")"); b.title = tip; b.setAttribute("data-tip", tip);
      b.querySelector(".dk-n").textContent = c[k];
    });
    const x = sdEl.querySelector(".dk-reset"); if (x) { x.hidden = !st.flt.length; x.setAttribute("aria-label", t.fltReset); x.title = t.fltReset; x.setAttribute("data-tip", t.fltReset); }
    // Round 9: "Hide all unseen" tooltip / aria-label carry the live unseen count, refreshed on every dock paint (marks, reactions, language)
    const hub = sdEl.querySelector(".hu-btn");
    if (hub) { const hn = (st.rows || []).filter((r) => !mk.hidden[r.id] && !mk.liked[r.id] && !mk.saved[r.id]).length, htip = t.huBtn + " (" + hn + ")"; hub.setAttribute("aria-label", htip); hub.setAttribute("data-tip", htip); if (hn) hub.title = htip; else hub.removeAttribute("title"); hub.classList.toggle("hu-none", !hn);
    // Round 12: once nothing unseen is left, drop focus from the button and take down any "(0)" tooltip it left over the empty card
    if (!hn) { if (document.activeElement === hub) hub.blur(); if (dockTip.el && !dockTip.el.hidden && dockTip.el.textContent === htip) hideDockTip(true); } }
    fdEntries(); dockLayout(); tabInd();
  }
  // desktop rail: sits just left of the content column (a gap that clears the carousel's side arrows), and the content shifts right by exactly what is missing
  function dockLayout() {
    const body = document.body, de = document.documentElement, on = !!sdEl && !sdEl.hidden && railOn();
    body.classList.toggle("pp-rail", on);
    body.classList.toggle("pp-sdb", !!sdEl && !sdEl.hidden && !railOn()); // the bottom-centre dock is showing: toasts and the page end clear of it
    if (!on) {
      for (const k of ["--pp-rail-pad", "--pp-rail-left", "--pp-rail-top", "--rail-left", "--rail-w"]) de.style.removeProperty(k);
      const din = sdEl && !sdEl.hidden && sdEl.querySelector(".dock-in"); // the finder overlay stops just above the bottom dock (make.css --dock-h)
      if (din) de.style.setProperty("--dock-h", Math.max(0, Math.round(root.innerHeight - din.getBoundingClientRect().top)) + "px"); else de.style.removeProperty("--dock-h");
      return;
    }
    de.style.removeProperty("--dock-h");
    const main = document.querySelector("main"); if (!main) return;
    const railW = Math.ceil(sdEl.querySelector(".dock-in").getBoundingClientRect().width), gap = st.view === "car" ? 56 : 24, need = RAIL_EDGE + railW + gap;
    const left = () => main.getBoundingClientRect().left + (parseFloat(getComputedStyle(main).paddingLeft) || 0);
    let pad = 0; de.style.setProperty("--pp-rail-pad", "0px");
    for (let i = 0; i < 8; i++) { const l = left(); if (l >= need - 0.5) break; pad += Math.ceil(need - l); de.style.setProperty("--pp-rail-pad", pad + "px"); }
    de.style.setProperty("--pp-rail-left", Math.max(RAIL_EDGE, Math.round(left() - gap - railW)) + "px");
    de.style.setProperty("--rail-left", Math.max(RAIL_EDGE, Math.round(left() - gap - railW)) + "px"); de.style.setProperty("--rail-w", railW + "px"); // the finder overlay clears the rail
    dockTop();
  }
  function dockTop() {
    if (!sdEl || !document.body.classList.contains("pp-rail")) return;
    const v = $view(), h = sdEl.getBoundingClientRect().height;
    // the rail's top lines up with the poster card (carousel) / the first row of cards (list), just under the title + chips + progress rows
    const anchor = document.getElementById("psScroll") || document.querySelector(".pp-view .pp-grid") || document.querySelector(".pp-view .pp-chips");
    let top = Math.max(RAIL_TOP, anchor ? anchor.getBoundingClientRect().top : (v ? v.getBoundingClientRect().top : 0) + 6);
    top = Math.min(top, Math.max(RAIL_TOP, root.innerHeight - h - 16));
    document.documentElement.style.setProperty("--pp-rail-top", Math.round(top) + "px");
  }

  // ---------- next-update countdown + data note (the X page's header pill and live note; the paper routine runs daily at 09:00 KST) ----------
  const PAPER_RUN_HOUR = 9;
  let nuTimer = 0;
  function renderNextUpd() {
    const el = document.getElementById("nextUpd"), txt = document.getElementById("nextUpdText");
    if (!el || !txt) return;
    const c = CH(), n = nextDailyInfo(Date.now(), PAPER_RUN_HOUR);
    const h = c.nextUpd(c.nextUpdIn(n.hours, n.mins));
    if (txt.innerHTML !== h) txt.innerHTML = h;
    el.title = c.nextUpdAt(n.slot);
  }
  function placeNextUpd() { // wide screens: the pill sits in the top row just left of the buttons; otherwise its own row under it (same breakpoint as the X page)
    const row = document.getElementById("nextUpdRow"), top = document.querySelector(".pp-hero .hero-top"), right = top && top.querySelector(".top-right");
    if (!row || !top || !right) return;
    if (root.matchMedia("(min-width: 1150px)").matches) { if (row.parentElement !== top) top.insertBefore(row, right); }
    else if (row.previousElementSibling !== top) top.after(row);
  }
  function scheduleNextUpd() {
    clearTimeout(nuTimer);
    const wait = 60e3 - (Date.now() % 60e3) + 50; // wake just after the next whole minute
    nuTimer = setTimeout(() => { renderNextUpd(); scheduleNextUpd(); }, wait);
  }
  function initNextUpd() {
    if (!document.getElementById("nextUpd")) return;
    placeNextUpd(); renderNextUpd(); scheduleNextUpd();
    const q = root.matchMedia("(min-width: 1150px)");
    const onQ = () => { placeNextUpd(); dockLayout(); };
    if (q.addEventListener) q.addEventListener("change", onQ); else if (q.addListener) q.addListener(onQ);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { renderNextUpd(); scheduleNextUpd(); } });
  }
  const EN_MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function fmtTs(t) { // same format as the X page's "updated" note
    const f = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const o = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return LANG === "en" ? EN_MON[+o.month - 1] + " " + +o.day + ", " + o.hour + ":" + o.minute + " KST" : o.month + "월 " + o.day + "일 " + o.hour + ":" + o.minute + " KST";
  }
  function renderDataNote() {
    const el = document.getElementById("dataNote"); if (!el) return;
    const live = el.closest(".live");
    if (!st.rows) { el.textContent = st.err ? "-" : "…"; return; }
    const t = Date.parse(st.meta || ""), full = CH().dataNote(st.rows.length, isNaN(t) ? "-" : fmtTs(t)), i = full.indexOf(" · ");
    // two parts so mid-width screens can drop "· updated …" (kept in the pill's tooltip)
    const h = i < 0 ? esc(full) : '<span class="ln-n">' + esc(full.slice(0, i)) + '</span><span class="ln-u">' + esc(full.slice(i)) + "</span>";
    if (el.innerHTML !== h) el.innerHTML = h;
    if (live) live.title = full;
  }

  // ---------- search: the X page's finder (same entry points: a dock button, the row pill on phones, and the / key; same overlay look from /make.css) ----------
  const fd = { open: false, q: "", ignoreFlt: false, root: null, typing: 0, scroll: 0, last: null };
  const fsv = (d) => '<svg class="mk-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const FD_IC = {
    search: fsv('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/>'), x: fsv('<path d="M6 6l12 12M18 6L6 18"/>'),
    heart: fsv('<path d="M12 20.3s-7.3-4.5-9.1-9C1.7 8.2 3.8 4.8 7.2 4.8c1.9 0 3.4 1 4.8 2.8 1.4-1.8 2.9-2.8 4.8-2.8 3.4 0 5.5 3.4 4.3 6.5-1.8 4.5-9.1 9-9.1 9z"/>'),
    bm: fsv('<path d="M7 3.8h10a1 1 0 0 1 1 1V20.2l-6-4-6 4V4.8a1 1 0 0 1 1-1z"/>'), hid: fsv('<path d="M3.5 12s3-6 8.5-6 8.5 6 8.5 6-3 6-8.5 6-8.5-6-8.5-6z"/><path d="M4 4l16 16"/>'),
    doc: fsv('<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4M9.5 12h6M9.5 15.5h6"/>'),
  };
  const AXIS_TC = { research_agents: "#5fd4ff", eval_benchmarks: "#ffc46b", rsi: "#b49bff" };
  const fdT = () => CH().fd;
  const fdWalkHold = () => setTimeout(wakeSync, 0); // the walkthrough (and the wake lock) holds while the finder is open
  function fdEnsure() {
    if (fd.root) return fd.root;
    const r = document.createElement("div");
    r.className = "mk-root pp-find"; r.id = "ppFind"; r.hidden = true;
    r.setAttribute("role", "dialog"); r.setAttribute("aria-modal", "true");
    r.innerHTML = '<div class="mk-scrim" data-fd="close"></div><section class="mk-panel"><header class="mk-head"><label class="mk-sbox">' + FD_IC.search + '<input type="search" class="mk-input" enterkeyhint="search" autocomplete="off" spellcheck="false"><button type="button" class="mk-clear" data-fd="clear" hidden><span></span></button></label><button type="button" class="mk-close" data-fd="close">' + FD_IC.x + "<span></span></button></header><div class=\"mk-body\"></div></section>";
    document.body.appendChild(r);
    const inp = r.querySelector(".mk-input");
    inp.addEventListener("input", () => {
      clearTimeout(fd.typing);
      r.querySelector('[data-fd="clear"]').hidden = !inp.value;
      fd.typing = setTimeout(() => { fd.q = inp.value.trim(); fd.scroll = 0; fdRender(); }, 140);
    });
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } });
    r.querySelector(".mk-body").addEventListener("scroll", (e) => { fd.scroll = e.target.scrollTop; }, { passive: true });
    r.addEventListener("click", fdClick);
    fd.root = r;
    return r;
  }
  function fdOpen(focus) {
    const r = fdEnsure();
    if (fd.open) return;
    fd.open = true; fd.last = document.activeElement; fd.scroll = 0; Back.open("find", () => fdClose());
    r.hidden = false; document.body.classList.add("mk-on");
    fdRender(); fdEntries(); fdWalkHold();
    requestAnimationFrame(() => r.classList.add("in"));
    if (focus) setTimeout(() => { const i = r.querySelector(".mk-input"); if (i) i.focus({ preventScroll: true }); }, 60);
  }
  function fdClose(back) {
    if (!fd.open) return;
    fd.open = false; Back.closed("find"); clearTimeout(fd.typing);
    const r = fd.root; r.classList.remove("in"); r.hidden = true;
    document.body.classList.remove("mk-on");
    fdEntries(); fdWalkHold();
    if (back !== false && fd.last && fd.last.focus && document.contains(fd.last)) { try { fd.last.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  const fdToggle = (focus) => { if (fd.open) fdClose(); else fdOpen(focus); };
  function fdCtx() { // the dock's status filters apply here too (like the X finder); without a filter, dismissed papers stay out
    const fOn = st.flt.length > 0, useF = fOn && !fd.ignoreFlt;
    return { fOn, useF, ok: (p) => (useF ? fMatch(p.id, mk, st.flt) : fOn || !mk.hidden[p.id]) };
  }
  function fdThumb(p) {
    const m = mediaOf(p), x = m.concept || m.fig1, src = (x && safeUrl(x.url)) || safeUrl(p.thumbnail);
    return src ? '<span class="mk-th"><img loading="lazy" decoding="async" alt="" src="' + esc(src) + '"></span>' : '<span class="mk-th none">' + FD_IC.doc + "</span>";
  }
  function fdRow(p, toks) {
    const o = (p.poster && p.poster.oneliner) || {}, gist = o[LANG] || o.en || (p.summary || {})[LANG] || "";
    const au = (p.authors || []).slice(0, 3).join(", ") + ((p.author_count || (p.authors || []).length) > 3 ? " +" + ((p.author_count || p.authors.length) - 3) : "");
    const fl = T().fLbl;
    const marks = (mk.liked[p.id] ? '<i class="mk-mk like" title="' + esc(fl.liked) + '">' + FD_IC.heart + "</i>" : "") + (mk.saved[p.id] ? '<i class="mk-mk save" title="' + esc(fl.saved) + '">' + FD_IC.bm + "</i>" : "") + (mk.hidden[p.id] ? '<i class="mk-mk hid" title="' + esc(fl.hidden) + '">' + FD_IC.hid + "</i>" : "");
    return '<li class="mk-row"><button type="button" class="mk-rowbtn" data-fd-go="' + esc(p.id) + '">' + fdThumb(p) + '<span class="mk-rt"><b class="mk-title">' + hlHTML(p.title, toks) + '</b><span class="mk-gist">' + hlHTML(gist, toks) + '</span><span class="mk-meta"><span class="mk-who">' + hlHTML(au, toks) + ' · arXiv <span class="pp-fid">' + hlHTML(p.id, toks) + "</span></span>" + marks + "</span></span></button></li>";
  }
  function fdRender() {
    if (!fd.open) return;
    const r = fdEnsure(), t = fdT(), c = CH();
    r.setAttribute("aria-label", t.findTitle);
    const inp = r.querySelector(".mk-input");
    inp.placeholder = t.ph; inp.setAttribute("aria-label", t.findTitle);
    if (document.activeElement !== inp && inp.value !== fd.q) inp.value = fd.q;
    const clr = r.querySelector('[data-fd="clear"]'); clr.hidden = !inp.value; clr.setAttribute("aria-label", t.clear); if (clr.firstElementChild && clr.firstElementChild.textContent !== t.clear) clr.firstElementChild.textContent = t.clear;
    const cb = r.querySelector(".mk-close"); cb.setAttribute("aria-label", c.close); cb.querySelector("span").textContent = c.close;
    const body = r.querySelector(".mk-body");
    if (!st.rows) { body.innerHTML = '<div class="mk-empty">' + FD_IC.search + "<b>" + esc(st.err ? T().err : T().loading) + "</b></div>"; return; }
    const ctx = fdCtx(), toks = searchTokens(fd.q), all = sortPapers(st.rows, st.sort === "new" ? "new" : "trend", Date.now());
    const hits = searchPapers(all, fd.q);
    let html = "";
    if (ctx.fOn) {
      const labs = st.flt.map((k) => T().fLbl[k]).filter(Boolean).join(" · "), n = hits.filter((p) => fMatch(p.id, mk, st.flt)).length;
      html += '<div class="mk-fnote ' + (fd.ignoreFlt ? "off" : "") + '"><span>' + esc(fd.ignoreFlt ? t.noteOff : t.noteOn(labs, n, hits.length)) + '</span><button type="button" data-fd="flt">' + esc(fd.ignoreFlt ? t.noteBack : t.noteAll) + "</button></div>";
    }
    if (!toks.length) { // browse: the three curation axes (like the X finder's tools), then every paper
      const axes = GROUPS.filter((g) => g.k !== "all").map((g) => [g, all.filter((p) => matchGroup(p, g.k) && ctx.ok(p)).length]);
      html += '<div class="mk-sec mk-browse"><h3 class="mk-sh big">' + esc(t.byAxis) + '</h3><p class="mk-sub">' + esc(t.byAxisSub) + '</p><div class="mk-tiles">' +
        axes.map(([g, n]) => '<button type="button" class="mk-tile ' + (n ? "" : "zero") + '" data-fd-grp="' + g.k + '" style="--tc:' + AXIS_TC[g.k] + '"><span class="mk-ti">' + FD_IC.doc + '</span><span class="mk-tn">' + esc(g[LANG]) + '</span><b class="mk-tc">' + n + "</b></button>").join("") + "</div></div>";
    }
    const hiddenOut = !ctx.fOn ? hits.filter((p) => mk.hidden[p.id]).length : 0;
    const vis = hits.filter(ctx.ok);
    html += '<div class="mk-sec' + (toks.length ? "" : " mk-all") + '"><h3 class="mk-sh">' + esc(t.papers) + ' <span class="mk-count">' + esc(t.results(vis.length)) + "</span>" + (hiddenOut ? '<span class="mk-hout">' + esc(t.hiddenOut(hiddenOut)) + "</span>" : "") + "</h3>";
    html += vis.length ? '<ul class="mk-list">' + vis.map((p) => fdRow(p, toks)).join("") + "</ul>" : '<div class="mk-empty">' + FD_IC.search + "<b>" + esc(t.noRes) + "</b><span>" + esc(t.noResSub) + "</span></div>";
    html += "</div>";
    body.innerHTML = html;
    body.scrollTop = fd.scroll || 0;
  }
  function fdClick(e) {
    const el = e.target.closest("[data-fd],[data-fd-go],[data-fd-grp]"); if (!el) return;
    e.preventDefault();
    const k = el.getAttribute("data-fd");
    if (k === "close") return fdClose();
    if (k === "clear") { const i = fd.root.querySelector(".mk-input"); i.value = ""; fd.q = ""; fd.scroll = 0; fdRender(); i.focus(); return; }
    if (k === "flt") { fd.ignoreFlt = !fd.ignoreFlt; fdRender(); return; }
    if (el.hasAttribute("data-fd-grp")) { st.grp = el.getAttribute("data-fd-grp"); st.ci = 0; st.ps = 0; st.keep.clear(); fdClose(false); render(); return; }
    const id = el.getAttribute("data-fd-go"); if (!id) return;
    fdClose(false);
    // open that paper's poster (the same #car= link a list card uses); a dismissed paper or one outside the topic / filter is shown anyway
    Back.after(() => { if (location.hash === "#car=" + encodeURIComponent(id)) { st.carHash = ""; render(); } else location.hash = "car=" + encodeURIComponent(id); }); // after the finder's own history entry is gone
  }
  function fdKeys(e) {
    if (fd.open) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fdClose(); return; }
      if (e.key === "Tab") { const f = [...fd.root.querySelectorAll("input, button:not([disabled])")].filter((x) => x.offsetParent !== null); if (f.length) { const i = f.indexOf(document.activeElement); if (i < 0 || (e.shiftKey && i === 0) || (!e.shiftKey && i === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } }
      return; // (the page's own key handler ignores everything while the finder is open, so the poster behind never moves)
    }
    if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target.closest && e.target.closest("input, textarea, select, [contenteditable]"))) {
      if (ovl || sheet || shareMenu || hd.sync.open || gd.open || document.querySelector(".sm:not([hidden])")) return;
      e.preventDefault(); e.stopPropagation(); fdOpen(true);
    }
  }
  // the entry points: the dock button (its label + state) and, on phones, the pill in the countdown row
  function fdEntries() {
    const t = fdT();
    const row = document.getElementById("nextUpdRow");
    if (row && !document.getElementById("ppRowFind")) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "mk-findpill"; b.id = "ppRowFind"; b.setAttribute("data-fd-open", "");
      b.innerHTML = FD_IC.search + "<span></span>";
      row.insertBefore(b, row.firstChild);
    }
    const rb = document.getElementById("ppRowFind");
    if (rb) { const s = rb.querySelector("span"); if (s.textContent !== t.findLong) s.textContent = t.findLong; rb.setAttribute("aria-label", t.findTitle); rb.setAttribute("aria-expanded", String(fd.open)); }
    const db = sdEl && sdEl.querySelector(".dk-find");
    if (db) {
      const l = db.querySelector(".dk-l"); if (l.textContent !== t.find) l.textContent = t.find;
      db.setAttribute("aria-label", t.findTitle); db.title = t.find + " (/)"; db.setAttribute("aria-expanded", String(fd.open)); db.classList.toggle("on", fd.open);
    }
  }

  // ---------- cross-device sync ----------
  // Same pure merge as the X explore view (sync-core.js: last write wins per mark, an un-save / un-dismiss is a real write that beats an older
  // "true"), but kept in its OWN table, public.paper_state (one row per user, same RLS), so paper marks can never collide with X post ids and an
  // X client rewriting its user_state document can never drop them. The Supabase session is the one the home page signs in with; a signed-out
  // browser just keeps its marks in localStorage.
  const SYNC_KEY = "openpick-papers-sync-v1", SYNC_TABLE = "paper_state";
  const sy = { doc: null, client: null, user: null, status: "local", busy: false, again: false, pushT: 0, retryT: 0, fails: 0, lastSync: 0, lastPull: 0, channel: null };
  const syView = () => ({ liked: mk.liked, saved: mk.saved, hidden: mk.hidden, seen: {} });
  function syStore() { try { localStorage.setItem(SYNC_KEY, JSON.stringify({ doc: sy.doc, lastSync: sy.lastSync })); } catch (e) { /* ignore */ } }
  function syInit() {
    if (!SyncCore || sy.doc) return;
    let meta = null; try { meta = JSON.parse(localStorage.getItem(SYNC_KEY) || "null"); } catch (e) { meta = null; }
    if (meta && meta.doc) { sy.doc = SyncCore.normalize(meta.doc); sy.lastSync = meta.lastSync || 0; }
    else { sy.doc = SyncCore.applyLocal(SyncCore.emptyDoc(), syView(), Date.now(), { legacy: true }).doc; syStore(); }
  }
  const syLabel = () => { const t = T(); return !sy.user ? t.syLocal : sy.status === "syncing" ? t.syBusy : sy.status === "offline" ? t.syOff : sy.status === "error" ? t.syErr : t.syDone; };
  function syPaint() { document.querySelectorAll(".pp-bn-sy").forEach((el) => { el.textContent = syLabel(); el.className = "pp-bn-sy sy-" + sy.status; }); hdrPaint(); }
  function sySet(v) { sy.status = v; syPaint(); if (v === "synced" && sy.welcome) { sy.welcome = false; toast(CH().syWelcome); } }
  function sySchedule(ms) { clearTimeout(sy.pushT); sy.pushT = setTimeout(syCycle, ms); }
  // called after every local change
  function syNote() {
    if (!SyncCore) return;
    syInit();
    const r = SyncCore.applyLocal(sy.doc, syView(), Date.now());
    if (!r.changed) return;
    sy.doc = r.doc; syStore();
    if (sy.user) sySchedule(1200);
  }
  function syAdopt(merged) {
    sy.doc = merged; syStore();
    const v = SyncCore.project(merged), keys = (m) => Object.keys(m).sort().join(",");
    let ch = false;
    for (const f of ["liked", "saved", "hidden"]) if (keys(mk[f]) !== keys(v[f])) { mk[f] = v[f]; ch = true; }
    if (ch) { mk = normMarks(mk); try { localStorage.setItem(MK_KEY, JSON.stringify(mk)); } catch (e) { /* ignore */ } marksChanged(); hdrPaint(); }
    if (!ahHold) autoHideOld(); // marks merged from another device: likes / saves protect, a remote unhide of an old paper is respected
  }
  async function syCycle(show) { // show = true when the visitor pressed "Sync now": the status says so right away (like the X page)
    if (!SyncCore || !sy.client || !sy.user) return;
    if (sy.busy) { sy.again = true; return; }
    if (typeof navigator !== "undefined" && navigator.onLine === false) { sySet("offline"); return; }
    sy.busy = true; clearTimeout(sy.pushT); clearTimeout(sy.retryT);
    if (show === true) sySet("syncing");
    try {
      let pushed = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        const sel = await sy.client.from(SYNC_TABLE).select("state, updated_at").maybeSingle();
        if (sel.error) throw sel.error;
        const row = sel.data;
        const merged = SyncCore.prune(SyncCore.merge(sy.doc, row ? row.state : null), Date.now());
        syAdopt(merged); // no await between merge and adopt, so a local edit is never lost
        if (row && SyncCore.same(merged, row.state)) { pushed = merged; break; }
        sySet("syncing");
        let res;
        if (!row) res = await sy.client.from(SYNC_TABLE).insert({ state: merged }).select("updated_at");
        else res = await sy.client.from(SYNC_TABLE).update({ state: merged }).eq("user_id", sy.user.id).eq("updated_at", row.updated_at).select("updated_at");
        if (res.error) { if (res.error.code === "23505") continue; throw res.error; } // another device created the row first: merge again
        if (res.data && res.data.length) { pushed = merged; break; }
        // 0 rows: another device wrote in between, loop to merge again
      }
      if (!pushed) throw new Error("busy");
      sy.fails = 0; sy.lastSync = Date.now(); syStore(); sySet("synced");
      ahRelease(); // first sync of this visit done: remote likes / saves are merged now
      if (!SyncCore.same(sy.doc, pushed)) sy.again = true; // edits made while we were talking to the server
    } catch (e) {
      if (!sy.user) return; // signed out while the request was in flight
      sy.fails++;
      const off = (typeof navigator !== "undefined" && navigator.onLine === false) || /fetch|network|load failed/i.test(String((e && e.message) || e));
      sySet(off ? "offline" : "error");
      sy.retryT = setTimeout(syCycle, Math.min(120000, 8000 * 2 ** Math.min(sy.fails, 4)));
    } finally {
      sy.busy = false;
      if (sy.again) { sy.again = false; sySchedule(1200); }
    }
  }
  function syStart(client, user) {
    if (!SyncCore || !client || !user || typeof client.from !== "function") return;
    if (sy.user && sy.user.id === user.id) return;
    syInit(); sy.client = client; sy.user = user; sySet("syncing"); syCycle();
    try {
      let t = 0;
      sy.channel = client.channel("paper_state_" + user.id)
        .on("postgres_changes", { event: "*", schema: "public", table: SYNC_TABLE, filter: "user_id=eq." + user.id }, (pl) => {
          if (SyncCore.isEcho && SyncCore.isEcho(pl, sy.doc)) return; // our own write, or a no-op from elsewhere
          clearTimeout(t); t = setTimeout(syCycle, 400);
        }).subscribe();
    } catch (e) { sy.channel = null; }
    if (!sy.bound) {
      sy.bound = true;
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && sy.user && Date.now() - sy.lastPull > 4000) { sy.lastPull = Date.now(); syCycle(); } });
      root.addEventListener("online", () => syCycle());
    }
  }
  // sign-out: stop the Realtime channel and the retry timers; the marks in this browser (localStorage) are left exactly as they are
  function syStop() {
    clearTimeout(sy.pushT); clearTimeout(sy.retryT);
    try { if (sy.channel && sy.client && sy.client.removeChannel) sy.client.removeChannel(sy.channel); } catch (e) { /* ignore */ }
    sy.channel = null; sy.user = null; sy.status = "local"; sy.fails = 0; sy.again = false; sy.welcome = false;
    syPaint();
  }

  // ----- header utilities: Buy Me a Coffee, Sync button + dialog, Help (?). The Sync button and dialog come from /sync-ui.js, the SAME renderer the
  //       X page uses (same avatar / status dot / admin "P" pip, same sections, logins, preview features, update emails; pwa.js adds its rows to both) -----
  const CH = () => CHROME_I18N[LANG];
  const hd = { sync: { open: false, msg: "", kind: "", busy: false, provider: "", last: null } };
  const syCtx = () => ({ lang: LANG, user: sy.user, status: sy.status, lastSync: sy.lastSync });
  // update emails (public.email_prefs, own row; shared with the X page): undefined = not loaded, null = never answered, else { opted_in, lang }
  const mail = { row: undefined, busy: false, check: false };
  async function loadMail() {
    const uid = sy.user && sy.user.id; if (!uid || !sy.client || !SyncUI) return;
    try { const row = await SyncUI.mailLoad(sy.client); if (!sy.user || sy.user.id !== uid) return; mail.row = row; if (hd.sync.open) renderSync(); } catch (e) { /* offline: shown on a later open */ }
  }
  async function setMailOpt(on) {
    if (!mail.row || mail.busy || !sy.user || !SyncUI) return;
    const prev = mail.row.opted_in, c = CH(), S = hd.sync;
    mail.busy = true; mail.row.opted_in = on; renderSync();
    try { await SyncUI.mailSet(sy.client, sy.user.id, on, LANG); mail.row.lang = LANG; S.msg = on ? c.mlOn : c.mlOff; S.kind = "ok"; }
    catch (e) { mail.row.opted_in = prev; S.msg = c.mlFail; S.kind = "warn"; }
    mail.busy = false;
    if (hd.sync.open) renderSync();
  }
  // the three header controls (the static HTML ships Korean labels; this keeps them in the chosen language and shows the sign-in state)
  function hdrPaintButtons() {
    const c = CH();
    const bmc = document.getElementById("bmcBtn");
    if (bmc) { bmc.setAttribute("aria-label", c.bmc); bmc.title = c.bmc; const t = bmc.querySelector(".bmc-t"); if (t && t.textContent !== c.bmcShort) t.textContent = c.bmcShort; }
    const gb = document.getElementById("guideBtn");
    if (gb) { gb.setAttribute("aria-label", c.helpBtn); gb.title = c.helpBtn; }
    // the site footer (coffee / privacy / terms) ships Korean in the HTML; keep it in the chosen language
    const setTx = (sel, v) => { const el = document.querySelector(sel); if (el && el.textContent !== v) el.textContent = v; };
    setTx(".site-foot .sf-lead", c.bmcLead); setTx(".site-foot .bmc-foot span", c.bmc);
    const fnav = document.querySelector(".site-foot .sf-links"); if (fnav) fnav.setAttribute("aria-label", c.footNav);
    setTx('.site-foot .sf-links a[href$="privacy/"]', c.privacy); setTx('.site-foot .sf-links a[href$="terms/"]', c.terms);
    if (SyncUI) SyncUI.paintButton(document.getElementById("syncBtn"), syCtx(), FL, SyncUI.morphInto);
  }
  function renderSync() {
    let m = document.getElementById("syncModal");
    if (!m) {
      m = document.createElement("div"); m.id = "syncModal"; m.className = "sm"; m.hidden = true;
      m.addEventListener("click", hdrModalClick);
      document.body.appendChild(m);
    }
    const S = hd.sync;
    if (SyncUI) SyncUI.morphInto(m, SyncUI.modalHTML(syCtx(), { busy: S.busy, provider: S.provider, msg: S.msg, msgKind: S.kind }, mail, FL), (r) => { if (root.__opPwa) root.__opPwa.decorateSyncModal(r); }); // pwa.js: install + push rows
    return m;
  }
  root.__opSyncRender = () => { if (hd.sync.open) renderSync(); }; // pwa.js patches the open dialog through this
  function applyFlagsNow() { if (SyncUI && FL) SyncUI.applyFlags(document, FL, LANG); }
  function hdrPaint() { // anything that changes the sync state, the admin / preview flags or the language lands here
    hdrPaintButtons();
    if (hd.sync.open) renderSync();
  }
  function hdrOpen() {
    setTimeout(wakeSync, 0); // a dialog opening / closing holds / resumes the walkthrough, and so the wake lock
    const o = hd.sync;
    o.open = true; o.last = document.activeElement; Back.open("sync", hdrClose);
    const m = renderSync();
    m.hidden = false;
    const c0 = m.querySelector(".sm-card"); if (c0) c0.scrollTop = 0; // a fresh open starts at the top
    document.body.classList.add("sm-open");
    requestAnimationFrame(() => { m.classList.add("on"); const f = m.querySelector(".ml-check, .sm-gh, [data-sy=now], .sm-x"); if (f) f.focus({ preventScroll: true }); });
    ensureClient().catch(() => { /* shown when the visitor tries to sign in */ }); // load the library now so the login click is instant
  }
  function hdrClose() {
    setTimeout(wakeSync, 0); // a dialog opening / closing holds / resumes the walkthrough, and so the wake lock
    const o = hd.sync;
    if (!o.open) return;
    o.open = false; Back.closed("sync");
    o.msg = ""; o.busy = false;
    const m = document.getElementById("syncModal");
    if (m) { m.classList.remove("on"); setTimeout(() => { if (!o.open) m.hidden = true; }, 260); }
    document.body.classList.remove("sm-open");
    if (o.last && o.last.focus && document.contains(o.last)) { try { o.last.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  function hdrModalClick(e) {
    if (e.target.classList.contains("sm-back") || e.target.closest("[data-sy=close]")) return hdrClose();
    const a = e.target.closest("[data-sy]"); if (!a) return;
    const k = a.dataset.sy;
    if (k === "login") hdrSignIn("github");
    else if (k === "login-google") hdrSignIn("google");
    else if (k === "logout") hdrSignOut();
    else if (k === "now") { sy.lastPull = Date.now(); syCycle(true); }
    else if (k === "ml-toggle") setMailOpt(!(mail.row && mail.row.opted_in));
    else if (k === "pv-master") { if (FL && FL.isAdmin()) FL.setMaster(!FL.master()); }
    else if (k === "pv-flag") { if (FL && FL.isAdmin() && FL.master()) FL.setFlag(a.dataset.flag, !FL.flagOn(a.dataset.flag)); }
  }
  function hdrKeys(e) {
    if (!hd.sync.open) return;
    const m = document.getElementById("syncModal");
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); hdrClose(); }
    else if (e.key === "Tab" && m) {
      const els = [...m.querySelectorAll("button:not([disabled])")]; if (!els.length) return;
      const first = els[0], last = els[els.length - 1];
      if (!m.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    } else if (/^(Arrow(Left|Right)|[0-9])$/.test(e.key)) e.stopPropagation(); // the poster behind the dialog must not move
  }

  // ----- sign in / out (same Supabase project, key and storage key as the home page, so the session is shared both ways) -----
  let clientP = null;
  function loadLib() {
    if (root.supabase && root.supabase.createClient) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = SB_LIB; s.integrity = SB_SRI; s.crossOrigin = "anonymous"; s.async = true;
      s.onload = () => res(); s.onerror = () => rej(new Error("lib"));
      document.head.appendChild(s);
    });
  }
  function ensureClient() {
    if (sy.client) return Promise.resolve(sy.client);
    if (clientP) return clientP;
    clientP = loadLib().then(() => {
      const c = root.supabase.createClient(SB_URL, SB_KEY, { auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
      sy.client = c;
      c.auth.onAuthStateChange((ev, session) => { setTimeout(() => onSession(session && session.user ? session.user : null), 0); }); // never await supabase calls in this callback
      return c;
    }).catch((e) => { clientP = null; throw e; });
    return clientP;
  }
  // /papers stays public. The shared Flags (x/flags.js) are only read for the brand switcher: a future preview section with a flag would also be listed there.
  const FL = root.Flags;
  async function adminHint(user) {
    if (!FL) return;
    if (!user) { FL.setAdmin(false); return; }
    try { const r = await sy.client.rpc("is_admin"); if (!r.error && sy.user && sy.user.id === user.id) FL.setAdmin(r.data === true, user.id); } catch (e) { /* offline: keep this browser's cached answer */ }
  }
  function onSession(user) {
    if (user) { if (!sy.user || sy.user.id !== user.id) { mail.row = undefined; syStart(sy.client, user); adminHint(user); loadMail(); } else sy.user = user; }
    else { if (sy.user) syStop(); mail.row = undefined; adminHint(null); ahRelease(); }
    hdrPaint();
  }
  async function hdrSignIn(provider) {
    provider = provider === "google" ? "google" : "github";
    const S = hd.sync, c = CH();
    S.busy = true; S.provider = provider; S.msg = ""; renderSync();
    try {
      if (!navigator.onLine) throw new Error("offline");
      const cl = await ensureClient();
      try { // is this provider switched on? a missing setup then shows a friendly note instead of a raw error page
        const r = await fetch(SB_URL + "/auth/v1/settings", { headers: { apikey: SB_KEY } }), j = await r.json();
        if (j && j.external && j.external[provider] === false) { S.busy = false; S.msg = provider === "google" ? c.syNotReadyGoogle : c.syNotReady; S.kind = "warn"; renderSync(); return; }
      } catch (e) { /* settings unreachable: try the normal flow anyway */ }
      try { const h = safeReturnHash(location.hash); if (h) sessionStorage.setItem(RET_KEY, h); else sessionStorage.removeItem(RET_KEY); } catch (e) { /* ignore */ }
      const { error } = await cl.auth.signInWithOAuth({ provider, options: { redirectTo: oauthRedirectTo(location) } });
      if (error) throw error;
      // the browser is now leaving for GitHub or Google and comes back to /papers/
    } catch (e) {
      S.busy = false; S.kind = "warn";
      S.msg = !navigator.onLine || /offline|lib|fetch/i.test(String(e && e.message)) ? CH().syNeedNet : CH().syLoginFail;
      renderSync();
    }
  }
  async function hdrSignOut() {
    const S = hd.sync;
    S.busy = true; renderSync();
    try { if (sy.client) await sy.client.auth.signOut(); } catch (e) { /* local sign-out below */ }
    S.busy = false; S.msg = CH().syBye; S.kind = "ok";
    if (sy.user) onSession(null);
    renderSync(); hdrPaintButtons();
  }
  // returning from GitHub / Google carries ?code=..., or ?error_description=... when the login failed. The #hash does not survive the round trip: put it back before the first render.
  function authReturn() {
    const q = new URLSearchParams(location.search), failed = q.get("error_description") || q.get("error");
    if (!q.has("code") && !failed) return false;
    if (failed) {
      hd.sync.msg = CH().syLoginFail; hd.sync.kind = "warn";
      ["error", "error_description", "error_code"].forEach((k) => q.delete(k));
      history.replaceState(history.state, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash);
      setTimeout(() => hdrOpen("sync"), 600);
    }
    try {
      const h = safeReturnHash(sessionStorage.getItem(RET_KEY)); sessionStorage.removeItem(RET_KEY);
      if (h && !location.hash) history.replaceState(history.state, "", location.pathname + location.search + h);
    } catch (e) { /* ignore */ }
    if (q.has("code")) sy.welcome = true;
    return q.has("code");
  }
  function hdrWire() {
    document.getElementById("syncBtn")?.addEventListener("click", () => hdrOpen("sync"));
    document.getElementById("guideBtn")?.addEventListener("click", () => gdOpen());
    document.addEventListener("keydown", hdrKeys, true);
    document.addEventListener("keydown", fdKeys, true);
    document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-fd-open]"); if (b) { e.preventDefault(); fdToggle(e.detail === 0 || !!(root.matchMedia && root.matchMedia("(pointer: fine)").matches)); } });
    root.addEventListener("offline", () => { if (sy.user) sySet("offline"); });
    if (FL && FL.subscribe) FL.subscribe(() => { applyFlagsNow(); hdrPaint(); }); // admin check, preview master / flag toggles: same button pip + dialog as the X page
  }

  // /papers is public: nothing waits for the session. A stored session (or a login redirect coming back) only starts the cross-device sync of the marks.
  async function verify(codeBack) {
    let hasSession = false;
    try { hasSession = !!localStorage.getItem(SB_AUTH_KEY); } catch (e) { hasSession = false; }
    if (!hasSession && !codeBack) { if (FL) FL.setAdmin(false); return; } // signed out: drop a stale admin hint from an earlier session
    ahHold = true; // auto-hide waits for the session and its first sync
    try {
      const c = await ensureClient(); // detectSessionInUrl exchanges the login code
      const { data } = await c.auth.getSession();
      if (codeBack) { // the one-time code is spent: drop it from the address bar
        const u = new URLSearchParams(location.search);
        if (u.has("code")) { u.delete("code"); history.replaceState(history.state, "", location.pathname + (u.toString() ? "?" + u : "") + location.hash); }
      }
      const user = data && data.session && data.session.user;
      if (user) onSession(user);
      else ahRelease(); // the stored session is gone: nothing to merge, run auto-hide on the local marks
    } catch (e) { /* offline: the marks stay local */ }
  }

  // ----- "?" guide: hand-drawn boxes, arrows and notes laid over the live controls. Same look as the home page's guide (the .gd-* classes come from /app.css) -----
  const gd = { open: false, mobile: false, step: 0, steps: [], root: null, prevFocus: null, raf: 0, fresh: false, fonts: {}, listening: false };
  const gdRect = (el) => { const r = el && el.getBoundingClientRect(); return r && r.width >= 10 && r.height >= 10 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; };
  // what to annotate; every target is measured live and skipped when it is not on screen (the carousel-only controls vanish in the list view)
  function gdSpecs(mobile) {
    const G = CH().gd, one = (sel) => document.querySelector(sel);
    const evEl = () => { // the first evidence pill that is really visible inside the poster
      const post = psCur(), sc = document.getElementById("psScroll"); if (!post || !sc) return null;
      const s = sc.getBoundingClientRect();
      return [...post.querySelectorAll(".ps-evb")].find((b) => { const r = b.getBoundingClientRect(); return r.width >= 10 && r.top >= s.top + 2 && r.bottom <= s.bottom - 2 && r.left >= s.left && r.right <= s.right; }) || null;
    };
    const mk2 = (key, boxes, note, o) => Object.assign({ key, boxes: boxes.filter((b) => b.rect), note }, o);
    const bx = (el, col, pad) => ({ rect: el instanceof Element ? gdRect(el) : el, col, pad: pad == null ? 7 : pad });
    const chipsR = () => { const cs = [...document.querySelectorAll(".pp-chips .pp-chip")].map(gdRect).filter(Boolean); return cs.length ? gdUnion(cs) : null; }; // the chips themselves, not the row they sit in
    const dockOn = !!sdEl && !sdEl.hidden;
    const sd = (sel) => (dockOn ? one(sel) : null);
    const findEl = () => [sd("#ppSDock .dk-find"), one("#ppRowFind")].find((el) => el && gdRect(el)) || null; // the dock button, or the countdown-row pill on phones
    const s = {
      sw: mk2("sw", [bx(one("#brandSw"), "y", 8)], G.sw, { sides: ["below", "right"], mw: 330 }),
      chips: mk2("chips", [bx(chipsR(), "p", 6)], G.chips, { sides: ["below", "above"], mw: 400 }),
      dockTabs: mk2("dockTabs", [bx(sd("#ppSDock .pp-sd-tabs"), "y", 6)], G.dockTabs, { sides: mobile ? ["above"] : ["right", "above"], mw: 300 }),
      dockFlt: mk2("dockFlt", [bx(sd("#ppSDock .pp-sd-panel"), "p", 6)], G.dockFlt, { sides: mobile ? ["above"] : ["right", "above"], mw: 320 }),
      dock: mk2("dock", [bx(sd("#ppSDock .pp-sd-tabs"), "y", 6), bx(sd("#ppSDock .pp-sd-panel"), "p", 6)], G.dock, { sides: ["above"], mw: 360 }),
      acts: mk2("acts", [bx(one("#psAct"), "m", 5), bx(one("#psShare"), "y", 5)], mobile ? G.acts : G.actsD, { sides: ["below", "left", "above"], mw: 360 }),
      ev: mk2("ev", [bx(evEl(), "p", 5)], G.ev, { sides: ["below", "above", "right", "left"], mw: 320 }),
      nav: mk2("nav", [bx(one("#psDock"), "y", 6)], G.nav, { sides: ["left", "above"], mw: 320 }),
      find: mk2("find", [bx(findEl(), "m", 6)], G.find, { sides: mobile ? ["above", "below"] : ["right", "above"], mw: 320 }),
      sync: mk2("sync", [bx(one("#syncBtn"), "m", 6)], G.sync, { sides: ["below", "left"], mw: 380 }),
    };
    // (on a wide screen the dock callouts go first: their side of the rail is the tightest spot, the rest have room above / below)
    const order = mobile ? ["sw", "chips", "acts", "ev", "nav", "dock", "find", "sync"] : ["dockTabs", "dockFlt", "find", "sw", "chips", "acts", "ev", "nav", "sync"];
    return order.map((k) => s[k]).filter((x) => x.boxes.length);
  }
  function gdFonts() {
    const fam = LANG === "ko" ? "Gaegu" : "Caveat";
    if (gd.fonts[fam]) return gd.fonts[fam];
    const link = document.createElement("link");
    link.rel = "stylesheet"; link.href = "https://fonts.googleapis.com/css2?family=" + fam + ":wght@700&display=swap";
    const css = new Promise((res) => { link.onload = res; link.onerror = res; });
    document.head.appendChild(link);
    const cap = (p, ms) => Promise.race([p, new Promise((res) => setTimeout(res, ms))]);
    const G = CH().gd;
    gd.fonts[fam] = cap(css.then(() => (document.fonts ? document.fonts.load("700 26px " + fam, Object.values(G).join(" ")) : null)).catch(() => {}), 2500);
    return gd.fonts[fam];
  }
  async function gdOpen() {
    if (gd.open) return;
    try { localStorage.setItem("openpick-guide-seen", "1"); } catch (e) { /* ignore */ } // site-wide: the guide auto-opens at most once across Built, News, Papers and All
    gd.open = true; // holds the walkthrough (and releases the screen wake lock) while the fonts load
    setTimeout(wakeSync, 0);
    gd.prevFocus = document.activeElement;
    if (hd.sync.open) hdrClose("sync");
    closeShare(); if (sheet) closeSheet(true);
    const mn = document.getElementById("brandSwMenu"); if (mn && !mn.hidden) document.getElementById("brandSwBtn")?.click();
    root.scrollTo(0, 0);
    await gdFonts();
    if (!gd.open) return;
    const G = CH().gd, el = document.createElement("div");
    el.className = "gd"; el.id = "gd"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", G.title); el.lang = LANG;
    el.innerHTML = '<svg class="gd-svg" aria-hidden="true"></svg><div class="gd-layer"></div><div class="gd-bar"><button type="button" class="gd-skip">' + esc(G.done) + '</button><span class="gd-dots" aria-hidden="true"></span><button type="button" class="gd-next gd-done"></button></div>';
    document.body.appendChild(el);
    document.documentElement.classList.add("gd-lock");
    gd.root = el; gd.step = 0; gd.fresh = true; Back.open("guide", gdClose);
    el.addEventListener("click", (e) => {
      if (e.target.closest(".gd-skip")) return gdClose();
      if (gd.mobile) gdStep(1); else gdClose();
    });
    if (!gd.listening) {
      gd.listening = true;
      root.addEventListener("resize", gdSoon);
      root.addEventListener("scroll", gdSoon, { passive: true });
      document.addEventListener("keydown", gdKey, true);
      if (document.fonts) document.fonts.addEventListener("loadingdone", gdSoon);
    }
    gdLayout();
    requestAnimationFrame(() => el.classList.add("on"));
    const f = el.querySelector(gd.mobile ? ".gd-next" : ".gd-done"); if (f) f.focus({ preventScroll: true });
  }
  function gdClose() {
    if (!gd.open) return;
    gd.open = false; Back.closed("guide");
    const el = gd.root; gd.root = null;
    document.documentElement.classList.remove("gd-lock");
    if (el) { el.classList.remove("on"); setTimeout(() => el.remove(), 220); }
    setTimeout(wakeSync, 0); // the walkthrough picks the block up again and the screen may stay awake
    const back = gd.prevFocus && document.contains(gd.prevFocus) && gd.prevFocus !== document.body ? gd.prevFocus : document.getElementById("guideBtn");
    if (back && back.focus) back.focus({ preventScroll: true });
  }
  function gdKey(e) {
    if (!gd.open) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); gdClose(); return; }
    if (e.key === "Tab") {
      if (!gd.root) return;
      const bs = [...gd.root.querySelectorAll("button")].filter((b) => b.offsetParent !== null);
      if (!bs.length) return;
      const i = bs.indexOf(document.activeElement);
      e.preventDefault(); e.stopPropagation();
      bs[(i + (e.shiftKey ? bs.length - 1 : 1)) % bs.length].focus({ preventScroll: true });
      return;
    }
    if (gd.mobile && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); e.stopPropagation(); gdStep(e.key === "ArrowRight" ? 1 : -1); return; }
    if (!e.metaKey && !e.ctrlKey && !e.altKey) e.stopPropagation(); // the poster behind (arrows, 1-4, P ...) stays put while the guide is open
  }
  function gdSoon() { if (gd.open && !gd.raf) gd.raf = requestAnimationFrame(() => { gd.raf = 0; gdLayout(); }); }
  function gdStep(d) {
    const i = gd.step + d;
    if (i >= gd.steps.length) return gdClose();
    if (i < 0) return;
    gd.step = i; gd.fresh = true;
    gdLayout();
  }
  function gdLayout() {
    const el = gd.root; if (!el) return;
    const W = el.clientWidth, H = el.clientHeight, M = 10, mobile = W <= 700;
    if (mobile !== gd.mobile || !gd.steps.length) { gd.mobile = mobile; gd.step = 0; gd.fresh = true; }
    el.classList.toggle("mob", mobile);
    const G = CH().gd, all = gdSpecs(mobile);
    gd.steps = mobile ? all : [0];
    let specs = all;
    if (mobile) { if (gd.step >= all.length) gd.step = Math.max(0, all.length - 1); specs = all.length ? [all[gd.step]] : []; }
    const anim = gd.fresh; gd.fresh = false;
    const vis = (r) => { const iw = Math.max(0, Math.min(r.x + r.w, W) - Math.max(r.x, 0)), ih = Math.max(0, Math.min(r.y + r.h, H) - Math.max(r.y, 0)); return iw * ih >= r.w * r.h * 0.9; };
    specs = specs.map((sp) => Object.assign({}, sp, { boxes: sp.boxes.filter((b) => vis(b.rect)) })).filter((sp) => sp.boxes.length);
    // the button bar: on a phone it moves to the top whenever the step points at something near the bottom edge (the dock, the navigator)
    const bar = el.querySelector(".gd-bar"), dots = el.querySelector(".gd-dots"), next = el.querySelector(".gd-next"), skip = el.querySelector(".gd-skip");
    const last = !mobile || gd.step >= gd.steps.length - 1;
    next.textContent = last ? G.done : G.next; next.classList.toggle("gd-done", last); skip.hidden = last;
    dots.innerHTML = mobile ? gd.steps.map((_, i) => '<i class="' + (i === gd.step ? "on" : "") + '"></i>').join("") : "";
    const u0 = specs[0] && gdUnion(specs[0].boxes.map((b) => b.rect));
    bar.classList.toggle("top", !!(mobile && u0 && u0.y + u0.h > H - 96));
    const layer = el.querySelector(".gd-layer");
    layer.innerHTML = "";
    const bb = bar.getBoundingClientRect(), barR = bb.width ? { x: bb.left, y: bb.top, w: bb.width, h: bb.height } : null;
    const meas = document.createElement("div");
    meas.className = "gd-note gd-meas"; layer.appendChild(meas);
    const measure = (text, maxW) => { meas.textContent = text; meas.style.maxWidth = maxW + "px"; return { w: meas.offsetWidth, h: meas.offsetHeight }; };
    const { notes, holes } = gdPlace(specs, { W, H, M, mobile, placed: barR ? [gdPad(barR, 6)] : [], barH: barR ? barR.h : 0, measure });
    meas.remove();
    // draw
    const svg = el.querySelector(".gd-svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    const rr = (r, rad) => "M" + gdF1(r.x + rad) + " " + gdF1(r.y) + "h" + gdF1(r.w - 2 * rad) + "a" + rad + " " + rad + " 0 0 1 " + rad + " " + rad + "v" + gdF1(r.h - 2 * rad) + "a" + rad + " " + rad + " 0 0 1 -" + rad + " " + rad + "h-" + gdF1(r.w - 2 * rad) + "a" + rad + " " + rad + " 0 0 1 -" + rad + " -" + rad + "v-" + gdF1(r.h - 2 * rad) + "a" + rad + " " + rad + " 0 0 1 " + rad + " -" + rad + "z";
    let dim = "M0 0H" + W + "V" + H + "H0z";
    holes.forEach((h) => { dim += rr(gdPad(h, -1), Math.min(16, h.h / 2, h.w / 2)); });
    let g = '<path class="gd-dim" fill-rule="evenodd" d="' + dim + '"/>';
    const dl = (i) => 'style="--d:' + (anim ? .12 * i : 0).toFixed(2) + 's"';
    const cls = anim ? "gd-ink gd-draw" : "gd-ink";
    const clampv = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    let n = 0;
    notes.forEach((nt) => {
      nt.sp.boxes.forEach((b, bi) => {
        const pr = gdPad(b.rect, b.pad);
        gdRoughBox(pr, 101 + nt.si * 17 + bi * 5).forEach((d, k) => { g += '<path class="' + cls + '" pathLength="1" d="' + d + '" stroke="' + GD_COL[b.col] + '" ' + (k ? 'stroke-width="2" opacity=".55"' : 'stroke-width="3.6"') + " " + dl(n++) + "/>"; });
      });
      // arrow from the note to the nearest box
      const nr = nt.nr, nc = { x: nr.x + nr.w / 2, y: nr.y + nr.h / 2 };
      const tgt = nt.sp.boxes.map((b) => gdPad(b.rect, b.pad)).sort((a, b) => Math.hypot(a.x + a.w / 2 - nc.x, a.y + a.h / 2 - nc.y) - Math.hypot(b.x + b.w / 2 - nc.x, b.y + b.h / 2 - nc.y))[0];
      const tip0 = { x: clampv(nc.x, tgt.x, tgt.x + tgt.w), y: clampv(nc.y, tgt.y, tgt.y + tgt.h) };
      if (nt.side !== "far" && !(tip0.x === nc.x && tip0.y === nc.y)) {
        const from = { x: clampv(tip0.x, nr.x, nr.x + nr.w), y: clampv(tip0.y, nr.y, nr.y + nr.h) };
        const dx = tip0.x - from.x, dy = tip0.y - from.y, len = Math.hypot(dx, dy);
        if (len > 22) {
          const ux = dx / len, uy = dy / len;
          g += '<path class="' + cls + '" pathLength="1" d="' + gdRoughArrow({ x: from.x + ux * 8, y: from.y + uy * 8 }, { x: tip0.x - ux * 8, y: tip0.y - uy * 8 }, 300 + nt.si * 13) + '" stroke="' + GD_COL[nt.sp.boxes[0].col] + '" stroke-width="3.2" ' + dl(n++) + "/>";
        }
      }
    });
    svg.innerHTML = g;
    notes.forEach((nt) => {
      const d = document.createElement("div");
      d.className = "gd-note" + (anim ? " gd-pop" : "");
      d.dataset.c = nt.sp.boxes[0].col; d.dataset.k = nt.sp.key; d.textContent = nt.sp.note;
      d.style.maxWidth = Math.ceil(nt.nr.w - 18) + 3 + "px"; // minus the note padding, plus slack so a fractional text width never wraps
      d.style.left = gdF1(nt.nr.x) + "px"; d.style.top = gdF1(nt.nr.y) + "px";
      d.style.setProperty("--rot", ((nt.si % 3) - 1) * 1.6 + "deg");
      d.style.setProperty("--d", (anim ? .12 * (n++) : 0).toFixed(2) + "s");
      layer.appendChild(d);
    });
  }

  // ----- chrome: language toggle -----
  function moveLangPill() {
    const bar = document.getElementById("langToggle"); if (!bar) return;
    const on = bar.querySelector("button.on"), pill = bar.querySelector(".lang-ind");
    if (!on || !pill) return;
    const br = bar.getBoundingClientRect(), orr = on.getBoundingClientRect();
    pill.style.width = `${orr.width}px`;
    pill.style.transform = `translateX(${orr.left - br.left - bar.clientLeft}px)`;
  }
  function applyLang() {
    const hh = document.getElementById("heroH1"); if (hh) hh.innerHTML = LANG === "en" ? 'Only agentic AI papers, <span class="grad">five a day at most</span>' : '에이전트 AI 논문만, <span class="grad">하루 최대 5편</span>';
    document.documentElement.lang = LANG;
    document.body.dataset.lang = LANG;
    document.querySelectorAll("#langToggle button[data-lang]").forEach((b) => { const on = b.dataset.lang === LANG; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
    requestAnimationFrame(moveLangPill);
    hdrPaint(); applyFlagsNow(); renderNextUpd(); renderDataNote(); fdEntries(); if (fd.open) fdRender();
  }
  function setLang(l) {
    if (l !== "ko" && l !== "en") return;
    LANG = l; try { localStorage.setItem(LANG_KEY, l); } catch (e) { /* ignore */ }
    applyLang(); render();
    // poster evidence modal: re-open it in the new language, on the same card
    if (ovl && ovl.poster && ovl.lang !== LANG) {
      const pe = ovl.poster, cur = deck ? deck.cur : 0, back = ovl.back;
      openPosterEvidence(pe.n, back && document.contains(back) ? back : document.querySelector(`.ps-evb[data-s="${pe.n}"]`));
      if (cur && deck) deckTo(cur);
    }
  }
  function wire() {
    const view = $view();
    view.addEventListener("click", (e) => {
      // shared reading list: a card opens its poster inside the list (the #list= link stays in the address bar)
      const hit = st.list && e.target.closest("a.pp-hit");
      if (hit) { e.preventDefault(); const id = decodeURIComponent((hit.getAttribute("href") || "").replace(/^#car=/, "")), i = cur().findIndex((q) => q.id === id); if (i >= 0) { st.view = "car"; st.ci = i; st.ps = 0; render(); } return; }
      const el = e.target.closest("[data-pp]"); if (!el || !view.contains(el)) return;
      const a = el.dataset.pp;
      if (a === "sort") setSort(el.dataset.v);
      else if (a === "grp") { if (el.disabled) return; st.grp = el.dataset.v === "all" ? "" : el.dataset.v; st.keep.clear(); st.ci = 0; st.ps = 0; render(); }
      else if (a === "retry") { st.err = ""; load(); render(); }
      else if (a === "mark") { e.preventDefault(); e.stopPropagation(); markPaper(el.dataset.id, el.dataset.k, el); }
      else if (a === "default") { st.grp = ""; setFilter([]); }
      else if (a === "flt") { setFilter(el.dataset.v ? [el.dataset.v] : []); }
      else if (a === "ucopy") { copyList(el.dataset.v, el); }
      else if (a === "lsave") { saveAllShared(el); }
      else if (a === "lexit") { exitList(); }
      else if (a === "view") setView(el.dataset.v);
      else if (a === "cstep") { step(+el.dataset.d); }
      else if (a === "psstep") { const k = +el.dataset.s; psGo(k && k === st.ps && !wk.run ? 0 : k); psDockOpen(false); psDockPop(); }
      else if (a === "pswalk") { walkToggle(); psDockOpen(false); }
      else if (a === "psdock") { psDockOpen(!dkOpen); }
      else if (a === "psev") { e.stopPropagation(); openPosterEvidence(+el.dataset.s, el); }
      else if (a === "pspaper") { psPaper(+el.dataset.d); }
      else if (a === "psshare") { psShare(); }
      else if (a === "psjump") { psJump(+el.dataset.i); }
      else if (a === "psjumpopen") { openSheet(el); }
      else if (a === "cmedia") { setMedia(el.dataset.v === "concept" ? "concept" : "fig1"); }
      else if (a === "czoom") { if (performance.now() - car.swipedAt < 400) return; const p = centerP(); if (p) openZoom(p, el.dataset.m === "concept" ? "concept" : "fig1", el); }
      else if (a === "zoom") { const p = centerP(); if (p) openZoom(p, el.dataset.z, el); }
    });
    wireCar(view);
    // Controls Round 6: one-hand outer left/right edge tap on the Papers carousel stage
    if (window.OPSwipe && window.OPSwipe.bindEdgeTap) window.OPSwipe.bindEdgeTap(view, {
      stage: () => document.querySelector("#psScroll") || document.querySelector(".ps-poster"),
      blocked: () => st.view !== "car" || !document.querySelector(".ps-poster") || posterList().length < 2 || !!(shareMenu || sheet || ovl || fd.open || gd.open || hd.sync.open || dkOpen) || !!document.querySelector(".mk-root:not([hidden]), #brandSwMenu:not([hidden])"),
      swiped: () => performance.now() - car.swipedAt < 400,
      step: (d) => psPaper(d)
    });
    // Controls Round 2: horizontal two-finger trackpad swipe moves exactly one paper (shared swipe.js)
    if (window.OPSwipe && window.OPSwipe.bindWheel) window.OPSwipe.bindWheel({
      blocked: () => st.view !== "car" || !!(shareMenu || sheet || ovl || fd.open || gd.open || hd.sync.open) || !!document.querySelector("#gd, #syncModal:not([hidden]), .mk-root:not([hidden]), #brandSwMenu:not([hidden])") || posterList().length < 2,
      step: (d) => psPaper(d)
    });
    // Controls Round 3 & 4: j/k move papers, l like, s save, x hide, z/u undo active toast. The poster is already the full paper, so o / Enter do nothing here.
    if (window.OPSwipe && window.OPSwipe.bindKeys) window.OPSwipe.bindKeys({
      ctx: () => {
        const free = !(shareMenu || sheet || ovl || fd.open || gd.open || hd.sync.open || dkOpen) && !document.querySelector(".mk-root:not([hidden]), #brandSwMenu:not([hidden])");
        return { active: free && st.view === "car" && !!document.querySelector(".ps-poster"), canUndo: free && !!(toastEl && !toastEl.hidden && toastUndo) };
      },
      run: (a) => {
        if (a === "undo") { if (toastUndo) { const f = toastUndo; hideToast(); f(); } return; }
        if (a === "next") return psPaper(1);
        if (a === "prev") return psPaper(-1);
        if (a === "open") return;
        const id = curPosterId(); if (!id) return;
        markPaper(id, a, document.querySelector('#psAct .pp-act[data-k="' + a + '"]'));
      }
    });
    // poster: tapping a section spotlights it, tapping the spotlighted one again goes back to the overview (links and buttons keep their own action)
    view.addEventListener("click", (e) => {
      const sec = e.target.closest && e.target.closest(".ps-sec"); if (!sec || e.target.closest("a, button")) return;
      if (performance.now() - car.swipedAt < 400) return;
      const k = +sec.dataset.psSec, g = walkBlocks(sec), bi = Math.max(0, g.findIndex((els) => els.some((x) => x.contains(e.target))));
      // tap a section or one of its blocks: the spotlight jumps there (and the walkthrough carries on from it); tapping the lit block of a paused poster clears it
      if (!wk.run && k === st.ps && bi === wk.b) psGo(0); else psGo(k, bi);
    });
    view.addEventListener("click", (e) => {
      if (e.target.closest("#dkStage") && performance.now() - car.swipedAt < 400) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    // Back from a poster opened out of the list (list card -> #car=<id>) returns to the list entry, whose URL has no hash: show the list again
    root.addEventListener("hashchange", () => { closeOverlay(true, true); legacyPaperHash(); if (!(location.hash || "").slice(1) && st.view === "car" && document.querySelector(".ps-poster")) st.view = "list"; render(); });
    document.getElementById("langToggle")?.addEventListener("click", (e) => { const b = e.target.closest("button[data-lang]"); if (b) setLang(b.dataset.lang); });
    document.addEventListener("keydown", (e) => {
      if (fd.open) return; // the finder owns the keyboard (Esc / Tab in fdKeys); the poster behind never moves
      if (shareMenu) { // the share sheet owns the keyboard: Esc closes, Tab stays inside, Left/Right close it and change paper
        const f = [...shareMenu.el.querySelectorAll("button, a[href]")];
        if (e.key === "Escape") { e.preventDefault(); closeShare(true); }
        else if (e.key === "Tab") { if (f.length) { const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); } }
        else if (e.key === "ArrowDown" || e.key === "ArrowUp") { const i = f.indexOf(document.activeElement); if (f.length) { e.preventDefault(); f[mod(i + (e.key === "ArrowDown" ? 1 : -1), f.length)].focus(); } }
        else { closeShare(); if (e.key === "ArrowLeft" || e.key === "ArrowRight") return void psPaper(e.key === "ArrowLeft" ? -1 : 1); }
        return; }
      if (sheet) { // the jump sheet owns the keyboard: Esc closes it; arrows and digits never reach the poster behind it
        if (e.key === "Escape") { e.preventDefault(); closeSheet(); }
        else if (e.key === "Tab") { const f = [...sheet.el.querySelectorAll("button")]; if (f.length) { const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); } }
        else if (e.key === "ArrowDown" || e.key === "ArrowUp") { const f = [...sheet.el.querySelectorAll(".ps-sit")], i = f.indexOf(document.activeElement); if (f.length) { e.preventDefault(); f[mod(i + (e.key === "ArrowDown" ? 1 : -1), f.length)].focus(); } }
        return;
      }
      if (ovl) {
        const zm = ovl.el.querySelector(".pp-fzoom");
        if (e.key === "Escape") { e.preventDefault(); if (zm) { zm.remove(); return; } closeOverlay(); return; }
        if (!zm && deck && deck.n > 1 && ovl.el.contains(deck.el) && !e.target.closest("a, input, textarea, select")) {
          if (e.key === "ArrowRight" || (e.key === " " && !e.target.closest("button"))) { e.preventDefault(); deckGo(1); }
          else if (e.key === "ArrowLeft") { e.preventDefault(); deckGo(-1); }
        }
        return;
      }
      if (e.key === "Escape" && dkOpen) { e.preventDefault(); psDockOpen(false, true); return; }
      if (e.target.closest("input, textarea, select")) return;
      if (st.view === "car" && document.querySelector(".ps-poster")) {
        if (e.altKey || e.metaKey || e.ctrlKey) return;
        if (e.key === "ArrowLeft") { e.preventDefault(); psPaper(-1); }
        else if (e.key === "ArrowRight") { e.preventDefault(); psPaper(1); }
        else if (/^[1-4]$/.test(e.key)) { e.preventDefault(); psGo(+e.key); }
        else if (e.key === "0" || (e.key === "Escape" && st.ps)) { e.preventDefault(); psGo(0); }
        else if ((e.key === "p" || e.key === "P") && !e.target.closest("a, button")) { e.preventDefault(); walkToggle(); }
        else if (walkUserGesture({ type: "keydown", key: e.key, inControl: !!e.target.closest("a, button, [role=menu]") })) walkUser();
        return;
      }
      if (st.view === "car" && car.el) {
        if (e.altKey || e.metaKey || e.ctrlKey) return;
        if (e.key === "ArrowLeft") step(-1); else if (e.key === "ArrowRight") step(1);
        return;
      }
    });
    view.addEventListener("scroll", (e) => { if (e.target && e.target.id === "psScroll") psSpyLater(); }, true);
    // walkthrough vs. the reader: only real gestures pause it (our own smooth scrolls fire none of these)
    view.addEventListener("wheel", (e) => { if (e.target.closest && e.target.closest("#psScroll") && walkUserGesture({ type: "wheel", deltaX: e.deltaX, deltaY: e.deltaY })) walkUser(); }, { passive: true, capture: true });
    let wkT0 = null;
    view.addEventListener("touchstart", (e) => { const t = e.touches[0]; wkT0 = e.touches.length === 1 && e.target.closest && e.target.closest("#psScroll") ? { x: t.clientX, y: t.clientY, done: false } : null; }, { passive: true, capture: true });
    view.addEventListener("touchmove", (e) => { const t = e.touches[0]; if (!wkT0 || wkT0.done || !t) return; if (walkUserGesture({ type: "touchmove", dx: t.clientX - wkT0.x, dy: t.clientY - wkT0.y })) { wkT0.done = true; walkUser(); } }, { passive: true, capture: true });
    view.addEventListener("pointerdown", (e) => { const box = e.target; if (!box || box.id !== "psScroll" || e.pointerType !== "mouse") return; const r = box.getBoundingClientRect(); if (walkUserGesture({ type: "pointerdown", onScrollbar: e.clientX > r.left + box.clientWidth })) walkUser(); }, true);
    document.addEventListener("pointerdown", (e) => { wl.onGesture(); if (dkOpen && !(e.target.closest && e.target.closest("#psDock"))) psDockOpen(false); }, { capture: true, passive: true });
    document.addEventListener("keydown", () => wl.onGesture(), { capture: true, passive: true });
    document.addEventListener("visibilitychange", () => { wl.onVisibility(); wakeSync(); });
    document.addEventListener("visibilitychange", () => { if (!wk.run) return; if (document.hidden) { walkClear(); const p = psCur(); if (p && p.dataset.walk) p.dataset.walk = "hold"; } else if (psCur()) walkArm(400); });
    view.addEventListener("scrollend", (e) => { if (e.target && e.target.id === "psScroll") { spyHold = 0; psSpy(); } }, true);
    root.addEventListener("resize", () => { moveLangPill(); dockLayout(); fitCar(); dockTop(); });
    root.addEventListener("scroll", dockTop, { passive: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { fitCar(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveLangPill);
  }
  // NB-623: while the carousel is shown the URL follows the poster (#car=<id>), so a reload would reopen that poster.
  // A reload (browser refresh, pull-down refresh, update reload) drops that hash and starts again at #1. A freshly opened
  // share link (/papers/p/<id>/ -> #car=<id>) or copied #car= link is a "navigate", not a reload, and still opens its poster;
  // Back / Forward keep the URL. #list= shared reading lists are left alone (they already start at their first paper).
  function dropPosterHashOnReload() {
    let reload = false;
    try { const n = root.performance && performance.getEntriesByType && performance.getEntriesByType("navigation")[0]; reload = n && n.type ? n.type === "reload" : !!(performance.navigation && performance.navigation.type === 1); } catch (e) { reload = false; }
    if (reload && /^#(car|paper|p)=/.test(location.hash || "")) {
      try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) { /* ignore */ }
      st.view = "car"; st.ci = 0; st.ps = 0; // the poster was on screen: stay in the carousel, at #1
    }
  }
  function start() {
    dropPosterHashOnReload();
    if (FL) FL.init();
    applyLang();
    wire();
    hdrWire();
    initNextUpd();
    const codeBack = authReturn(); // before the first render: it puts the #hash back
    Back.seed(/^#(car|paper|p)=/); // a shared poster link gets the bare list behind it, so Back returns to the list
    loadShareManifest();
    render();
    verify(codeBack);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  return core;
});
