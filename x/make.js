/* open-pick X · "Make it yourself" (따라 만들기) + search and browse by tool.
   Reads the per-post `tools`, `make`, `prompt`, `difficulty` fields (schema in the HF dataset card).
   app.js exposes window.OPApp and calls OPMake.cardTools / detailHTML / sideTools / onRender / isOpen.
   Deep links: #tools (browse), #tool=<key>, #q=<text>, #tool=<key>&q=<text>. */
(() => {
  "use strict";
  const I = {
    ko: {
      make: "따라 만들기", steps: "만든 과정", tools: "쓴 도구", unknownLead: "공개 안 된 부분",
      prompt: "공개된 프롬프트", promptEx: "README 예시 프롬프트", copy: "복사", copied: "복사됨", copyFail: "복사 못 했어",
      promptSrc: "프롬프트 출처", more: "전체 보기", less: "접기", links: "링크", sources: "참고한 곳",
      srcPost: "원글", srcReply: "작성자 답글", srcReadme: "README", srcArticle: "X 아티클",
      diff: { easy: "쉬움", medium: "보통", hard: "어려움" }, diffTitle: "따라 하기 난이도",
      types: { model: "모델", app: "앱", library: "라이브러리", service: "서비스" },
      typesPl: { model: "모델", app: "앱", library: "라이브러리·스킬", service: "서비스" },
      kinds: { repo: "저장소", demo: "데모", writeup: "글", video: "영상", model: "모델", dataset: "데이터셋", docs: "사이트", thread: "X 글", other: "링크" },
      find: "검색", findLong: "검색 · 도구별", findTitle: "검색과 도구별 모아보기",
      ph: "제목, 설명, 작성자, 도구로 찾기", close: "닫기", clear: "지우기",
      byTool: "도구별", byToolSub: (n) => `도구 ${n}개 · 눌러서 그 도구로 만든 글 보기`,
      results: (n) => `${n}개`, noRes: "맞는 글이 없어", noResSub: "다른 말로 찾거나 도구 목록에서 골라 봐",
      postsWith: (t) => `${t}로 만든 글`, official: "공식 사이트", removeTool: "도구 해제",
      matchTools: "맞는 도구", posts: "글",
      fltOn: (labs, n, all) => `${labs} 필터 적용 중 · ${all}개 중 ${n}개`, fltAll: "필터 무시하고 모두 보기", fltBack: "필터 다시 적용",
      fltIgnored: "필터를 끄고 전체를 보는 중",
      hiddenOut: (n) => `숨긴 글 ${n}개는 뺐어`,
      fl: { unseen: "안 본 것", liked: "관심", saved: "저장", hidden: "숨김" },
      moreTools: (n) => `+${n}`, toolChipTitle: (t) => `${t}로 만든 글 모아보기`,
      kbd: "/ 키로 바로 열기", by: "by",
    },
    en: {
      make: "Make it yourself", steps: "How it was made", tools: "Tools", unknownLead: "Not shared",
      prompt: "Shared prompt", promptEx: "Example prompt from the README", copy: "Copy", copied: "Copied", copyFail: "Couldn't copy",
      promptSrc: "Prompt source", more: "Show all", less: "Show less", links: "Links", sources: "Sources",
      srcPost: "Original post", srcReply: "Author's reply", srcReadme: "README", srcArticle: "X article",
      diff: { easy: "Easy", medium: "Medium", hard: "Hard" }, diffTitle: "How hard it is to follow",
      types: { model: "Model", app: "App", library: "Library", service: "Service" },
      typesPl: { model: "Models", app: "Apps", library: "Libraries & skills", service: "Services" },
      kinds: { repo: "Repo", demo: "Demo", writeup: "Writeup", video: "Video", model: "Model", dataset: "Dataset", docs: "Site", thread: "X post", other: "Link" },
      find: "Search", findLong: "Search · By tool", findTitle: "Search and browse by tool",
      ph: "Search titles, summaries, authors, tools", close: "Close", clear: "Clear",
      byTool: "By tool", byToolSub: (n) => `${n} tools · tap one to see what people made with it`,
      results: (n) => `${n} ${n === 1 ? "post" : "posts"}`, noRes: "Nothing matches", noResSub: "Try other words, or pick a tool from the list",
      postsWith: (t) => `Made with ${t}`, official: "Official site", removeTool: "Clear tool",
      matchTools: "Matching tools", posts: "Posts",
      fltOn: (labs, n, all) => `${labs} filter on · ${n} of ${all}`, fltAll: "Ignore filter, show all", fltBack: "Apply filter again",
      fltIgnored: "Filter off, showing everything",
      hiddenOut: (n) => `${n} hidden ${n === 1 ? "post" : "posts"} left out`,
      fl: { unseen: "Unseen", liked: "Liked", saved: "Saved", hidden: "Hidden" },
      moreTools: (n) => `+${n}`, toolChipTitle: (t) => `See posts made with ${t}`,
      kbd: "Press / to open", by: "by",
    },
  };
  const A = () => window.OPApp || null;
  const lang = () => (A() && A().lang === "en" ? "en" : "ko");
  const T = () => I[lang()];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const posts = () => (A() ? A().posts : []) || [];
  const S = () => (A() ? A().S : { liked: {}, saved: {}, hidden: {}, flt: [] });

  // ---------- icons ----------
  const sv = (d, cls) => `<svg class="${cls || "mk-ic"}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IC = {
    model: sv('<path d="M12 3l7.5 4.3v8.4L12 20l-7.5-4.3V7.3z"/><path d="M12 12l7.5-4.7M12 12v8M12 12L4.5 7.3"/>'),
    app: sv('<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M3.5 9h17M7 6.8h.01M9.6 6.8h.01"/>'),
    library: sv('<path d="M8.5 7l-4.5 5 4.5 5M15.5 7l4.5 5-4.5 5"/>'),
    service: sv('<path d="M7 18.5h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.1 9.1 4.75 4.75 0 0 0 7 18.5z"/>'),
    search: sv('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/>'),
    x: sv('<path d="M6 6l12 12M18 6L6 18"/>'),
    copy: sv('<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>'),
    check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    ext: sv('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
    info: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.8h.01"/>'),
    heart: sv('<path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.6 4.5 7.1 4.5c2 0 3.5 1.1 4.9 2.9 1.4-1.8 2.9-2.9 4.9-2.9 3.5 0 5.7 3.5 4.4 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"/>'),
    bookmark: sv('<path d="M6.5 3.5h11a1 1 0 0 1 1 1v16l-6.5-4.2-6.5 4.2v-16a1 1 0 0 1 1-1z"/>'),
    eyeoff: sv('<path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 8.5 4.5 9.5 6-.5.8-1.6 2.3-3.2 3.6M6.3 7.7C4.4 9 3.1 10.9 2.5 12c1 1.5 4.5 6 9.5 6 1.5 0 2.9-.4 4.1-1"/>'),
    kinds: {
      repo: sv('<path d="M6 4.5h10.5a1 1 0 0 1 1 1V19l-2.5-1.6L12.5 19V4.5"/><path d="M6 4.5A1.5 1.5 0 0 0 4.5 6v12A1.5 1.5 0 0 0 6 19.5h6.5"/>'),
      demo: sv('<path d="M8 5.5v13l11-6.5z"/>'),
      writeup: sv('<path d="M6.5 3.5h7l4 4v13h-11z"/><path d="M13.5 3.5v4h4M9 12h6M9 15.5h6"/>'),
      video: sv('<rect x="3.5" y="6" width="12.5" height="12" rx="2.5"/><path d="M16 10.5l4.5-2.5v8L16 13.5"/>'),
      model: sv('<path d="M12 3l7.5 4.3v8.4L12 20l-7.5-4.3V7.3z"/><path d="M12 12l7.5-4.7M12 12v8M12 12L4.5 7.3"/>'),
      dataset: sv('<ellipse cx="12" cy="6.5" rx="7" ry="3"/><path d="M5 6.5v11c0 1.7 3.1 3 7 3s7-1.3 7-3v-11M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>'),
      docs: sv('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.3 2.3 3.4 5.1 3.4 8.5s-1.1 6.2-3.4 8.5c-2.3-2.3-3.4-5.1-3.4-8.5S9.7 5.8 12 3.5z"/>'),
      thread: sv('<path d="M5 5l14 14M19 5L5 19"/>'),
      other: sv('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
    },
  };
  const TYPES = ["model", "app", "library", "service"];

  // ---------- tools ----------
  const toolsOf = (p) => (Array.isArray(p && p.tools) ? p.tools.filter((t) => t && t.key && t.name) : []);
  let TIDX = null, TIDX_N = -1;
  function toolIndex() {
    const ps = posts();
    if (TIDX && TIDX_N === ps.length) return TIDX;
    const m = new Map();
    for (const p of ps) for (const t of toolsOf(p)) {
      let e = m.get(t.key);
      if (!e) m.set(t.key, (e = { key: t.key, name: t.name, type: t.type, url: t.url || "", ids: [], versions: new Set() }));
      if (!e.url && t.url) e.url = t.url;
      if (t.version) e.versions.add(t.version);
      if (!e.ids.includes(p.id)) e.ids.push(p.id);
    }
    TIDX = m; TIDX_N = ps.length;
    return m;
  }
  const tName = (t) => t.name + (t.version ? " " + t.version : "");
  function chip(t, cls) {
    const ty = TYPES.includes(t.type) ? t.type : "app";
    return `<button type="button" class="mk-chip t-${ty} ${cls || ""}" data-mk-tool="${esc(t.key)}" title="${esc(T().toolChipTitle(t.name))}">${IC[ty]}<span class="mk-cn">${esc(t.name)}</span>${t.version ? `<span class="mk-cv">${esc(t.version)}</span>` : ""}</button>`;
  }

  // carousel card: one compact row (the row hides itself in app.js's fitCarouselText when space is short)
  function cardTools(p, max) {
    const ts = toolsOf(p);
    if (!ts.length) return "";
    const n = max || 4;
    return ts.slice(0, n).map((t) => chip(t, "mk-sm")).join("") + (ts.length > n ? `<button type="button" class="mk-chip mk-sm more" data-mk-detail="${esc(p.id)}">${esc(T().moreTools(ts.length - n))}</button>` : "");
  }
  function sideTools(p) {
    const ts = toolsOf(p);
    return ts.length ? `<div class="mk-tools mk-side">${ts.map((t) => chip(t)).join("")}</div>` : "";
  }

  // ---------- detail: the "make it yourself" section ----------
  const codeify = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
  function srcLabel(u, p) {
    const t = T();
    try {
      const url = new URL(u), host = url.hostname.replace(/^www\./, "");
      if (host === "x.com" || host === "twitter.com") {
        const m = url.pathname.match(/^\/([^/]+)\/status\/(\d+)/);
        if (m && m[2] === p.id) return t.srcPost;
        if (m && m[1].toLowerCase() === String(p.author_handle || "").toLowerCase()) return t.srcReply;
        return "X";
      }
      if (host === "github.com") return t.srcReadme + " · " + url.pathname.split("/").filter(Boolean).slice(0, 2).join("/");
      return host;
    } catch (e) { return u; }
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
  const hostOf = (u) => linkHost(u); // Round 14: twitter.com reads as x.com
  // Round 14: which links the 따라 만들기 section shows, after dropping repeats, plus the canonical keys it shows,
  // so the sections below it (오픈 모델 / 오픈소스 프로젝트, 관련 링크) can skip the same destination.
  function detailLinks(p) {
    const m = p && p.make && typeof p.make === "object" ? p.make : null;
    const ts = toolsOf(p);
    const L0 = lang();
    const steps = m ? (L0 === "en" ? m.steps_en : m.steps_ko) || m.steps_ko || [] : [];
    const pr = p && p.prompt && p.prompt.text ? p.prompt : null;
    const rawLinks = m && Array.isArray(m.links) ? m.links.filter((l) => l && l.url) : [];
    const rawSrcs = m && Array.isArray(m.sources) ? m.sources.filter(Boolean) : [];
    const shown = !!(ts.length || steps.length || pr || rawLinks.length); // same condition detailHTML uses to render
    const links = dedupeLinks(rawLinks);
    const keys = new Set();
    if (shown) {
      for (const l of links) keys.add(canonLink(l.url));
      if (pr && pr.source_url) keys.add(canonLink(pr.source_url));
    }
    const linkKeys = new Set(links.map((l) => canonLink(l.url)));
    const srcSeen = new Set();
    const prKey = pr && pr.source_url ? canonLink(pr.source_url) : "";
    const sources = rawSrcs.filter((u) => { const k = canonLink(u); if (linkKeys.has(k) || srcSeen.has(k) || (prKey && k === prKey)) return false; srcSeen.add(k); return true; });
    if (shown) for (const k of srcSeen) keys.add(k);
    return { shown, links, sources, keys };
  }
  function diffHTML(d) {
    if (!d || !I.ko.diff[d]) return "";
    const lv = { easy: 1, medium: 2, hard: 3 }[d];
    return `<span class="mk-diff d-${d}" title="${esc(T().diffTitle)}"><i class="${lv >= 1 ? "on" : ""}"></i><i class="${lv >= 2 ? "on" : ""}"></i><i class="${lv >= 3 ? "on" : ""}"></i><span>${esc(T().diff[d])}</span></span>`;
  }
  function detailHTML(p) {
    const t = T(), L = lang();
    const m = p.make && typeof p.make === "object" ? p.make : null;
    const ts = toolsOf(p);
    const steps = m ? (L === "en" ? m.steps_en : m.steps_ko) || m.steps_ko || [] : [];
    const unknown = m ? (L === "en" ? m.unknown_en : m.unknown_ko) || "" : "";
    const pr = p.prompt && p.prompt.text ? p.prompt : null;
    const plan = detailLinks(p);
    const links = plan.links;
    const srcs = plan.sources;
    if (!ts.length && !steps.length && !pr && !links.length) return "";
    const toolsH = ts.length ? `<div class="mk-block"><h4 class="mk-h">${esc(t.tools)}</h4><div class="mk-tools">${ts.map((x) => chip(x)).join("")}</div></div>` : "";
    const stepsH = steps.length ? `<div class="mk-block"><h4 class="mk-h">${esc(t.steps)}</h4><ol class="mk-steps">${steps.map((s, i) => `<li><span class="mk-n" aria-hidden="true">${i + 1}</span><p>${codeify(s)}</p></li>`).join("")}</ol>${unknown ? `<p class="mk-unknown">${IC.info}<span><b>${esc(t.unknownLead)}</b> ${esc(unknown)}</span></p>` : ""}</div>` : "";
    const long = pr && pr.text.length > 420;
    const prH = pr ? `<div class="mk-prompt ${long ? "is-long" : ""}" data-mk-prompt>
        <div class="mk-ph"><span class="mk-pl">${IC.kinds.writeup}${esc(pr.kind === "example" ? t.promptEx : t.prompt)}</span>
          <button type="button" class="mk-copy" data-mk-copy="${esc(p.id)}" aria-live="polite">${IC.copy}<span>${esc(t.copy)}</span></button></div>
        <pre class="mk-pre" lang="${esc(pr.lang || "en")}">${esc(pr.text)}</pre>
        <div class="mk-pf">${long ? `<button type="button" class="mk-more" data-mk-expand>${esc(t.more)}</button>` : "<span></span>"}${pr.source_url && !plan.links.some((l) => canonLink(l.url) === canonLink(pr.source_url)) ? `<a class="mk-psrc" href="${esc(pr.source_url)}" target="_blank" rel="noopener">${esc(t.promptSrc)} · ${esc(srcLabel(pr.source_url, p))}${IC.ext}</a>` : ""}</div>
      </div>` : "";
    const linksH = links.length ? `<div class="mk-block"><h4 class="mk-h">${esc(t.links)}</h4><div class="mk-links">${links.map((l) => {
      const k = IC.kinds[l.kind] ? l.kind : "other";
      return `<a class="mk-link k-${k}" href="${esc(l.url)}" target="_blank" rel="noopener"><span class="mk-li">${IC.kinds[k]}</span><span class="mk-lt"><b>${esc(xChipLabel(l.url, (L === "en" ? l.label_en : l.label_ko) || l.label_en || "", L === "en" ? "Related X post" : "관련 X 글") || hostOf(l.url))}</b><span>${esc(t.kinds[k])} · ${esc(hostOf(l.url))}</span></span>${IC.ext}</a>`;
    }).join("")}</div></div>` : "";
    const srcH = srcs.length ? `<p class="mk-src"><span>${esc(t.sources)}</span>${srcs.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(srcLabel(u, p))}</a>`).join("")}</p>` : "";
    return `<section class="mag-sec mk-make" aria-labelledby="mkH-${esc(p.id)}">
      <div class="mk-mhead"><h3 class="sec-label" id="mkH-${esc(p.id)}">${esc(t.make)}</h3>${diffHTML(p.difficulty)}</div>
      <div class="mk-card">${toolsH}${stepsH}</div>
      ${prH}${linksH}${srcH}
    </section>`;
  }

  // ---------- search ----------
  const norm = (s) => String(s || "").normalize("NFKC").toLowerCase();
  function hayOf(p) {
    if (p.__mkHay && p.__mkHayN === (p.tools || []).length) return p.__mkHay;
    const ts = toolsOf(p);
    const h = {
      title: norm([p.title_ko, p.title_en].join(" \n ")),
      tools: norm(ts.map((t) => [t.name, t.key, t.version, (t.name + " " + (t.version || ""))].join(" ")).join(" \n ") + " \n " + (p.stack || []).join(" \n ")),
      author: norm([p.author_handle, "@" + p.author_handle, p.author_name].join(" ")),
      gist: norm([p.gist_ko, p.gist_en, p.category].join(" \n ")),
      body: norm([p.why_ko, p.why_en, p.said_ko, p.said_en, ...(p.make ? [...(p.make.steps_ko || []), ...(p.make.steps_en || [])] : [])].join(" \n ")),
    };
    for (const k of Object.keys(h)) h[k + "NS"] = h[k].replace(/\s+/g, "");
    Object.defineProperty(p, "__mkHay", { value: h, configurable: true, writable: true });
    Object.defineProperty(p, "__mkHayN", { value: (p.tools || []).length, configurable: true, writable: true });
    return h;
  }
  const W = { title: 10, tools: 8, author: 7, gist: 4, body: 1 };
  function score(p, toks) {
    if (!toks.length) return 1;
    const h = hayOf(p);
    let total = 0;
    for (const tk of toks) {
      const ns = tk.replace(/\s+/g, "");
      let best = 0;
      for (const k of Object.keys(W)) if (h[k].includes(tk) || (ns && h[k + "NS"].includes(ns))) best = Math.max(best, W[k]);
      if (!best) return 0;
      total += best;
    }
    return total;
  }
  const tokens = (q) => norm(q).split(/\s+/).map((s) => s.replace(/^@/, "")).filter(Boolean);
  function hl(text, toks) {
    const s = String(text || "");
    if (!toks.length) return esc(s);
    const low = s.toLowerCase(), marks = [];
    for (const tk of toks) { let i = low.indexOf(tk); if (i >= 0) marks.push([i, i + tk.length]); }
    marks.sort((a, b) => a[0] - b[0]);
    let out = "", at = 0;
    for (const [a, b] of marks) { if (a < at) continue; out += esc(s.slice(at, a)) + "<mark>" + esc(s.slice(a, b)) + "</mark>"; at = b; }
    return out + esc(s.slice(at));
  }

  // ---------- overlay state ----------
  const st = { open: false, tool: "", q: "", ignoreFlt: false, scroll: 0, root: null, typing: 0 };
  function parseHash() {
    const h = decodeURIComponent((location.hash || "").replace(/^#/, ""));
    if (h === "tools") return { tool: "", q: "" };
    if (!/^(tool|q)=/.test(h)) return null;
    const o = { tool: "", q: "" };
    for (const part of (location.hash || "").replace(/^#/, "").split("&")) {
      const i = part.indexOf("="); if (i < 0) continue;
      const k = part.slice(0, i), v = decodeURIComponent(part.slice(i + 1).replace(/\+/g, " "));
      if (k === "tool") o.tool = v.toLowerCase().replace(/[^a-z0-9-]/g, "");
      else if (k === "q") o.q = v;
    }
    return o;
  }
  const hashFor = (tool, q) => { const parts = []; if (tool) parts.push("tool=" + encodeURIComponent(tool)); if (q) parts.push("q=" + encodeURIComponent(q)); return parts.length ? "#" + parts.join("&") : "#tools"; };
  function go(tool, q, replace) {
    const h = hashFor(tool, q);
    if (location.hash === h) { st.tool = tool; st.q = q; render(); return; }
    if (replace) { history.replaceState(history.state, "", location.pathname + location.search + h); st.tool = tool; st.q = q; show(); render(); }
    else location.hash = h.slice(1);
  }
  function syncFromHash() {
    const o = parseHash();
    if (!o) { if (st.open) hide(); return; }
    const toolChanged = o.tool !== st.tool;
    st.tool = o.tool; st.q = o.q;
    if (toolChanged) st.scroll = 0;
    show();
    render();
  }
  function closeFind() {
    // came in through our own hash push: step back; otherwise drop the hash in place
    if (st.entered && history.length > 1) { st.entered = false; history.back(); return; }
    history.replaceState(history.state, "", location.pathname + location.search);
    hide();
    if (A()) A().rerender();
  }

  function ensureRoot() {
    if (st.root) return st.root;
    const r = document.createElement("div");
    r.className = "mk-root"; r.hidden = true;
    r.setAttribute("role", "dialog"); r.setAttribute("aria-modal", "true");
    r.innerHTML = `<div class="mk-scrim" data-mk-close></div><section class="mk-panel"><header class="mk-head"><label class="mk-sbox">${IC.search}<input type="search" class="mk-input" enterkeyhint="search" autocomplete="off" spellcheck="false"><button type="button" class="mk-clear" data-mk-clear hidden><span></span></button></label><button type="button" class="mk-close" data-mk-close>${IC.x}<span></span></button></header><div class="mk-body"></div></section>`;
    document.body.appendChild(r);
    const inp = r.querySelector(".mk-input");
    inp.addEventListener("input", () => {
      clearTimeout(st.typing);
      const v = inp.value;
      r.querySelector("[data-mk-clear]").hidden = !v;
      st.typing = setTimeout(() => go(st.tool, v.trim(), true), 140);
    });
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } });
    r.querySelector(".mk-body").addEventListener("scroll", (e) => { st.scroll = e.target.scrollTop; }, { passive: true });
    st.root = r;
    return r;
  }
  function show() {
    const r = ensureRoot();
    if (st.open) return;
    st.open = true; r.hidden = false;
    document.body.classList.add("mk-on");
    requestAnimationFrame(() => r.classList.add("in"));
  }
  function hide() {
    if (!st.open) return;
    st.open = false;
    const r = st.root;
    r.classList.remove("in");
    document.body.classList.remove("mk-on");
    r.hidden = true;
  }

  function visibleCtx() {
    const app = A(), s = S();
    const fOn = !!(app && app.fActive());
    const useF = fOn && !st.ignoreFlt;
    const ok = (p) => (useF ? app.fMatch(p) : !s.hidden[p.id] || (fOn && st.ignoreFlt));
    return { fOn, useF, ok };
  }
  function thumb(p) {
    const app = A();
    const v = app && app.visual ? app.visual(p) : null;
    if (!v) return `<span class="mk-th none">${esc((p.title_en || p.title_ko || "?").slice(0, 1))}</span>`;
    const src = v.kind === "image" ? v.src : v.poster;
    const fb = v.kind === "image" ? v.fb : v.pfb;
    return src ? `<span class="mk-th"><img loading="lazy" alt="" src="${esc(src)}" data-fb="${esc(fb || "")}">${v.kind === "video" ? `<i class="mk-play"></i>` : ""}</span>` : `<span class="mk-th none">▶</span>`;
  }
  function rowHTML(p, toks) {
    const s = S(), L = lang();
    const title = (L === "en" && p.title_en) || p.title_ko || p.gist_ko || "";
    const gist = (L === "en" && p.gist_en) || p.gist_ko || "";
    const ts = toolsOf(p);
    const sel = st.tool ? ts.filter((t) => t.key === st.tool) : [];
    const rest = ts.filter((t) => t.key !== st.tool);
    const shown = [...sel, ...rest].slice(0, 3);
    const marks = (s.liked[p.id] ? `<i class="mk-mk like" title="${esc(T().fl.liked)}">${IC.heart}</i>` : "") + (s.saved[p.id] ? `<i class="mk-mk save" title="${esc(T().fl.saved)}">${IC.bookmark}</i>` : "") + (s.hidden[p.id] ? `<i class="mk-mk hid" title="${esc(T().fl.hidden)}">${IC.eyeoff}</i>` : "");
    return `<li class="mk-row"><button type="button" class="mk-rowbtn" data-mk-detail="${esc(p.id)}">${thumb(p)}<span class="mk-rt"><b class="mk-title">${hl(title, toks)}</b><span class="mk-gist">${hl(gist, toks)}</span><span class="mk-meta"><span class="mk-who">@${hl(p.author_handle, toks)}</span>${marks}</span></span></button>${shown.length ? `<div class="mk-rtools">${shown.map((t) => chip(t, "mk-xs" + (t.key === st.tool ? " sel" : ""))).join("")}${ts.length > 3 ? `<span class="mk-plus w">+${ts.length - 3}</span>` : ""}${ts.length > 2 ? `<span class="mk-plus n">+${ts.length - 2}</span>` : ""}</div>` : ""}</li>`;
  }
  function toolTile(e, n) {
    const t = T();
    return `<button type="button" class="mk-tile t-${e.type} ${n ? "" : "zero"}" data-mk-tool="${esc(e.key)}"><span class="mk-ti">${IC[e.type] || IC.app}</span><span class="mk-tn">${esc(e.name)}</span><b class="mk-tc">${n}</b></button>`;
  }
  function render() {
    if (!st.open) return;
    const r = ensureRoot(), t = T(), app = A();
    r.setAttribute("aria-label", t.findTitle);
    const inp = r.querySelector(".mk-input");
    inp.placeholder = t.ph;
    if (document.activeElement !== inp && inp.value !== st.q) inp.value = st.q;
    r.querySelector("[data-mk-clear]").hidden = !inp.value;
    const clrB = r.querySelector("[data-mk-clear]"); clrB.setAttribute("aria-label", t.clear); if (clrB.firstElementChild && clrB.firstElementChild.textContent !== t.clear) clrB.firstElementChild.textContent = t.clear;
    const cb = r.querySelector(".mk-close"); cb.setAttribute("aria-label", t.close); cb.querySelector("span").textContent = t.close;
    const body = r.querySelector(".mk-body");
    if (!app) { body.innerHTML = ""; return; }
    const idx = toolIndex();
    const ctx = visibleCtx();
    const toks = tokens(st.q);
    const all = posts();
    const s = S();
    let html = "";
    // filter note (status filters from the dock apply here too)
    if (ctx.fOn) {
      const labs = (s.flt || []).map((k) => t.fl[k]).filter(Boolean).join(" · ");
      const base = all.filter((p) => (!st.tool || toolsOf(p).some((x) => x.key === st.tool)) && score(p, toks) > 0);
      const n = base.filter((p) => app.fMatch(p)).length;
      html += `<div class="mk-fnote ${st.ignoreFlt ? "off" : ""}"><span>${esc(st.ignoreFlt ? t.fltIgnored : t.fltOn(labs, n, base.length))}</span><button type="button" data-mk-flt>${esc(st.ignoreFlt ? t.fltBack : t.fltAll)}</button></div>`;
    }
    const sel = st.tool ? idx.get(st.tool) : null;
    if (st.tool && sel) {
      const vers = [...sel.versions].slice(0, 6);
      html += `<div class="mk-thero t-${sel.type}"><span class="mk-thi">${IC[sel.type] || IC.app}</span><div class="mk-tht"><span class="mk-tty">${esc(t.types[sel.type] || "")}</span><h2>${esc(sel.name)}</h2>${vers.length ? `<p class="mk-vers">${vers.map((v) => `<span>${esc(v)}</span>`).join("")}</p>` : ""}</div><div class="mk-tha">${sel.url ? `<a class="mk-btn" href="${esc(sel.url)}" target="_blank" rel="noopener">${esc(t.official)}${IC.ext}</a>` : ""}<button type="button" class="mk-btn ghost" data-mk-untool>${IC.x}${esc(t.removeTool)}</button></div></div>`;
    }
    if (st.tool || toks.length) {
      let list = all.filter((p) => (!st.tool || toolsOf(p).some((x) => x.key === st.tool)));
      const scored = list.map((p) => [p, score(p, toks)]).filter((x) => x[1] > 0);
      const hiddenOut = !ctx.fOn ? scored.filter(([p]) => s.hidden[p.id]).length : 0;
      const vis = scored.filter(([p]) => ctx.ok(p)).sort((a, b) => b[1] - a[1] || (b[0].score || 0) - (a[0].score || 0)).map((x) => x[0]);
      // tools matching the words (only while no tool is picked)
      let tm = "";
      if (!st.tool && toks.length) {
        const hits = [...idx.values()].filter((e) => toks.every((tk) => norm(e.name + " " + e.key + " " + [...e.versions].join(" ")).includes(tk) || norm(e.name).replace(/\s+/g, "").includes(tk.replace(/\s+/g, "")))).sort((a, b) => b.ids.length - a.ids.length).slice(0, 8);
        // Round 8: matching tools with no visible posts (0) are left out of the grid
        const shownHits = hits.map((e) => [e, e.ids.filter((id) => app.by[id] && ctx.ok(app.by[id])).length]).filter(([, c]) => c > 0);
        if (shownHits.length) tm = `<div class="mk-sec"><h3 class="mk-sh">${esc(t.matchTools)}</h3><div class="mk-tiles inline">${shownHits.map(([e, c]) => toolTile(e, c)).join("")}</div></div>`;
      }
      html += tm;
      html += `<div class="mk-sec"><h3 class="mk-sh">${esc(st.tool && sel ? t.postsWith(sel.name) : t.posts)} <span class="mk-count">${esc(t.results(vis.length))}</span>${hiddenOut ? `<span class="mk-hout">${esc(t.hiddenOut(hiddenOut))}</span>` : ""}</h3>`;
      html += vis.length ? `<ul class="mk-list">${vis.map((p) => rowHTML(p, toks)).join("")}</ul>` : `<div class="mk-empty">${IC.search}<b>${esc(t.noRes)}</b><span>${esc(t.noResSub)}</span></div>`;
      html += `</div>`;
    }
    if (!st.tool) {
      // browse: tools grouped by type, most used first
      const groups = TYPES.map((ty) => [ty, [...idx.values()].filter((e) => e.type === ty).map((e) => [e, e.ids.filter((id) => app.by[id] && ctx.ok(app.by[id])).length]).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name))]).filter((g) => g[1].length);
      // Round 8: 0-count tools (e.g. only in 24h auto-hidden posts) are omitted, so the subtitle counts the tools shown
      const n = groups.reduce((a, g) => a + g[1].length, 0);
      html += `<div class="mk-sec mk-browse ${toks.length ? "after" : ""}"><h3 class="mk-sh big">${esc(t.byTool)}</h3><p class="mk-sub">${esc(t.byToolSub(n))}</p>${groups.map(([ty, es]) => `<div class="mk-grp"><h4 class="mk-gh t-${ty}">${IC[ty]}${esc(t.typesPl[ty])}<span>${es.length}</span></h4><div class="mk-tiles">${es.map(([e, c]) => toolTile(e, c)).join("")}</div></div>`).join("")}</div>`;
    }
    body.innerHTML = html;
    body.scrollTop = st.scroll || 0;
  }

  // ---------- entry buttons ----------
  function entries() {
    const t = T();
    const dockIn = document.querySelector("#dock .dock-in");
    if (dockIn && !document.getElementById("mkDockFind")) {
      const d = document.createElement("div");
      d.className = "dock-pill dock-find"; d.id = "mkDockFind";
      d.innerHTML = `<button type="button" class="dk dk-find" data-mk-open>${sv('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/>', "dk-svg")}<span class="dk-l"></span></button>`;
      dockIn.appendChild(d);
    }
    const row = document.getElementById("nextUpdRow");
    if (row && !document.getElementById("mkRowFind")) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "mk-findpill"; b.id = "mkRowFind"; b.setAttribute("data-mk-open", "");
      b.innerHTML = `${IC.search}<span></span>`;
      row.insertBefore(b, row.firstChild);
    }
    const db = document.querySelector("#mkDockFind .dk-find");
    if (db) { db.querySelector(".dk-l").textContent = t.find; db.setAttribute("aria-label", t.findTitle); db.setAttribute("data-tip", t.findTitle + " · " + t.kbd); db.classList.toggle("on", st.open); }
    const rb = document.getElementById("mkRowFind");
    if (rb) { rb.querySelector("span").textContent = t.findLong; rb.setAttribute("aria-label", t.findTitle); }
  }

  // ---------- copy ----------
  async function copyText(txt) {
    try { await navigator.clipboard.writeText(txt); return true; } catch (e) { /* fall back */ }
    try {
      const ta = document.createElement("textarea");
      ta.value = txt; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand("copy"); ta.remove(); return ok;
    } catch (e) { return false; }
  }

  // ---------- events ----------
  function onClick(e) {
    const el = e.target.closest("[data-mk-tool],[data-mk-open],[data-mk-close],[data-mk-detail],[data-mk-copy],[data-mk-expand],[data-mk-untool],[data-mk-clear],[data-mk-flt]");
    if (!el) {
      // a mode tab in the dock closes the finder and switches view
      if (st.open && e.target.closest("#modebar [data-mode]")) { history.replaceState(history.state, "", location.pathname + location.search); st.entered = false; hide(); }
      return;
    }
    e.preventDefault(); e.stopPropagation();
    if (el.hasAttribute("data-mk-tool")) { const k = el.getAttribute("data-mk-tool"); st.entered = st.entered || !st.open; st.scroll = 0; go(k, st.open ? st.q : "", false); return; }
    if (el.hasAttribute("data-mk-open")) { if (st.open) { closeFind(); return; } st.entered = true; go("", "", false); setTimeout(() => { const i = st.root && st.root.querySelector(".mk-input"); if (i && window.matchMedia("(pointer: fine)").matches) i.focus(); }, 60); return; }
    if (el.hasAttribute("data-mk-close")) { closeFind(); return; }
    if (el.hasAttribute("data-mk-untool")) { st.scroll = 0; go("", st.q, true); return; }
    if (el.hasAttribute("data-mk-clear")) { const i = st.root.querySelector(".mk-input"); i.value = ""; go(st.tool, "", true); i.focus(); return; }
    if (el.hasAttribute("data-mk-flt")) { st.ignoreFlt = !st.ignoreFlt; render(); return; }
    if (el.hasAttribute("data-mk-detail")) { const id = el.getAttribute("data-mk-detail"); if (A()) { hide(); A().openDetail(id); } return; }
    if (el.hasAttribute("data-mk-expand")) { const box = el.closest("[data-mk-prompt]"); const on = box.classList.toggle("open"); el.textContent = on ? T().less : T().more; return; }
    if (el.hasAttribute("data-mk-copy")) {
      const p = A() && A().by[el.getAttribute("data-mk-copy")];
      if (!p || !p.prompt) return;
      copyText(p.prompt.text).then((ok) => {
        el.classList.toggle("done", ok); el.classList.toggle("fail", !ok);
        el.innerHTML = (ok ? IC.check : IC.x) + `<span>${esc(ok ? T().copied : T().copyFail)}</span>`;
        clearTimeout(el._t);
        el._t = setTimeout(() => { el.classList.remove("done", "fail"); el.innerHTML = IC.copy + `<span>${esc(T().copy)}</span>`; }, 1800);
      });
    }
  }
  function onKey(e) {
    if (st.open && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeFind(); return; }
    if (!st.open && e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target.closest && e.target.closest("input, textarea, select, [contenteditable]"))) {
      if (document.body.classList.contains("is-detail") || document.querySelector(".sm:not([hidden]), .lb.on")) return;
      e.preventDefault(); st.entered = true; go("", "", false);
      setTimeout(() => { const i = st.root && st.root.querySelector(".mk-input"); if (i) i.focus(); }, 60);
    }
  }

  function init() {
    entries();
    // capture phase so a chip inside the carousel card never counts as a tap on the card
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("hashchange", syncFromHash);
    const chips = document.getElementById("chips");
    if (chips && window.MutationObserver) new MutationObserver(() => { if (st.open) render(); }).observe(chips, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["aria-pressed", "class"] });
    syncFromHash();
  }
  function onRender() { entries(); if (st.open) render(); }

  window.OPMake = { init, onRender, cardTools, sideTools, detailHTML, isOpen: () => st.open, toolIndex, detailLinks, canonLink };
})();
