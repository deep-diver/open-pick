/* open-pick X: AI use-case browser. Plain JS, no build step. Data: Hugging Face dataset. */
(() => {
  "use strict";
  const REPO = "https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/";
  const DATA_URL = REPO + "posts.jsonl";
  const KEY = "openpick-x-v1";
  const THEME_ORDER = ["로컬·오픈소스 추론", "게임·3D·영상 창작", "개발 도구·에이전트", "생활·개인 도구", "트레이딩/홍보성"];
  const THEME_GIST = {
    "로컬·오픈소스 추론": "내 기기에서 오픈 모델을 직접 돌린 사례. 저장(북마크) 수요가 높은 편.",
    "게임·3D·영상 창작": "여러 AI 도구를 엮어 결과물을 만든 창작 사례. 영상이나 이미지로 바로 확인돼.",
    "개발 도구·에이전트": "코딩 에이전트를 옮기고, 묶고, 측정하는 워크플로 도구들.",
    "생활·개인 도구": "가족, 집안일 같은 개인 문제를 AI로 푼 이야기.",
    "트레이딩/홍보성": "수익 주장 위주라 홍보성 의심. 기본은 접어둠.",
  };
  const SPEEDS = ["3", "5", "8"];
  const mobileQ = window.matchMedia("(max-width: 600px)");
  const reduceQ = window.matchMedia("(prefers-reduced-motion: reduce)");

  // ---------- state ----------
  let POSTS = [];
  let BY = {};
  const S = loadState();
  const ui = { mode: "carousel", openId: "", weakOpen: false, settingsOpen: false, hiddenOpen: false,
    board: { cls: "all", cat: "전체", sort: "bookmarks" } };
  const car = { curId: "", history: [], step: 0, elapsed: 0, paused: false, holding: false, exiting: "", lastGone: "", lastTs: 0, swipe: null, hush: false };

  function loadState() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { s = {}; }
    for (const k of ["liked", "saved", "hidden", "seen"]) if (!s[k] || typeof s[k] !== "object") s[k] = {};
    if (!SPEEDS.includes(s.speed)) s.speed = "5";
    const now = Date.now();
    const v = s.visit || {};
    if (!v.current) { v.previous = null; }
    else if (now - v.current > 30 * 60 * 1000) { v.previous = v.current; }
    v.current = now;
    s.visit = v;
    return s;
  }
  let saveTimer = 0;
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* quota or private mode */ } }, 150);
  }
  persist();

  // ---------- helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v) => Number(v || 0).toLocaleString("en-US");
  const hf = (p) => (p ? REPO + p.split("/").map(encodeURIComponent).join("/") : "");
  const kst = (p) => {
    const s = p.posted_at_kst || p.created_kst || "";
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})/);
    return m ? `${+m[2]}월 ${+m[3]}일 ${m[4]}` : s;
  };
  const fmtTs = (t) => {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const o = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return `${o.month}월 ${o.day}일 ${o.hour}:${o.minute} KST`;
  };
  const clsLabel = (c) => (c === "open_source" ? "오픈소스·로컬" : c === "both" ? "상용+오픈" : "상용 AI");
  const isOpen = (p) => p.class === "open_source" || p.class === "both";
  const isComm = (p) => p.class === "commercial" || p.class === "both";
  const byScore = (a, b) => (b.score || 0) - (a.score || 0);
  const ms = (iso) => (iso ? Date.parse(iso) : 0);
  const motionOK = () => !reduceQ.matches;

  function visual(p) {
    const m = (p.media || [])[0];
    if (!m) return null;
    if (m.type === "image" || m.type === "generated") return { kind: "image", gen: m.type === "generated", src: hf(m.hf_path) || m.x_url, fb: m.x_url || "" };
    return { kind: "video", src: hf(m.hf_path) || m.x_url, fb: m.x_url,
      poster: hf(m.poster_hf_path) || m.poster_x_url || "", pfb: m.poster_x_url || "" };
  }
  const AI_BADGE = `<span class="ai-badge" title="이 글엔 원본 미디어가 없어서 AI가 그린 그림이야">AI 생성 이미지</span>`;

  // ---------- look & feel helpers ----------
  const THEME_ACC = { "로컬·오픈소스 추론": "#34f5c5", "게임·3D·영상 창작": "#ff5fa2", "개발 도구·에이전트": "#8f98ff", "생활·개인 도구": "#ffbd4a", "트레이딩/홍보성": "#a0a6ba" };
  const acc = (p) => THEME_ACC[p.theme] || "#8f98ff";
  const svg = (d, extra) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" ${extra || ""}>${d}</svg>`;
  const ICON = {
    heart: svg('<path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.6 4.5 7.1 4.5c2 0 3.5 1.1 4.9 2.9 1.4-1.8 2.9-2.9 4.9-2.9 3.5 0 5.7 3.5 4.4 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"/>'),
    bookmark: svg('<path d="M6.5 3.5h11a1 1 0 0 1 1 1v16l-6.5-4.2-6.5 4.2v-16a1 1 0 0 1 1-1z"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
    prev: svg('<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    next: svg('<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    play: svg('<path d="M8 5.5v13l11-6.5z"/>'),
    pause: svg('<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>'),
    expand: svg('<path d="M4 10V4h6M20 14v6h-6M4 4l6.5 6.5M20 20l-6.5-6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    ext: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    back: svg('<path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    gear: svg('<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm8.4 4.6l1.6 1.2-1.8 3.1-1.9-.7a7.6 7.6 0 0 1-1.9 1.1l-.3 2h-3.6l-.3-2a7.6 7.6 0 0 1-1.9-1.1l-1.9.7-1.8-3.1 1.6-1.2a7.4 7.4 0 0 1 0-2.2L2.6 9.7l1.8-3.1 1.9.7a7.6 7.6 0 0 1 1.9-1.1l.3-2h3.6l.3 2a7.6 7.6 0 0 1 1.9 1.1l1.9-.7 1.8 3.1-1.6 1.2a7.4 7.4 0 0 1 0 2.2z" fill="none" stroke="currentColor" stroke-width="1.8"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'),
    repost: svg('<path d="M7 7h10l-2.5-2.5M17 17H7l2.5 2.5M4 12V9.5A2.5 2.5 0 0 1 6.5 7M20 12v2.5A2.5 2.5 0 0 1 17.5 17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>'),
    reply: svg('<path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/>'),
    quote: svg('<path d="M5 17c0-4 1.5-7 5-9l1 1.5c-2 1.3-3 2.8-3 4.5h3v5H5zm8 0c0-4 1.5-7 5-9l1 1.5c-2 1.3-3 2.8-3 4.5h3v5h-6z"/>'),
  };
  const vAR = (p) => { const m = (p.media || [])[0] || {}; const w = m.clip_width || m.width, h = m.clip_height || m.height; return w && h ? (w / h).toFixed(4) : "1.7778"; };
  const RING_C = 2 * Math.PI * 19;
  function countUp(root) {
    root.querySelectorAll("[data-count]").forEach((el) => {
      const to = Number(el.dataset.count) || 0;
      if (!motionOK() || to < 10) { el.textContent = num(to); return; }
      const t0 = performance.now(), dur = 1000 + Math.min(600, Math.log10(to) * 120);
      el.textContent = "0";
      const step = (t) => {
        if (!el.isConnected) return;
        const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4);
        el.textContent = num(Math.round(to * e));
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }
  // blurred, colour-matched backdrop behind the current card / article
  let ambFlip = false, ambUrl = null;
  function setAmbient(url, color) {
    document.documentElement.style.setProperty("--amb", color || "#7c5cff");
    if (url === ambUrl) return;
    ambUrl = url;
    const a = $("#ambA"), b = $("#ambB");
    if (!a || !b) return;
    const show = ambFlip ? a : b, hide = ambFlip ? b : a;
    ambFlip = !ambFlip;
    if (url) { show.style.backgroundImage = `url("${String(url).replace(/"/g, "%22")}")`; show.classList.add("on"); } else show.classList.remove("on");
    hide.classList.remove("on");
  }
  // the carousel card fills exactly the rest of the viewport (no dead space, nothing below the fold)
  function fitStage() {
    const st = $("#stage");
    if (!st || ui.mode !== "carousel" || ui.openId) return;
    const top = st.getBoundingClientRect().top + window.scrollY;
    const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const min = mobileQ.matches ? 520 : 540, max = mobileQ.matches ? 980 : 860;
    const h = Math.max(min, Math.min(max, vh - top - (mobileQ.matches ? 12 : 28)));
    st.style.setProperty("--stage-h", h + "px");
  }
  window.addEventListener("resize", () => { fitStage(); moveTabInd(); });
  function moveTabInd() {
    const bar = $("#modebar"), on = bar && bar.querySelector("button.on"), ind = $("#tabInd");
    if (!on || !ind) return;
    ind.style.width = on.offsetWidth + "px";
    ind.style.transform = `translateX(${on.offsetLeft}px)`;
  }
  function renderStats(upd) {
    const likes = POSTS.reduce((s, p) => s + ((p.metrics || {}).likes || 0), 0);
    const bms = POSTS.reduce((s, p) => s + ((p.metrics || {}).bookmarks || 0), 0);
    const tools = new Set(POSTS.flatMap((p) => p.stack || [])).size;
    $("#stats").innerHTML = [["사례", POSTS.length], ["좋아요 합계", likes], ["북마크 합계", bms], ["등장한 도구", tools]]
      .map(([l, v]) => `<div class="hstat"><b data-count="${v}">${num(v)}</b><span>${l}</span></div>`).join("");
    countUp($("#stats"));
  }
  const title = (p) => p.title_ko || p.gist_ko || "";
  const chipLabel = (l) => { const t = (l.title || "").replace(/^GitHub - /, "").split(":")[0].trim(); return t && t !== l.domain ? (t.length > 28 ? t.slice(0, 27) + "…" : t) : ""; };
  const linkChips = (p, max) => {
    const ls = (p.links || []).slice(0, max || 99);
    return ls.map((l) => `<a class="lchip" href="${esc(l.url)}" target="_blank" rel="noopener" title="${esc(l.title || l.url)}"><b>${esc(l.domain)}</b>${chipLabel(l) ? ` <span>${esc(chipLabel(l))}</span>` : ""}</a>`).join("");
  };
  const isGen = (p) => !!p.generated_media || (p.media || []).some((m) => m.type === "generated");
  function thumbImg(p) {
    const v = visual(p);
    if (!v) return "";
    if (v.kind === "image") return `<img loading="lazy" alt="" src="${esc(v.src)}" data-fb="${esc(v.fb)}">`;
    return v.poster ? `<img loading="lazy" alt="" src="${esc(v.poster)}" data-fb="${esc(v.pfb)}">` : "";
  }
  // fall back to the X URL once when the HF copy fails
  document.addEventListener("error", (e) => {
    const el = e.target;
    if (!(el instanceof HTMLImageElement || el instanceof HTMLVideoElement)) return;
    const fb = el.getAttribute("data-fb");
    if (fb && el.getAttribute("src") !== fb) { el.removeAttribute("data-fb"); el.setAttribute("src", fb); }
  }, true);

  function cleanText(t) {
    return esc(t).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">[링크]</a>`);
  }

  // ---------- load ----------
  async function boot() {
    bindStatic();
    try { history.scrollRestoration = "manual"; } catch (e) { /* ignore */ }
    window.scrollTo(0, 0);
    try {
      const r = await fetch(DATA_URL, { cache: "no-cache" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const txt = await r.text();
      POSTS = txt.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
    } catch (e) {
      $("#view").innerHTML = `<p class="empty glass">데이터를 못 불러왔어 (${esc(e.message)}). 잠시 뒤 새로고침해줘.</p>`;
      $("#dataNote").textContent = "불러오기 실패";
      return;
    }
    POSTS.sort(byScore);
    BY = Object.fromEntries(POSTS.map((p) => [p.id, p]));
    const upd = Math.max(...POSTS.map((p) => ms(p.metrics_updated_at) || ms(p.last_seen_at) || 0));
    $("#dataNote").textContent = `${POSTS.length}건 · 갱신 ${upd ? fmtTs(upd) : "-"}`;
    renderStats(upd);
    document.body.classList.add("ready");
    car.curId = pick(pool(), "");
    readHash();
    render();
    requestAnimationFrame(tick);
  }

  function bindStatic() {
    $("#modebar").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-mode]");
      if (!b) return;
      ui.mode = b.dataset.mode;
      if (ui.openId) { history.replaceState(null, "", location.pathname + location.search); ui.openId = ""; }
      render();
    });
    window.addEventListener("hashchange", () => { readHash(); if (!ui.openId) ui.pushed = false; render(); });
    document.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", () => { car.lastTs = 0; });
    $("#view").addEventListener("click", onClick);
    $("#view").addEventListener("change", onChange);
    $("#view").addEventListener("pointerdown", onDown);
    $("#view").addEventListener("pointerup", onUp);
    $("#view").addEventListener("pointercancel", onCancel);
    $("#view").addEventListener("pointerleave", onCancel);
    $("#view").addEventListener("contextmenu", (e) => { if (e.target.closest(".car-card")) e.preventDefault(); });
  }

  function readHash() {
    const m = location.hash.match(/^#p=(\d+)/);
    ui.openId = m && BY[m[1]] ? m[1] : "";
  }
  function openDetail(id) {
    car.holding = false;
    if (location.hash !== "#p=" + id) { ui.pushed = true; location.hash = "p=" + id; } else { ui.openId = id; render(); }
  }
  function closeDetail() {
    if (ui.pushed) { ui.pushed = false; history.back(); return; }
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    ui.openId = "";
    render();
  }

  // ---------- render ----------
  function render() {
    document.body.classList.remove("mode-carousel", "mode-catchup", "mode-board", "is-detail");
    document.body.classList.add("mode-" + ui.mode);
    if (ui.openId) document.body.classList.add("is-detail");
    document.querySelectorAll("#modebar button").forEach((b) => b.classList.toggle("on", b.dataset.mode === ui.mode));
    moveTabInd();
    if (ui.openId) return renderDetail();
    if (ui.mode !== "carousel") setAmbient("");
    if (ui.mode === "carousel") return renderCarousel();
    if (ui.mode === "catchup") return renderCatchup();
    return renderBoard();
  }

  // ===== carousel =====
  // carousel order: strong posts by score first, weak or promo-suspect ones at the end
  const pool = () => POSTS.filter((p) => !S.saved[p.id] && !S.hidden[p.id]).sort((a, b) => (a.weak_signal - b.weak_signal) || byScore(a, b));
  function pick(list, fromId) {
    const fresh = list.filter((p) => !S.seen[p.id] && p.id !== fromId);
    if (fresh.length) return fresh[0].id;
    const seq = [];
    for (let r = 0; r < 3; r++) list.forEach((p) => { if (r === 0 || S.liked[p.id]) seq.push(p); });
    if (!seq.length) return "";
    let i = car.step % seq.length, guard = 0;
    while (seq[i].id === fromId && guard < seq.length) { i = (i + 1) % seq.length; guard++; }
    car.step = i + 1;
    return seq[i].id;
  }
  const curPost = () => (car.curId && !S.saved[car.curId] && !S.hidden[car.curId] ? BY[car.curId] : null);
  const limit = () => Number(S.speed) * 1000;
  const running = () => ui.mode === "carousel" && !ui.openId && !car.paused && !car.holding && !car.exiting && !!curPost() && document.visibilityState === "visible";

  function chipsHTML() {
    const pl = pool();
    const unseen = pl.filter((p) => !S.seen[p.id]).length;
    const liked = pl.filter((p) => S.liked[p.id]).length;
    const saved = POSTS.filter((p) => S.saved[p.id]).length;
    const hidden = POSTS.filter((p) => S.hidden[p.id]).length;
    return `<span class="chip"><i class="cdot new"></i>안 본 것 <b>${unseen}</b></span>` +
      `<span class="chip"><i class="cdot like"></i>관심 <b id="cLike">${liked}</b></span>` +
      `<span class="chip" id="chipSave"><i class="cdot save"></i>저장 <b id="cSave">${saved}</b></span>` +
      `<span class="chip"><i class="cdot hide"></i>숨김 <b id="cHide">${hidden}</b></span>` +
      `<button class="chip btn ${ui.settingsOpen ? "on" : ""}" data-a="settings" aria-label="설정">${ICON.gear}<span>${S.speed}초</span></button>`;
  }
  function renderCarousel() {
    const v = $("#view");
    v.innerHTML = `<div class="car-bar"><div class="chips" id="chips">${chipsHTML()}</div></div>
      <div id="settings"></div>
      <div class="car-stage" id="stage"></div>
      <div class="lists" id="lists"></div>`;
    renderSettings();
    renderCard("rise");
    renderLists();
    fitStage();
  }
  function renderSettings() {
    const el = $("#settings");
    if (!el) return;
    el.innerHTML = ui.settingsOpen ? `<div class="settings glass"><span class="set-l">넘김 속도</span>
      <div class="seg">${SPEEDS.map((s) => `<button data-a="speed" data-v="${s}" class="${S.speed === s ? "on" : ""}">${s}초</button>`).join("")}</div>
      <span class="set-help">스와이프로 넘기고, 꾹 누르면 멈춰. 미디어 왼쪽·오른쪽 탭은 이전·다음, 가운데는 자세히. 키보드 ← → 스페이스도 돼.</span></div>` : "";
    fitStage();
  }
  function updateChips(bump) {
    const c = $("#chips");
    if (!c) return;
    c.innerHTML = chipsHTML();
    if (bump && motionOK()) { const b = $("#" + bump); if (b) b.classList.add("car-bump"); }
  }
  function mediaHTML(p) {
    const v = visual(p);
    const n = (p.media || []).length;
    const taps = `<div class="car-tap l" data-a="tap-prev"></div><div class="car-tap m" data-a="tap-open"></div><div class="car-tap r" data-a="tap-next"></div>`;
    const hud = `<div class="car-hud">
        <button class="hud-btn" data-a="prev" aria-label="이전">${ICON.prev}</button>
        <button class="hud-btn ring" data-a="pause" id="pauseBtn" aria-label="일시정지"><svg class="ring-svg" viewBox="0 0 44 44"><circle class="ring-bg" cx="22" cy="22" r="19"/><circle class="ring-fg" id="ring" cx="22" cy="22" r="19"/></svg><span id="pauseIco">${car.paused ? ICON.play : ICON.pause}</span></button>
        <button class="hud-btn" data-a="next" aria-label="다음">${ICON.next}</button></div>`;
    const prog = `<div class="car-prog"><i id="prog"></i></div>`;
    if (!v) return `<div class="car-media text-only"><div class="to">${esc(title(p))}</div>${prog}${taps}${hud}</div>`;
    const inner = v.kind === "image"
      ? `<img class="bg" alt="" aria-hidden="true" src="${esc(v.src)}" data-fb="${esc(v.fb)}"><img class="fg kb" alt="" src="${esc(v.src)}" data-fb="${esc(v.fb)}">`
      : `${v.poster ? `<img class="bg" alt="" aria-hidden="true" src="${esc(v.poster)}" data-fb="${esc(v.pfb)}">` : ""}<div class="vbox"><video class="fg" style="--ar:${vAR(p)}" src="${esc(v.src)}" data-fb="${esc(v.fb)}" poster="${esc(v.poster)}" muted loop playsinline autoplay preload="metadata"></video></div>`;
    return `<div class="car-media">${inner}<div class="media-shade"></div>${prog}
      <div class="media-tags"><span class="tag-theme">${esc(p.theme || clsLabel(p.class))}</span>${v.kind === "video" ? `<span class="tag-kind">${ICON.play}영상</span>` : ""}${n > 1 ? `<span class="tag-kind">+${n - 1}</span>` : ""}</div>
      ${v.gen ? AI_BADGE : ""}${taps}${hud}</div>`;
  }
  function cardHTML(p, kind) {
    const liked = !!S.liked[p.id];
    const stack = p.stack || [];
    const m = p.metrics || {};
    return `<article class="car-card ${visual(p) ? "" : "textonly"} ${motionOK() && kind ? "car-in-" + kind : ""}" id="card" data-id="${p.id}" style="--acc:${acc(p)}">
      ${mediaHTML(p)}
      <div class="car-text">
        <div class="car-meta"><span class="who">@${esc(p.author_handle)}</span><span class="when">X 게시 ${esc(kst(p))}</span>
          <span id="likeBadge">${liked ? `<span class="pill like car-badge">${ICON.heart}관심</span>` : ""}</span>${p.promo_suspect ? `<span class="pill warn">홍보성 의심</span>` : ""}</div>
        <h2 class="car-title">${esc(title(p))}</h2>
        <p class="car-gist">${esc(p.gist_ko)}</p>
        <div class="car-stats">
          <div class="st"><b data-count="${m.likes || 0}">${num(m.likes)}</b><span>좋아요</span></div>
          <div class="st"><b data-count="${m.bookmarks || 0}">${num(m.bookmarks)}</b><span>북마크</span></div>
          <div class="st"><b data-count="${m.reposts || 0}">${num(m.reposts)}</b><span>리포스트</span></div>
        </div>
        <div class="car-stack">${stack.slice(0, 5).map((s) => `<span class="pill gray">${esc(s)}</span>`).join("")}</div>
        ${(p.links || []).length ? `<div class="lchips">${linkChips(p, 4)}</div>` : ""}
        <div class="car-links-row">
          <button class="ghost-btn" data-a="open">${ICON.expand}자세히</button>
          <a class="ghost-btn" href="${esc(p.url)}" target="_blank" rel="noopener">${ICON.ext}X 원문</a>
        </div>
        <div class="car-actions">
          <div class="car-act" id="actLike"><button class="act like ${liked ? "on" : ""}" data-a="like">${ICON.heart}<span>관심</span></button></div>
          <div class="car-act" id="actSave"><button class="act save" data-a="save">${ICON.bookmark}<span>북마크</span></button></div>
          <div class="car-act" id="actHide"><button class="act hide" data-a="hide">${ICON.x}<span>노관심</span></button></div>
        </div>
      </div>
    </article>`;
  }
  function renderCard(kind) {
    const st = $("#stage");
    if (!st) return;
    let p = curPost();
    if (!p) { car.curId = pick(pool(), ""); p = curPost(); }
    if (!p) { setAmbient(""); st.innerHTML = `<div class="empty-state glass"><div class="es-ico">${ICON.check}</div><h3>다 봤어!</h3><p>남은 카드가 없어. 아래 저장함이나 숨긴 항목에서 되돌릴 수 있어.</p></div>`; return; }
    st.innerHTML = cardHTML(p, kind);
    car.elapsed = 0;
    if (!S.seen[p.id]) { S.seen[p.id] = true; persist(); }
    const v = visual(p);
    setAmbient(v ? (v.kind === "image" ? v.src : v.poster) : "", acc(p));
    countUp(st);
    const vid = st.querySelector("video");
    if (vid) { const pr = vid.play(); if (pr && pr.catch) pr.catch(() => {}); }
  }
  function renderLists() {
    const el = $("#lists");
    if (!el) return;
    const saved = POSTS.filter((p) => S.saved[p.id]);
    const hidden = POSTS.filter((p) => S.hidden[p.id]);
    const mini = (p, which) => `<div class="mini" style="--acc:${acc(p)}"><div class="mini-t" data-a="open-id" data-id="${p.id}">${thumbImg(p) || `<span class="mini-ph"></span>`}</div>
      <div class="mini-x" data-a="open-id" data-id="${p.id}"><div class="g">${esc(title(p))}</div><div class="s">@${esc(p.author_handle)}</div></div>
      <span class="acts"><a href="${esc(p.url)}" target="_blank" rel="noopener" aria-label="X 원문">${ICON.ext}</a><button data-a="restore" data-id="${p.id}">${which === "save" ? "빼기" : "되돌리기"}</button></span></div>`;
    el.innerHTML = `<section class="box glass"><div class="box-h"><h3>${ICON.bookmark}저장함</h3><span class="count">${saved.length}</span></div>${saved.length ? `<div class="mini-list">${saved.map((p) => mini(p, "save")).join("")}</div>` : `<p class="muted">북마크한 카드가 여기 모여. 마음에 들면 🔖 눌러봐.</p>`}</section>
      <section class="box glass"><button class="box-h toggle" data-a="hidden-toggle"><h3>${ICON.x}숨긴 항목</h3><span class="count">${hidden.length}</span><span class="chev">${ui.hiddenOpen ? "▴" : "▾"}</span></button>
      ${ui.hiddenOpen ? `<div class="mini-list">${hidden.map((p) => mini(p, "hide")).join("") || `<p class="muted">없음</p>`}</div>` : ""}</section>`;
  }
  function goNext() {
    if (car.exiting) return;
    const id = pick(pool(), car.curId);
    if (id && id !== car.curId) {
      car.history = [...car.history.slice(-49), car.curId];
      car.curId = id;
      renderCard("next");
      updateChips();
    } else car.elapsed = 0;
  }
  function goPrev() {
    if (car.exiting) return;
    while (car.history.length) {
      const id = car.history.pop();
      if (BY[id] && !S.saved[id] && !S.hidden[id]) { car.curId = id; renderCard("prev"); return; }
    }
    car.elapsed = 0;
  }
  function toggleLike() {
    const p = curPost();
    if (!p) return;
    S.liked[p.id] = !S.liked[p.id];
    persist();
    car.elapsed = 0;
    const btn = $("#actLike button");
    btn.classList.toggle("on", !!S.liked[p.id]);
    $("#likeBadge").innerHTML = S.liked[p.id] ? `<span class="pill like car-badge">${ICON.heart}관심</span>` : "";
    if (S.liked[p.id] && motionOK()) {
      restartAnim(btn, "car-pop");
      const b = document.createElement("span");
      b.className = "car-burst";
      b.innerHTML = "<i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><b>♥</b>";
      $("#actLike").appendChild(b);
      setTimeout(() => b.remove(), 700);
    }
    updateChips(S.liked[p.id] ? "cLike" : "");
  }
  function restartAnim(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  function removeCur(which) {
    const p = curPost();
    if (!p || car.exiting) return;
    car.exiting = which;
    car.elapsed = 0;
    const card = $("#card");
    const btn = $(which === "save" ? "#actSave button" : "#actHide button");
    if (motionOK()) restartAnim(btn, "car-pop");
    if (which === "save" && motionOK()) {
      const from = btn.getBoundingClientRect();
      const to = ($("#chipSave") || btn).getBoundingClientRect();
      const chip = document.createElement("span");
      chip.className = "car-chip";
      chip.innerHTML = `${ICON.bookmark}저장`;
      chip.style.left = from.left + from.width / 2 - 34 + "px";
      chip.style.top = from.top + "px";
      chip.style.setProperty("--cx", to.left + to.width / 2 - (from.left + from.width / 2) + "px");
      chip.style.setProperty("--cy", to.top - from.top + "px");
      document.body.appendChild(chip);
      setTimeout(() => chip.remove(), 700);
    }
    if (!motionOK()) return commitRemove(which);
    card.classList.remove("car-in-next", "car-in-prev", "car-in-rise");
    card.classList.add(which === "save" ? "car-exit-save" : "car-exit-hide");
    setTimeout(() => commitRemove(which), which === "save" ? 300 : 320);
  }
  function commitRemove(which) {
    const gone = car.curId;
    if (which === "save") S.saved[gone] = true; else S.hidden[gone] = true;
    persist();
    car.lastGone = gone;
    car.history = car.history.filter((x) => x !== gone);
    car.exiting = "";
    car.curId = pick(pool(), gone);
    renderCard("next");
    updateChips(which === "save" ? "cSave" : "cHide");
    renderLists();
    if (which === "save") toast("저장함에 넣었어", true); else toast("숨겼어", true);
  }
  function undoGone() {
    const id = car.lastGone;
    if (!id) return;
    delete S.saved[id]; delete S.hidden[id];
    persist();
    car.lastGone = "";
    hideToast();
    if (ui.mode === "carousel" && !ui.openId) {
      if (car.curId) car.history.push(car.curId);
      car.curId = id;
      renderCard("prev");
      updateChips();
      renderLists();
    } else render();
  }
  let toastTimer = 0;
  function toast(text, undo) {
    const t = $("#toast");
    t.innerHTML = `<span class="t-ico">${undo ? ICON.x : ICON.check}</span><span>${esc(text)}</span>${undo ? `<button data-a="undo">되돌리기</button>` : ""}`;
    t.hidden = false;
    restartAnim(t, "toast");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 3000);
  }
  function hideToast() { $("#toast").hidden = true; }
  $("#toast").addEventListener("click", (e) => { if (e.target.closest("[data-a=undo]")) undoGone(); });

  function tick(ts) {
    if (running()) {
      if (car.lastTs) car.elapsed += Math.min(ts - car.lastTs, 250);
      const k = Math.min(1, car.elapsed / limit());
      const bar = $("#prog");
      if (bar) bar.style.transform = `scaleX(${k})`;
      const ring = $("#ring");
      if (ring) ring.style.strokeDashoffset = String(RING_C * (1 - k));
      if (car.elapsed >= limit()) goNext();
    }
    car.lastTs = ts;
    requestAnimationFrame(tick);
  }

  // ===== catch-up =====
  function catchupData() {
    const prev = S.visit.previous;
    const fresh = prev ? POSTS.filter((p) => ms(p.first_seen_at) > prev) : POSTS.slice();
    const list = fresh.length ? fresh : POSTS.slice();
    list.sort(byScore);
    const top = list.filter((p) => !p.promo_suspect).slice(0, 3);
    const topIds = new Set(top.map((p) => p.id));
    const weak = list.filter((p) => !topIds.has(p.id) && p.weak_signal);
    const rest = list.filter((p) => !topIds.has(p.id) && !p.weak_signal);
    const themes = [...THEME_ORDER, ...new Set(rest.map((p) => p.theme).filter((t) => !THEME_ORDER.includes(t)))];
    const groups = themes.map((t) => ({ theme: t, items: rest.filter((p) => (p.theme || "기타") === t) })).filter((g) => g.items.length);
    const other = rest.filter((p) => !themes.includes(p.theme || "기타"));
    if (other.length) groups.push({ theme: "기타", items: other });
    return { prev, freshCount: fresh.length, list, top, weak, groups, order: [...top, ...groups.flatMap((g) => g.items), ...weak].map((p) => p.id) };
  }
  function ago(prev) {
    const h = (Date.now() - prev) / 3600000;
    return h < 24 ? `${Math.max(1, Math.round(h))}시간` : `${Math.round(h / 24)}일`;
  }
  function triBtns(p) {
    return `<span class="tri"><button data-a="tri-save" data-id="${p.id}" class="${S.saved[p.id] ? "on" : ""}">저장</button><button data-a="tri-skip" data-id="${p.id}" class="${S.hidden[p.id] ? "on" : ""}">건너뜀</button></span>`;
  }
  function rowHTML(p) {
    const t = thumbImg(p);
    const v = visual(p);
    return `<div class="row ${S.hidden[p.id] ? "dim" : ""}" data-a="open-id" data-id="${p.id}" style="--acc:${acc(p)}">
      <div class="rt ${t ? "" : "text-only"}">${t}${v && v.kind === "video" ? `<span class="rt-play">${ICON.play}</span>` : ""}${isGen(p) ? `<span class="ai-badge mini">AI</span>` : ""}</div>
      <div class="rx"><div class="rg">${esc(title(p))}</div><div class="rs">@${esc(p.author_handle)} · ${esc(kst(p))}${p.promo_suspect ? " · 홍보성 의심" : ""}</div>
        <div class="rn"><span>${ICON.heart}${num(p.metrics.likes)}</span><span>${ICON.bookmark}${num(p.metrics.bookmarks)}</span></div></div>
      ${triBtns(p)}</div>`;
  }
  function cardSmall(p, rank) {
    const v = visual(p);
    const t = thumbImg(p);
    const md = (p.media || [])[0] || {};
    let ar = md.width && md.height ? md.width / md.height : 1.6;
    ar = Math.max(0.8, Math.min(1.9, ar));
    return `<article class="bcard ${S.hidden[p.id] ? "dim" : ""}" data-a="open-id" data-id="${p.id}" style="--acc:${acc(p)}">
      <div class="bthumb ${t ? "" : "text-only"}" style="aspect-ratio:${ar.toFixed(3)}">${t || `<span>${esc(title(p))}</span>`}
        <div class="media-tags"><span class="tag-theme">${esc(p.theme || clsLabel(p.class))}</span>${v && v.kind === "video" ? `<span class="tag-kind">${ICON.play}영상</span>` : ""}</div>${v && v.gen ? AI_BADGE : ""}
        ${rank ? `<span class="rank">${rank}</span>` : ""}</div>
      <div class="bbody">
        <div class="bmeta">@${esc(p.author_handle)} · ${esc(kst(p))}${S.saved[p.id] ? ` · <em class="saved">저장됨</em>` : ""}${S.liked[p.id] ? ` · <em class="liked">관심</em>` : ""}</div>
        <h3 class="g">${esc(title(p))}</h3><p class="gs">${esc(p.gist_ko)}</p>
        <div class="bfoot"><span>${ICON.heart}<b>${num(p.metrics.likes)}</b></span><span>${ICON.bookmark}<b>${num(p.metrics.bookmarks)}</b></span><span>${ICON.repost}<b>${num(p.metrics.reposts)}</b></span>${p.promo_suspect ? `<span class="pill warn">홍보성 의심</span>` : ""}</div>
      </div>
    </article>`;
  }
  function renderCatchup() {
    const d = catchupData();
    const saved = d.list.filter((p) => S.saved[p.id]).length;
    const skipped = d.list.filter((p) => S.hidden[p.id]).length;
    const head = !d.prev ? `처음 왔네! 전체 <em>${d.list.length}건</em>` : d.freshCount ? `마지막 확인 후 ${ago(d.prev)}, 새 글 <em>${d.freshCount}건</em>` : `마지막 확인 후 ${ago(d.prev)} · 새 글 없음`;
    $("#view").innerHTML = `<section class="digest glass">
        <p class="eyebrow">DIGEST · 따라잡기</p>
        <h2 class="dg-title">${head}</h2>
        <p class="dg-sub">${d.prev ? `지난 방문 ${fmtTs(d.prev)}. ` : ""}${d.prev && !d.freshCount ? "새 글이 없어서 전체 목록을 보여줘. " : ""}중요한 것부터 위에 정리했어.</p>
        <div class="dg-stats"><div><b data-count="${saved}">${saved}</b><span>저장</span></div><div><b data-count="${skipped}">${skipped}</b><span>건너뜀</span></div><div><b data-count="${d.list.length - saved - skipped}">${d.list.length - saved - skipped}</b><span>남은 것</span></div></div>
      </section>
      <section class="sec"><div class="sec-h"><h2>꼭 볼 Top 3</h2><p>좋아요 + 2×북마크 + 2×리포스트 점수 순. 홍보성 글은 뺐어.</p></div>
        <div class="top3">${d.top.map((p, i) => cardSmall(p, String(i + 1).padStart(2, "0"))).join("")}</div></section>
      ${d.groups.map((g) => `<section class="sec theme" style="--acc:${THEME_ACC[g.theme] || "#8b93ff"}"><div class="sec-h"><h2><i class="tdot"></i>${esc(g.theme)}<span class="count">${g.items.length}</span></h2>${THEME_GIST[g.theme] ? `<p>${esc(THEME_GIST[g.theme])}</p>` : ""}</div><div class="rows glass">${g.items.map(rowHTML).join("")}</div></section>`).join("")}
      ${d.weak.length ? `<section class="sec"><button class="toggle-btn" data-a="weak-toggle">약한 신호 ${d.weak.length}건 ${ui.weakOpen ? "▴" : "▾"}</button>
        ${ui.weakOpen ? `<p class="muted" style="margin:10px 0">반응이 낮거나 홍보성이 의심되는 글.</p><div class="rows glass">${d.weak.map(rowHTML).join("")}</div>` : ""}</section>` : ""}`;
    countUp($("#view"));
  }

  // ===== board =====
  function boardList() {
    const b = ui.board;
    const list = POSTS.filter((p) => (b.cls === "all" || (b.cls === "commercial" ? isComm(p) : isOpen(p))) && (b.cat === "전체" || p.category === b.cat));
    const key = (p) => (b.sort === "likes" ? p.metrics.likes : p.metrics.bookmarks);
    return list.sort((x, y) => (b.sort === "latest" ? (y.posted_at || "").localeCompare(x.posted_at || "") : key(y) - key(x)));
  }
  function renderBoard() {
    const b = ui.board;
    const cats = ["전체", ...new Set(POSTS.map((p) => p.category).filter(Boolean))];
    const shown = boardList();
    const seg = (name, opts, val) => `<div class="seg">${opts.map(([v, l]) => `<button data-a="board" data-k="${name}" data-v="${v}" class="${val === v ? "on" : ""}">${l}</button>`).join("")}</div>`;
    $("#view").innerHTML = `<div class="filters glass">
        ${seg("cls", [["all", `전체<span class="cnt">${POSTS.length}</span>`], ["commercial", `상용 AI<span class="cnt">${POSTS.filter(isComm).length}</span>`], ["open", `오픈소스·로컬<span class="cnt">${POSTS.filter(isOpen).length}</span>`]], b.cls)}
        <label class="sel"><select id="catSel" aria-label="분류">${cats.map((c) => `<option ${c === b.cat ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
        ${seg("sort", [["bookmarks", "북마크순"], ["likes", "좋아요순"], ["latest", "최신순"]], b.sort)}
        <button class="ghost-btn" data-a="board-reset">초기화</button></div>
      <p class="muted board-note">${shown.length}건 표시 · 저장 ${POSTS.filter((p) => S.saved[p.id]).length} · 숨김 ${POSTS.filter((p) => S.hidden[p.id]).length}</p>
      <div class="masonry">${shown.map((p) => cardSmall(p)).join("") || `<p class="empty">조건에 맞는 글이 없어.</p>`}</div>`;
  }

  // ===== detail =====
  function detailOrder() {
    if (ui.mode === "catchup") return catchupData().order;
    if (ui.mode === "board") return boardList().map((p) => p.id);
    return POSTS.slice().sort((x, y) => (x.weak_signal - y.weak_signal) || byScore(x, y)).map((p) => p.id);
  }
  // Desktop detail: two real columns (flex), so the left one stacks media (sticky) + links + replies without row gaps.
  // The original text goes under the main text on the right, or under the left column when the right would run much longer.
  // Mobile (<=860px) is one column in DOM order: media, main, links, original, replies.
  const desktopQ = window.matchMedia("(min-width: 861px)");
  function layoutDetail() { /* magazine layout is pure CSS now */ }
  // sticky only when the media fits on screen; a tall media column scrolls normally
  function fitSticky() {
    const m = document.querySelector(".mag-side");
    if (!m) return;
    m.classList.toggle("nostick", m.offsetHeight > window.innerHeight - 100);
  }
  window.addEventListener("resize", () => { if (ui.openId) fitSticky(); });
  function renderDetail() {
    const p = BY[ui.openId];
    if (!p) { ui.openId = ""; return render(); }
    const order = detailOrder();
    const i = order.indexOf(p.id);
    const mediaArr = p.media || [];
    const media = mediaArr.map((m) => {
      if (m.type === "generated") return `<div class="gen-wrap"><img alt="AI가 그린 그림" src="${esc(hf(m.hf_path))}">${AI_BADGE}</div>`;
      if (m.type === "image") return `<img alt="" loading="lazy" src="${esc(hf(m.hf_path) || m.x_url)}" data-fb="${esc(m.x_url)}">`;
      return `<video controls playsinline muted loop autoplay preload="metadata" src="${esc(hf(m.hf_path) || m.x_url)}" data-fb="${esc(m.x_url || "")}" poster="${esc(hf(m.poster_hf_path) || m.poster_x_url || "")}"></video>`;
    });
    const gen = mediaArr.find((m) => m.type === "generated");
    const mt = p.metrics || {};
    const v = visual(p);
    setAmbient(v ? (v.kind === "image" ? v.src : v.poster) : "", acc(p));
    const repliesHTML = (p.top_replies || []).length ? `<section class="mag-sec"><h3 class="sec-label">댓글 하이라이트</h3><div class="replies">${p.top_replies.map((r) => `<a class="reply" href="${esc(r.url)}" target="_blank" rel="noopener"><div class="rtxt">${esc(r.text)}</div><div class="rmeta"><span class="ra">@${esc(r.author)}</span><span>${ICON.heart}${num(r.likes)}</span>${r.posted_at ? `<span>${esc(fmtTs(ms(r.posted_at)))}</span>` : ""}</div></a>`).join("")}</div><p class="muted small">${p.replies_updated_at ? esc(fmtTs(ms(p.replies_updated_at))) + " 기준 · " : ""}좋아요 많은 순, 홍보성·스팸은 뺐어.</p></section>` : "";
    const linksHTML = (p.links || []).length ? `<section class="mag-sec"><h3 class="sec-label">관련 링크</h3><div class="lchips wrap">${linkChips(p)}</div></section>` : "";
    $("#view").innerHTML = `<nav class="dnav glass">
        <button class="ghost-btn" data-a="back">${ICON.back}돌아가기</button>
        <span class="pos">${i >= 0 ? `<b>${i + 1}</b> / ${order.length}` : ""}</span>
        <button class="ghost-btn" data-a="d-prev" ${i <= 0 ? "disabled" : ""}>${ICON.prev}<span>이전</span></button>
        <button class="ghost-btn" data-a="d-next" ${i < 0 || i >= order.length - 1 ? "disabled" : ""}><span>다음</span>${ICON.next}</button></nav>
      <article class="mag ${media.length ? "" : "nomedia"}" style="--acc:${acc(p)}">
        <header class="mag-head">
          <div class="kicker"><i class="tdot"></i>${esc(p.theme || "")}${p.category ? ` · ${esc(p.category)}` : ""}</div>
          <h1 class="mag-title">${esc(title(p))}</h1>
          <p class="mag-lede">${esc(p.gist_ko)}</p>
          <div class="byline"><span class="avatar">${esc((p.author_name || p.author_handle || "?").slice(0, 1).toUpperCase())}</span><span><b>${esc(p.author_name || "")}</b> @${esc(p.author_handle)}</span><span class="dotsep">X 게시 ${esc(kst(p))} KST</span>
            <span class="pill">${clsLabel(p.class)}</span>${p.promo_suspect ? `<span class="pill warn">홍보성 의심</span>` : ""}${S.liked[p.id] ? `<span class="pill like">${ICON.heart}관심</span>` : ""}</div>
        </header>
        ${media.length ? `<figure class="mag-media ${media.length > 1 ? "gallery" : ""}">${media.length > 1 ? `<div class="imgs">${media.join("")}</div>` : media.join("")}${gen ? `<figcaption>AI 생성 이미지 · 원본 글에 미디어가 없어서 내용을 보고 그린 그림이야${gen.generator ? ` (${esc(gen.generator)})` : ""}.</figcaption>` : ""}</figure>` : ""}
        <div class="mag-body">
          <div class="mag-main">
            <blockquote class="pull"><span class="sec-label">왜 눈에 띄었나</span><p>${esc(p.why_ko)}</p></blockquote>
            ${linksHTML}
            <section class="mag-sec"><h3 class="sec-label">원문 <span class="muted">(${esc(p.lang || "")})</span></h3><div class="orig">${cleanText(p.text)}</div>
              <a class="big-link" href="${esc(p.url)}" target="_blank" rel="noopener">X에서 원문 보기 ${ICON.ext}</a></section>
            ${repliesHTML}
          </div>
          <aside class="mag-side">
            <div class="side-card glass">
              <h3 class="sec-label">반응 <span class="muted">${p.metrics_updated_at ? fmtTs(ms(p.metrics_updated_at)) + " 기준" : ""}</span></h3>
              <div class="metrics">${[["좋아요", mt.likes, "heart"], ["북마크", mt.bookmarks, "bookmark"], ["리포스트", mt.reposts, "repost"], ["답글", mt.replies, "reply"], ["인용", mt.quotes, "quote"]].map(([l, val, ic]) => `<div class="metric"><span class="mi">${ICON[ic]}</span><b data-count="${val || 0}">${num(val)}</b><span>${l}</span></div>`).join("")}</div>
            </div>
            <div class="side-card glass">
              <h3 class="sec-label">쓴 도구</h3>
              <div class="stack">${(p.stack || []).map((s) => `<span class="pill gray">${esc(s)}</span>`).join("")}</div>
            </div>
            <div class="side-card glass">
              <h3 class="sec-label">내 표시</h3>
              <div class="mark-btns">
                <button class="act like ${S.liked[p.id] ? "on" : ""}" data-a="d-like">${ICON.heart}<span>${S.liked[p.id] ? "관심 해제" : "관심"}</span></button>
                <button class="act save ${S.saved[p.id] ? "on" : ""}" data-a="d-save">${ICON.bookmark}<span>${S.saved[p.id] ? "저장 빼기" : "저장"}</span></button>
                <button class="act hide ${S.hidden[p.id] ? "on" : ""}" data-a="d-hide">${ICON.x}<span>${S.hidden[p.id] ? "숨김 해제" : "숨기기"}</span></button>
              </div>
            </div>
          </aside>
        </div>
      </article>`;
    countUp($("#view"));
    fitSticky();
    window.scrollTo(0, 0);
  }

  // ---------- events ----------
  function onClick(e) {
    const el = e.target.closest("[data-a]");
    if (!el) return;
    const a = el.dataset.a;
    const id = el.dataset.id;
    if (a.startsWith("tap-") && car.hush) return;
    switch (a) {
      case "settings": ui.settingsOpen = !ui.settingsOpen; renderSettings(); updateChips(); break;
      case "speed": S.speed = el.dataset.v; persist(); car.elapsed = 0; renderSettings(); break;
      case "prev": case "tap-prev": goPrev(); break;
      case "next": case "tap-next": goNext(); break;
      case "pause": car.paused = !car.paused; $("#pauseIco").innerHTML = car.paused ? ICON.play : ICON.pause; el.classList.toggle("paused", car.paused); break;
      case "open": case "tap-open": if (car.curId) openDetail(car.curId); break;
      case "like": toggleLike(); break;
      case "save": removeCur("save"); break;
      case "hide": removeCur("hide"); break;
      case "restore": delete S.saved[id]; delete S.hidden[id]; persist(); renderLists(); updateChips(); if (!curPost()) { car.curId = id; renderCard("rise"); } break;
      case "hidden-toggle": ui.hiddenOpen = !ui.hiddenOpen; renderLists(); break;
      case "open-id": if (!e.target.closest(".tri, a")) openDetail(id); break;
      case "tri-save": e.stopPropagation(); S.saved[id] ? delete S.saved[id] : (S.saved[id] = true, delete S.hidden[id]); persist(); render(); break;
      case "tri-skip": e.stopPropagation(); S.hidden[id] ? delete S.hidden[id] : (S.hidden[id] = true, delete S.saved[id]); persist(); render(); break;
      case "weak-toggle": ui.weakOpen = !ui.weakOpen; render(); break;
      case "board": ui.board[el.dataset.k] = el.dataset.v; render(); break;
      case "board-reset": ui.board = { cls: "all", cat: "전체", sort: "bookmarks" }; render(); break;
      case "back": closeDetail(); break;
      case "d-prev": case "d-next": {
        const order = detailOrder(); const i = order.indexOf(ui.openId);
        const j = a === "d-prev" ? i - 1 : i + 1;
        if (order[j]) location.replace("#p=" + order[j]);
        break;
      }
      case "d-like": S.liked[ui.openId] ? delete S.liked[ui.openId] : (S.liked[ui.openId] = true); persist(); render(); break;
      case "d-save": S.saved[ui.openId] ? delete S.saved[ui.openId] : (S.saved[ui.openId] = true, delete S.hidden[ui.openId]); persist(); render(); break;
      case "d-hide": S.hidden[ui.openId] ? delete S.hidden[ui.openId] : (S.hidden[ui.openId] = true, delete S.saved[ui.openId]); persist(); render(); break;
      default: break;
    }
  }
  function onChange(e) {
    if (e.target.id === "catSel") { ui.board.cat = e.target.value; render(); }
  }
  function onDown(e) {
    const card = e.target.closest(".car-card");
    if (!card || e.target.closest("button, a")) return;
    car.swipe = { x: e.clientX, y: e.clientY, t: Date.now() };
    car.holding = true;
  }
  function onUp(e) {
    if (!car.swipe) return;
    const s = car.swipe;
    car.swipe = null;
    car.holding = false;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Date.now() - s.t > 450) { car.hush = true; setTimeout(() => { car.hush = false; }, 350); return; }
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      car.hush = true;
      setTimeout(() => { car.hush = false; }, 350);
      if (dx < 0) goNext(); else goPrev();
    }
  }
  function onCancel() { if (car.swipe) { car.swipe = null; car.holding = false; } }
  function onKey(e) {
    if (e.target.closest && e.target.closest("input, select, textarea")) return;
    if (ui.openId) {
      if (e.key === "Escape") closeDetail();
      else if (e.key === "ArrowLeft") $("[data-a=d-prev]")?.click();
      else if (e.key === "ArrowRight") $("[data-a=d-next]")?.click();
      return;
    }
    if (ui.mode !== "carousel") return;
    if (e.key === "ArrowRight") goNext();
    else if (e.key === "ArrowLeft") goPrev();
    else if (e.key === " ") { e.preventDefault(); $("#pauseBtn")?.click(); }
  }

  boot();
})();
