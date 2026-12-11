/* open-pick · /papers (preview flag "papers"): agentic AI research papers from Hugging Face Daily Papers, arXiv and X.
   The page checks the signed-in session with the server (public.is_admin) and the "papers" preview flag; only then does it
   download papers.jsonl. Everyone else gets a short "coming soon" note and no paper data.
   Data: papers/papers.jsonl in the HF dataset chansung/open-pick-media (one paper per line; schema in the collector runbook).
   Deep link: /papers/#paper=<arXiv id> opens a paper's detail. Pure helpers (parse/sort/filter) are exported for node tests. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.OPPapers = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  const DATA_URL = "https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/papers/papers.jsonl";
  const DAY = 86400000;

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
  // filter groups shown as chips; each maps to one or more stored subtags
  const GROUPS = [
    { k: "benchmark", tags: ["benchmark", "evaluation"], ko: "벤치마크", en: "Benchmarks" },
    { k: "coding", tags: ["coding-agent"], ko: "코딩 에이전트", en: "Coding agents" },
    { k: "computer", tags: ["computer-use", "gui-agent", "web-agent", "mobile-agent"], ko: "컴퓨터·웹 사용", en: "Computer & web use" },
    { k: "rl", tags: ["rl", "training", "training-env", "deployment"], ko: "강화학습·학습", en: "RL & training" },
    { k: "safety", tags: ["safety"], ko: "안전", en: "Safety" },
    { k: "memory", tags: ["memory", "long-horizon"], ko: "메모리·장기 작업", en: "Memory & long horizon" },
    { k: "multi", tags: ["multi-agent"], ko: "멀티 에이전트", en: "Multi-agent" },
    { k: "harness", tags: ["harness", "efficiency"], ko: "하네스·효율", en: "Harness & efficiency" },
    { k: "research", tags: ["research-agent", "deep-research", "science-agent", "self-improvement"], ko: "연구·딥리서치", en: "Research agents" },
    { k: "tools", tags: ["tool-use", "skills"], ko: "도구·스킬", en: "Tools & skills" },
  ];
  function matchGroup(p, k) {
    if (!k) return true;
    const g = GROUPS.find((x) => x.k === k);
    return !!g && p.subtags.some((t) => g.tags.includes(t));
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
  const tagLabel = (t, lang) => (TAG[t] ? TAG[t][lang === "en" ? 1 : 0] : t);
  const core = { parseJSONL, sortPapers, trendScore, matchGroup, groupCounts, GROUPS, tagLabel, DATA_URL };
  if (!root || !root.document) return core; // node: helpers only

  // ---------- page ----------
  const LANG_KEY = "openpick-x-lang";
  const SB_URL = "https://mbubqlrthckqmqmulpfr.supabase.co";
  const SB_KEY = "sb_publishable_jBC_t5VhX4nm-__C1LXF_w_W9Hb2Ifv"; // public publishable key (same as the home page)
  const SB_LIB = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js";
  const SB_SRI = "sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV";
  const SB_AUTH_KEY = "sb-mbubqlrthckqmqmulpfr-auth-token";
  const Flags = root.Flags;
  const I = {
    ko: {
      doc: "논문 · open-pick", home: "홈",
      eyebrow: "PAPERS · AGENTIC AI", title: "에이전틱 AI 논문", tag: "프리뷰",
      sub: (n, d) => `Hugging Face Daily Papers, arXiv, X에서 모은 에이전트 연구 ${n}편${d ? ` · ${d} 업데이트` : ""}`,
      trending: "트렌딩", newest: "최신", all: "전체", sortLabel: "정렬", fltLabel: "주제",
      loading: "논문을 불러오는 중…", err: "논문 목록을 못 불러왔어.", retry: "다시 시도", none: "이 주제의 논문이 아직 없어.",
      authors: (a, n) => (n > a.length ? `${a.join(", ")} 외 ${n - a.length}명` : a.join(", ")),
      hf: "HF 추천", xl: "X 좋아요", code: "코드", back: "목록으로", summary: "한눈에 보기",
      kp: "핵심 포인트", abs: "초록 (원문)", links: "링크", xposts: "X에서 나온 이야기", noX: "아직 눈에 띄는 X 글이 없어.",
      hfOrg: "HF 조직", published: "arXiv 공개", openX: "X에서 보기", fromHF: "HF Daily", fromX: "X 발굴",
      pdf: "PDF", arxiv: "arXiv", hfPage: "Hugging Face", project: "프로젝트", note: "요약은 초록만 보고 썼어. 숫자는 초록에 있는 것만 옮겼어.",
      more: "펼치기", less: "접기", prevP: "이전 논문", nextP: "다음 논문",
      soonT: "준비 중이야", soonP: "에이전틱 AI 연구 논문을 모아 보는 페이지를 만들고 있어. 다 되면 여기서 열게.", soonBtn: "open-pick 홈으로",
      soonAdmin: "관리자 계정이야. 홈의 동기화 창 > 프리뷰 기능에서 마스터 스위치와 ‘논문 페이지’를 켜면 보여.",
    },
    en: {
      doc: "Papers · open-pick", home: "Home",
      eyebrow: "PAPERS · AGENTIC AI", title: "Agentic AI papers", tag: "Preview",
      sub: (n, d) => `${n} agent research papers from Hugging Face Daily Papers, arXiv and X${d ? ` · updated ${d}` : ""}`,
      trending: "Trending", newest: "Newest", all: "All", sortLabel: "Sort", fltLabel: "Topic",
      loading: "Loading papers…", err: "Couldn't load the papers.", retry: "Try again", none: "No papers on this topic yet.",
      authors: (a, n) => (n > a.length ? `${a.join(", ")} +${n - a.length} more` : a.join(", ")),
      hf: "HF upvotes", xl: "X likes", code: "Code", back: "Back to list", summary: "In short",
      kp: "Key points", abs: "Abstract (original)", links: "Links", xposts: "What people said on X", noX: "No notable X posts yet.",
      hfOrg: "HF org", published: "On arXiv", openX: "View on X", fromHF: "HF Daily", fromX: "Found on X",
      pdf: "PDF", arxiv: "arXiv", hfPage: "Hugging Face", project: "Project", note: "Summaries are written from the abstract only; numbers are copied from it.",
      more: "Show", less: "Hide", prevP: "Previous paper", nextP: "Next paper",
      soonT: "Coming soon", soonP: "We're building a page that collects agentic AI research papers. It will open here when it's ready.", soonBtn: "Back to open-pick",
      soonAdmin: "You're an admin. Turn on the master switch and “Papers page” under Sync > Preview features on the home page to see it.",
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
  const fmtN = (n) => (n >= 10000 ? (n / 1000).toFixed(0) + "k" : n >= 1000 ? (n / 1000).toFixed(1) + "k" : String(n));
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
    chev: svg('<path d="M9.5 5.5L16 12l-6.5 6.5"/>'),
  };
  // gate: "wait" (checking the session), "open" (admin + flag), "soon" (everyone else)
  const st = { gate: "wait", rows: null, err: "", loading: false, sort: "trend", grp: "", absOpen: false, meta: null, lastDetail: "", listScroll: 0, fromList: false };
  const $view = () => document.getElementById("view");

  function load() {
    if (st.gate !== "open" || st.rows || st.loading) return;
    st.loading = true; st.err = "";
    fetch(DATA_URL, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
      .then((t) => { st.rows = parseJSONL(t); st.meta = st.rows.reduce((m, r) => (r.collected_at > m ? r.collected_at : m), ""); })
      .catch((e) => { st.err = String((e && e.message) || e); })
      .finally(() => { st.loading = false; render(); });
  }
  const openId = () => { const m = (location.hash || "").match(/^#paper=([\w.\-]+)/); return m ? decodeURIComponent(m[1]) : ""; };
  const cur = () => (st.rows ? sortPapers(st.rows.filter((p) => matchGroup(p, st.grp)), st.sort === "new" ? "new" : "trend") : []);

  function headHTML(n, sub) {
    const t = T(); const d = st.meta ? fmtDate(st.meta.slice(0, 10)) : "";
    return `<header class="pp-head"><p class="eyebrow">${esc(t.eyebrow)}</p>
      <h1>${esc(t.title)} <span class="pp-tag">${IC.flask}${esc(t.tag)}</span></h1>
      <p class="pp-sub">${esc(sub || t.sub(n, d))}</p></header>`;
  }
  function controlsHTML(all) {
    const t = T(), c = groupCounts(all);
    const sort = `<div class="seg pp-sort" role="group" aria-label="${esc(t.sortLabel)}">${[["trend", t.trending], ["new", t.newest]].map(([k, l]) => `<button type="button" data-pp="sort" data-v="${k}" class="${st.sort === k ? "on" : ""}" aria-pressed="${st.sort === k}">${esc(l)}</button>`).join("")}</div>`;
    const chips = [`<button type="button" class="pp-chip ${!st.grp ? "on" : ""}" data-pp="grp" data-v="" aria-pressed="${!st.grp}">${esc(t.all)}<b>${all.length}</b></button>`]
      .concat(GROUPS.filter((g) => c[g.k]).map((g) => `<button type="button" class="pp-chip ${st.grp === g.k ? "on" : ""}" data-pp="grp" data-v="${g.k}" aria-pressed="${st.grp === g.k}">${esc(g[LANG])}<b>${c[g.k]}</b></button>`));
    return `<div class="pp-ctl">${sort}<div class="pp-chips" role="group" aria-label="${esc(t.fltLabel)}">${chips.join("")}</div></div>`;
  }
  function statsHTML(p, big) {
    const t = T();
    const xl = p.x_posts.reduce((s, x) => s + (x.likes || 0), 0);
    return `<div class="pp-stats${big ? " big" : ""}">
      ${p.hf_upvotes ? `<span class="pp-st hf" title="${esc(t.hf)}">${IC.up}<b>${fmtN(p.hf_upvotes)}</b><small>${esc(t.hf)}</small></span>` : ""}
      ${xl ? `<span class="pp-st xl" title="${esc(t.xl)}">${IC.heart}<b>${fmtN(xl)}</b><small>${esc(t.xl)}</small></span>` : ""}
      ${p.links && p.links.code ? `<span class="pp-st cd">${IC.code}<small>${esc(t.code)}</small></span>` : ""}
    </div>`;
  }
  function byline(p) {
    const t = T();
    const a = esc(t.authors(p.authors.slice(0, 3), p.author_count || p.authors.length));
    const aff = (p.affiliations || [])[0];
    return `<p class="pp-by"><span>${a}</span>${aff ? `<span class="pp-aff">${esc(aff)}${(p.affiliations || []).length > 1 ? ` +${p.affiliations.length - 1}` : ""}</span>` : ""}</p>`;
  }
  function cardHTML(p) {
    const tags = p.subtags.slice(0, 3).map((x) => `<span class="pp-t">${esc(tagLabel(x, LANG))}</span>`).join("");
    return `<article class="pp-card glass"><a class="pp-hit" href="#paper=${encodeURIComponent(p.id)}" aria-label="${esc(p.title)}"></a>
      <div class="pp-top"><time>${esc(fmtDate(p.published))}</time><span class="pp-tags">${tags}</span></div>
      <h2 class="pp-title">${esc(p.title)}</h2>
      ${byline(p)}
      <p class="pp-sum">${esc((p.summary || {})[LANG] || "")}</p>
      ${statsHTML(p)}
    </article>`;
  }
  function listHTML() {
    const t = T();
    if (!st.rows) {
      if (st.err) return `${headHTML(0, " ")}<div class="pp-empty glass"><p>${esc(t.err)}</p><button type="button" class="pp-btn" data-pp="retry">${esc(t.retry)}</button></div>`;
      return `${headHTML(0, t.loading)}<div class="pp-grid">${'<div class="pp-card glass pp-skel"><i></i><i></i><i></i><i></i></div>'.repeat(4)}</div>`;
    }
    const list = cur();
    return `${headHTML(st.rows.length)}${controlsHTML(st.rows)}
      ${list.length ? `<div class="pp-grid">${list.map(cardHTML).join("")}</div>` : `<div class="pp-empty glass"><p>${esc(t.none)}</p></div>`}
      <p class="pp-note">${esc(t.note)}</p>`;
  }
  function linkBtn(href, label, icon) { const u = safeUrl(href); return u ? `<a class="pp-lk" href="${esc(u)}" target="_blank" rel="noopener">${icon}${esc(label)}</a>` : ""; }
  function xpostHTML(x) {
    const t = T(); const u = safeUrl(x.url);
    return `<li class="pp-x"><div class="pp-xh"><b>${esc(x.author || x.handle)}</b><span>@${esc(x.handle)}</span>${x.created_at ? `<time>${esc(fmtDate(x.created_at.slice(0, 10)))}</time>` : ""}</div>
      <p>${esc(String(x.text || "").replace(/^[\s\-–—_]+/, "").replace(/\n\s*\n+/g, "\n").trim())}</p>
      <div class="pp-xf"><span>${IC.heart}${fmtN(x.likes || 0)}</span><span>${IC.rp}${fmtN(x.reposts || 0)}</span>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t.openX)}${IC.ext}</a>` : ""}</div></li>`;
  }
  function detailHTML(p) {
    const t = T();
    const list = cur(); const i = list.findIndex((x) => x.id === p.id);
    const prev = i > 0 ? list[i - 1] : null, next = i >= 0 && i < list.length - 1 ? list[i + 1] : null;
    const tags = p.subtags.map((x) => `<span class="pp-t">${esc(tagLabel(x, LANG))}</span>`).join("");
    const kp = ((p.key_points || {})[LANG] || []).map((k) => `<li>${esc(k)}</li>`).join("");
    const lk = p.links || {};
    const links = [linkBtn(lk.arxiv, t.arxiv, IC.doc), linkBtn(lk.pdf, t.pdf, IC.doc), linkBtn(lk.hf, t.hfPage, IC.up), linkBtn(lk.code, t.code, IC.code), linkBtn(lk.project, t.project, IC.ext)].join("");
    const affs = (p.affiliations || []).join(" · ");
    const src = (p.sources || []).map((s) => `<span class="pp-src pp-src-${esc(s)}">${esc(s === "hf" ? t.fromHF : t.fromX)}</span>`).join("");
    const arrow = (q, lab, ic) => (q ? `<a href="#paper=${encodeURIComponent(q.id)}" data-pp="step" data-dir="${ic === IC.back ? "prev" : "next"}" aria-label="${esc(lab)}" title="${esc(lab)}" class="pp-arr">${ic}</a>` : `<span class="pp-arr off" aria-hidden="true">${ic}</span>`);
    return `<div class="pp-detail">
      <nav class="pp-dnav"><a class="pp-back" href="./" data-pp="back">${IC.back}${esc(t.back)}</a>
        <span class="pp-pn">${arrow(prev, t.prevP, IC.back)}${arrow(next, t.nextP, IC.chev)}</span></nav>
      <article class="pp-art glass">
        <div class="pp-top"><time>${esc(t.published)} ${esc(fmtDate(p.published))}</time>${src}<span class="pp-id">arXiv ${esc(p.id)}</span></div>
        <h1 class="pp-dtitle">${esc(p.title)}</h1>
        <p class="pp-by big"><span>${esc(t.authors(p.authors, p.author_count || p.authors.length))}</span>${affs ? `<span class="pp-aff">${esc(affs)}${p.affiliation_source === "hf_org" ? ` <small>(${esc(t.hfOrg)})</small>` : ""}</span>` : ""}</p>
        <div class="pp-tags wrap">${tags}</div>
        ${statsHTML(p, true)}
        <section class="pp-sec"><h2>${esc(t.summary)}</h2><p class="pp-lead">${esc((p.summary || {})[LANG] || "")}</p></section>
        ${kp ? `<section class="pp-sec"><h2>${esc(t.kp)}</h2><ol class="pp-kp">${kp}</ol></section>` : ""}
        ${links ? `<section class="pp-sec"><h2>${esc(t.links)}</h2><div class="pp-lks">${links}</div></section>` : ""}
        <section class="pp-sec"><button type="button" class="pp-abs-t" data-pp="abs" aria-expanded="${st.absOpen}"><span class="pp-abs-h">${esc(t.abs)}</span><span class="pp-abs-b">${esc(st.absOpen ? t.less : t.more)}</span></button>
          ${st.absOpen ? `<p class="pp-abs" lang="en">${esc(p.abstract)}</p>` : ""}</section>
        <section class="pp-sec"><h2>${esc(t.xposts)} ${p.x_posts.length ? `<b class="pp-cnt">${p.x_posts.length}</b>` : ""}</h2>
          ${p.x_posts.length ? `<ul class="pp-xs">${p.x_posts.map(xpostHTML).join("")}</ul>` : `<p class="muted">${esc(t.noX)}</p>`}</section>
      </article></div>`;
  }
  function soonHTML() {
    const t = T();
    const admin = Flags && Flags.isAdmin();
    return `<section class="pp-soon glass" role="status">
      <div class="pp-soon-ic" aria-hidden="true">${IC.doc}</div>
      <p class="eyebrow">OPEN-PICK · PAPERS</p>
      <h1>${esc(t.soonT)}</h1>
      <p class="pp-soon-p">${esc(t.soonP)}</p>
      ${admin ? `<p class="pp-soon-a">${esc(t.soonAdmin)}</p>` : ""}
      <a class="pp-btn" href="/">${IC.back}${esc(t.soonBtn)}</a>
    </section>`;
  }
  function render() {
    const view = $view(); if (!view) return;
    document.body.dataset.gate = st.gate;
    if (st.gate === "wait") { view.innerHTML = `<div class="pp-view"><div class="pp-gate-wait" aria-hidden="true"><i></i><i></i><i></i></div></div>`; return; }
    if (st.gate === "soon") { view.innerHTML = `<div class="pp-view pp-view-soon">${soonHTML()}</div>`; return; }
    load();
    const id = openId();
    const p = id && st.rows ? st.rows.find((r) => r.id === id) : null;
    const changed = id !== st.lastDetail;
    if (changed) st.absOpen = false;
    view.innerHTML = `<div class="pp-view">${p ? detailHTML(p) : listHTML()}</div>`;
    if (changed && (p || !id)) {
      if (p) root.scrollTo(0, 0);
      else if (st.lastDetail) root.scrollTo(0, st.listScroll || 0);
      st.lastDetail = p ? id : "";
    }
    if (p) document.title = `${p.title} · open-pick`;
    else document.title = T().doc;
  }
  function setGate(g) { if (st.gate === g) return; st.gate = g; render(); }
  function decide() { setGate(Flags && Flags.on("papers") ? "open" : "soon"); }

  // ----- session check: the same Supabase session as the home page, asked fresh from the server -----
  function loadLib() {
    if (root.supabase && root.supabase.createClient) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = SB_LIB; s.integrity = SB_SRI; s.crossOrigin = "anonymous"; s.async = true;
      s.onload = () => res(); s.onerror = () => rej(new Error("lib"));
      document.head.appendChild(s);
    });
  }
  async function verify() {
    let hasSession = false;
    try { hasSession = !!localStorage.getItem(SB_AUTH_KEY); } catch (e) { hasSession = false; }
    if (!hasSession) { Flags.setAdmin(false); return decide(); }
    try {
      await loadLib();
      const c = root.supabase.createClient(SB_URL, SB_KEY, { auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
      const { data } = await c.auth.getSession();
      const user = data && data.session && data.session.user;
      if (!user) { Flags.setAdmin(false); return decide(); }
      const r = await c.rpc("is_admin");
      if (!r.error) Flags.setAdmin(r.data === true, user.id); // unreachable: keep this browser's cached answer, like the home page
    } catch (e) { /* offline: the cached answer stays */ }
    decide();
  }

  // ----- chrome: language toggle, home link -----
  function moveLangPill() {
    const bar = document.getElementById("langToggle"); if (!bar) return;
    const on = bar.querySelector("button.on"), pill = bar.querySelector(".lang-ind");
    if (!on || !pill) return;
    const br = bar.getBoundingClientRect(), orr = on.getBoundingClientRect();
    pill.style.width = `${orr.width}px`;
    pill.style.transform = `translateX(${orr.left - br.left - bar.clientLeft}px)`;
  }
  function applyLang() {
    document.documentElement.lang = LANG;
    document.body.dataset.lang = LANG;
    document.querySelectorAll("#langToggle button[data-lang]").forEach((b) => { const on = b.dataset.lang === LANG; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
    const h = document.querySelector("#ppHome span"); if (h) h.textContent = T().home;
    requestAnimationFrame(moveLangPill);
  }
  function setLang(l) {
    if (l !== "ko" && l !== "en") return;
    LANG = l; try { localStorage.setItem(LANG_KEY, l); } catch (e) { /* ignore */ }
    applyLang(); render();
  }
  function wire() {
    const view = $view();
    view.addEventListener("click", (e) => {
      const el = e.target.closest("[data-pp]"); if (!el || !view.contains(el)) return;
      const a = el.dataset.pp;
      if (a === "sort") { st.sort = el.dataset.v; render(); }
      else if (a === "grp") { st.grp = el.dataset.v; render(); }
      else if (a === "retry") { st.err = ""; load(); render(); }
      else if (a === "abs") { st.absOpen = !st.absOpen; render(); }
      else if (a === "back") {
        e.preventDefault();
        if (st.fromList) history.back();
        else { history.replaceState(null, "", location.pathname + location.search); render(); }
      } else if (a === "step") { // prev/next replace the entry, so Back still returns to the list
        e.preventDefault(); history.replaceState(history.state, "", el.getAttribute("href")); render();
      }
    });
    // leaving the list for a paper: remember the scroll and that Back can return to it
    view.addEventListener("click", (e) => {
      const a = e.target.closest("a.pp-hit"); if (!a) return;
      st.listScroll = root.scrollY; st.fromList = true;
    }, true);
    root.addEventListener("hashchange", () => { if (!openId()) st.fromList = false; render(); });
    document.getElementById("langToggle")?.addEventListener("click", (e) => { const b = e.target.closest("button[data-lang]"); if (b) setLang(b.dataset.lang); });
    document.addEventListener("keydown", (e) => {
      if (!openId() || e.target.closest("input, textarea, select")) return;
      if (e.key === "Escape") document.querySelector(".pp-back")?.click();
      else if (e.key === "ArrowLeft") document.querySelector('.pp-pn a[data-dir="prev"]')?.click();
      else if (e.key === "ArrowRight") document.querySelector('.pp-pn a[data-dir="next"]')?.click();
    });
    root.addEventListener("resize", moveLangPill);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveLangPill);
  }
  function start() {
    if (!Flags) { st.gate = "soon"; applyLang(); render(); return; }
    Flags.init();
    applyLang();
    wire();
    // a quiet placeholder until the server answers; no paper data is fetched before it says admin + flag on
    render();
    Flags.subscribe(decide);
    verify();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  return core;
});
