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
  const ui = { mode: "carousel", openId: "", weakOpen: false, settingsOpen: !mobileQ.matches, hiddenOpen: false,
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
      $("#view").innerHTML = `<p class="empty">데이터를 못 불러왔어 (${esc(e.message)}). 잠시 뒤 새로고침해줘.</p>`;
      $("#dataNote").textContent = "불러오기 실패";
      return;
    }
    POSTS.sort(byScore);
    BY = Object.fromEntries(POSTS.map((p) => [p.id, p]));
    const upd = Math.max(...POSTS.map((p) => ms(p.metrics_updated_at) || ms(p.last_seen_at) || 0));
    $("#dataNote").textContent = `${POSTS.length}건 · 갱신 ${upd ? fmtTs(upd) : "-"}`;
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
    document.querySelectorAll("#modebar button").forEach((b) => b.classList.toggle("on", b.dataset.mode === ui.mode));
    if (ui.openId) return renderDetail();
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
    return `<span class="chip">안 본 것 <b>${unseen}</b></span><span class="chip">관심 <b id="cLike">${liked}</b></span>` +
      `<span class="chip" id="chipSave">저장 <b id="cSave">${saved}</b></span><span class="chip">숨김 <b id="cHide">${hidden}</b></span>` +
      `<button class="chip btn" data-a="settings">설정 ${ui.settingsOpen ? "▴" : "▾"}</button>`;
  }
  function renderCarousel() {
    const v = $("#view");
    v.innerHTML = `<div class="chips" id="chips">${chipsHTML()}</div>
      <div id="settings"></div>
      <div class="car-stage" id="stage"></div>
      <div class="lists" id="lists"></div>`;
    renderSettings();
    renderCard("rise");
    renderLists();
  }
  function renderSettings() {
    const el = $("#settings");
    if (!el) return;
    el.innerHTML = ui.settingsOpen ? `<div class="settings"><span class="small">넘김 속도</span>
      <div class="seg">${SPEEDS.map((s) => `<button data-a="speed" data-v="${s}" class="${S.speed === s ? "on" : ""}">${s}초</button>`).join("")}</div>
      <span class="small">스와이프로 넘기고, 누르고 있으면 멈춰. 미디어 왼쪽·오른쪽 탭은 이전·다음, 가운데는 자세히. 키보드 ←/→, 스페이스도 돼.</span></div>` : "";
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
    if (!v) return `<div class="car-media text-only"><div class="to">${esc(title(p))}</div>${taps}</div>`;
    const inner = v.kind === "image"
      ? `<img class="bg" alt="" aria-hidden="true" src="${esc(v.src)}" data-fb="${esc(v.fb)}"><img class="fg" alt="" src="${esc(v.src)}" data-fb="${esc(v.fb)}">`
      : `${v.poster ? `<img class="bg" alt="" aria-hidden="true" src="${esc(v.poster)}" data-fb="${esc(v.pfb)}">` : ""}<video src="${esc(v.src)}" data-fb="${esc(v.fb)}" poster="${esc(v.poster)}" muted loop playsinline autoplay preload="metadata"></video>`;
    return `<div class="car-media">${inner}${n > 1 ? `<span class="multi">+${n - 1}</span>` : ""}${v.gen ? AI_BADGE : ""}${taps}</div>`;
  }
  function cardHTML(p, kind) {
    const liked = !!S.liked[p.id];
    const stack = p.stack || [];
    return `<div class="car-card ${visual(p) ? "" : "textonly"} ${motionOK() && kind ? "car-in-" + kind : ""}" id="card" data-id="${p.id}">
      <div class="car-progress"><i id="prog"></i></div>
      <div class="car-body">
        ${mediaHTML(p)}
        <div class="car-text">
          <div class="car-meta"><b>@${esc(p.author_handle)}</b> · X 게시 ${esc(kst(p))} KST <span id="likeBadge">${liked ? `<span class="pill like car-badge">관심</span>` : ""}</span>${p.promo_suspect ? ` <span class="pill warn">홍보성 의심</span>` : ""}</div>
          <h2 class="car-title">${esc(title(p))}</h2>
          <p class="car-gist">${esc(p.gist_ko)}</p>
          ${(p.links || []).length ? `<div class="lchips">${linkChips(p, 4)}</div>` : ""}
          <div class="car-pills"><span class="pill">${clsLabel(p.class)}</span>${stack.slice(0, 5).map((s) => `<span class="pill gray">${esc(s)}</span>`).join("")}</div>
          <div class="car-stackline">${esc(clsLabel(p.class))} · ${esc(stack.slice(0, 4).join(", "))}</div>
          <div class="nums">좋아요 <b>${num(p.metrics.likes)}</b> · 북마크 <b>${num(p.metrics.bookmarks)}</b> · 리포스트 <b>${num(p.metrics.reposts)}</b></div>
          <div class="car-controls">
            <button class="icon-btn" data-a="prev" aria-label="이전">◀</button>
            <button class="icon-btn" data-a="pause" id="pauseBtn" aria-label="일시정지">${car.paused ? "▶" : "❚❚"}</button>
            <button class="icon-btn" data-a="next" aria-label="다음">▶▶</button>
            <button class="icon-btn" data-a="open">자세히</button>
            <a class="icon-btn" href="${esc(p.url)}" target="_blank" rel="noopener">X</a>
          </div>
        </div>
      </div>
      <div class="car-actions">
        <div class="car-act" id="actLike"><button class="act like ${liked ? "on" : ""}" data-a="like">${liked ? "♥ 관심" : "♡ 관심"}</button></div>
        <div class="car-act" id="actSave"><button class="act save" data-a="save">🔖 북마크</button></div>
        <div class="car-act" id="actHide"><button class="act hide" data-a="hide">✕ 노관심</button></div>
      </div>
    </div>`;
  }
  function renderCard(kind) {
    const st = $("#stage");
    if (!st) return;
    let p = curPost();
    if (!p) { car.curId = pick(pool(), ""); p = curPost(); }
    if (!p) { st.innerHTML = `<div class="box"><p class="empty">남은 카드가 없어. 아래 저장함이나 숨긴 항목에서 되돌릴 수 있어.</p></div>`; return; }
    st.innerHTML = cardHTML(p, kind);
    car.elapsed = 0;
    if (!S.seen[p.id]) { S.seen[p.id] = true; persist(); }
    const vid = st.querySelector("video");
    if (vid) { const pr = vid.play(); if (pr && pr.catch) pr.catch(() => {}); }
  }
  function renderLists() {
    const el = $("#lists");
    if (!el) return;
    const saved = POSTS.filter((p) => S.saved[p.id]);
    const hidden = POSTS.filter((p) => S.hidden[p.id]);
    const mini = (p, which) => `<div class="mini"><span class="g" data-a="open-id" data-id="${p.id}">${esc(title(p))}</span>
      <span class="acts"><a href="${esc(p.url)}" target="_blank" rel="noopener">원문</a><button data-a="restore" data-id="${p.id}">${which === "save" ? "빼기" : "되돌리기"}</button></span></div>`;
    el.innerHTML = `<div class="box"><h3>저장함 ${saved.length}</h3>${saved.length ? saved.map((p) => mini(p, "save")).join("") : `<p class="small">북마크한 카드가 여기 모여.</p>`}</div>
      <div class="box"><button class="toggle-btn" data-a="hidden-toggle">숨긴 항목 ${hidden.length} ${ui.hiddenOpen ? "▴" : "▾"}</button>
      ${ui.hiddenOpen ? `<div style="margin-top:8px">${hidden.map((p) => mini(p, "hide")).join("") || `<p class="small">없음</p>`}</div>` : ""}</div>`;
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
    btn.textContent = S.liked[p.id] ? "♥ 관심" : "♡ 관심";
    $("#likeBadge").innerHTML = S.liked[p.id] ? `<span class="pill like car-badge">관심</span>` : "";
    if (S.liked[p.id] && motionOK()) {
      restartAnim(btn, "car-pop");
      const b = document.createElement("span");
      b.className = "car-burst";
      b.innerHTML = "<i></i><i></i><i></i><i></i><i></i><i></i><b>♥</b>";
      $("#actLike").appendChild(b);
      setTimeout(() => b.remove(), 600);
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
    if (which === "save" && motionOK()) {
      const btn = $("#actSave button");
      restartAnim(btn, "car-pop");
      const from = btn.getBoundingClientRect();
      const to = ($("#chipSave") || btn).getBoundingClientRect();
      const chip = document.createElement("span");
      chip.className = "car-chip";
      chip.textContent = "🔖 저장";
      chip.style.left = from.left + from.width / 2 - 30 + "px";
      chip.style.top = from.top + "px";
      chip.style.setProperty("--cx", to.left + to.width / 2 - (from.left + from.width / 2) + "px");
      chip.style.setProperty("--cy", to.top - from.top + "px");
      document.body.appendChild(chip);
      setTimeout(() => chip.remove(), 620);
    }
    if (!motionOK()) return commitRemove(which);
    card.classList.remove("car-in-next", "car-in-prev", "car-in-rise");
    card.classList.add(which === "save" ? "car-exit-save" : "car-exit-hide");
    setTimeout(() => commitRemove(which), which === "save" ? 280 : 290);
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
    if (which === "save") toast("저장함에 넣었어", false); else toast("숨김", true);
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
    t.innerHTML = `<span>${esc(text)}</span>${undo ? `<button data-a="undo">되돌리기</button>` : ""}`;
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
      const bar = $("#prog");
      if (bar) bar.style.width = Math.min(100, (car.elapsed / limit()) * 100) + "%";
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
    return `<div class="row ${S.hidden[p.id] ? "dim" : ""}" data-a="open-id" data-id="${p.id}">
      <div class="rt ${t ? "" : "text-only"}">${t}${isGen(p) ? `<span class="ai-badge mini">AI</span>` : ""}</div>
      <div class="rx"><div class="rg">${esc(title(p))}</div><div class="small">@${esc(p.author_handle)} · ${esc(kst(p))} · 좋아요 ${num(p.metrics.likes)} · 북마크 ${num(p.metrics.bookmarks)}${p.promo_suspect ? " · 홍보성 의심" : ""}</div></div>
      ${triBtns(p)}</div>`;
  }
  function cardSmall(p, rank) {
    const v = visual(p);
    const t = thumbImg(p);
    return `<div class="card ${S.hidden[p.id] ? "dim" : ""}" data-a="open-id" data-id="${p.id}">
      <div class="thumb ${t ? "" : "text-only"}">${t || esc((p.text || "").slice(0, 160))}${v && v.kind === "video" ? `<span class="play">▶ 영상</span>` : ""}${v && v.gen ? AI_BADGE : ""}</div>
      <div class="small">${rank ? `<span class="rank">${rank}</span> · ` : ""}@${esc(p.author_handle)} · ${esc(kst(p))}${S.saved[p.id] ? " · 저장됨" : ""}${S.liked[p.id] ? " · 관심" : ""}</div>
      <p class="g">${esc(title(p))}</p><p class="gs">${esc(p.gist_ko)}</p>
      <div><span class="pill">${clsLabel(p.class)}</span>${p.promo_suspect ? `<span class="pill warn">홍보성 의심</span>` : ""}${(p.stack || []).slice(0, 2).map((s) => `<span class="pill gray">${esc(s)}</span>`).join("")}</div>
      <div class="nums">좋아요 <b>${num(p.metrics.likes)}</b> · 북마크 <b>${num(p.metrics.bookmarks)}</b> · 리포스트 <b>${num(p.metrics.reposts)}</b></div>
    </div>`;
  }
  function renderCatchup() {
    const d = catchupData();
    const saved = d.list.filter((p) => S.saved[p.id]).length;
    const skipped = d.list.filter((p) => S.hidden[p.id]).length;
    const head = !d.prev ? `처음 왔네 · 전체 ${d.list.length}건`
      : d.freshCount ? `마지막 확인 후 ${ago(d.prev)} · ${d.freshCount}건`
      : `마지막 확인 후 ${ago(d.prev)} · 새 글 없음`;
    $("#view").innerHTML = `<div class="cu-head">${head}</div>
      <p class="small">${d.prev ? `지난 방문 ${fmtTs(d.prev)}. ` : ""}${d.prev && !d.freshCount ? "새 글이 없어서 전체 목록을 보여줘. " : ""}저장 ${saved} · 건너뜀 ${skipped} · 남은 것 ${d.list.length - saved - skipped}</p>
      <section class="sec"><h2>꼭 볼 Top 3</h2><p class="gist">좋아요 + 2×북마크 + 2×리포스트 점수 순, 홍보성 글은 뺐어.</p>
        <div class="top3">${d.top.map((p, i) => cardSmall(p, `${i + 1}위`)).join("")}</div></section>
      ${d.groups.map((g) => `<section class="sec"><h2>${esc(g.theme)} · ${g.items.length}건</h2>${THEME_GIST[g.theme] ? `<p class="gist">${esc(THEME_GIST[g.theme])}</p>` : ""}<div class="box">${g.items.map(rowHTML).join("")}</div></section>`).join("")}
      ${d.weak.length ? `<section class="sec"><button class="toggle-btn" data-a="weak-toggle">약한 신호 ${d.weak.length}건 ${ui.weakOpen ? "▴" : "▾"}</button>
        ${ui.weakOpen ? `<p class="gist" style="margin-top:8px">반응이 낮거나 홍보성이 의심되는 글.</p><div class="box">${d.weak.map(rowHTML).join("")}</div>` : ""}</section>` : ""}`;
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
    $("#view").innerHTML = `<div class="filters">
        ${seg("cls", [["all", `전체<span class="cnt">${POSTS.length}</span>`], ["commercial", `상용 AI<span class="cnt">${POSTS.filter(isComm).length}</span>`], ["open", `오픈소스·로컬<span class="cnt">${POSTS.filter(isOpen).length}</span>`]], b.cls)}
        <select id="catSel" aria-label="분류">${cats.map((c) => `<option ${c === b.cat ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
        ${seg("sort", [["bookmarks", "북마크순"], ["likes", "좋아요순"], ["latest", "최신순"]], b.sort)}
        <button class="toggle-btn" data-a="board-reset">초기화</button></div>
      <p class="small">${shown.length}건 표시 · 저장 ${POSTS.filter((p) => S.saved[p.id]).length} · 숨김 ${POSTS.filter((p) => S.hidden[p.id]).length}</p>
      <div class="grid">${shown.map((p) => cardSmall(p)).join("") || `<p class="empty">조건에 맞는 글이 없어.</p>`}</div>`;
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
  function layoutDetail() {
    const d = document.querySelector(".detail");
    if (!d) return;
    d.querySelectorAll(":scope > .dcol").forEach((c) => { while (c.firstChild) d.appendChild(c.firstChild); c.remove(); });
    const order = ["dmedia", "dmain", "dlinks", "dorig", "drep"];
    order.forEach((id) => { const el = document.getElementById(id); if (el) d.appendChild(el); });
    if (!desktopQ.matches) return;
    if (d.classList.contains("solo")) {
      const left = document.createElement("div"); left.className = "dcol dcol-left";
      const right = document.createElement("div"); right.className = "dcol dcol-right";
      d.appendChild(left); d.appendChild(right);
      const g = (id) => document.getElementById(id);
      [g("dmain"), g("dlinks")].forEach((el) => el && left.appendChild(el));
      [g("dorig"), g("drep")].forEach((el) => el && right.appendChild(el));
      return;
    }
    const g = (id) => document.getElementById(id);
    const h = (el) => (el && el.offsetHeight ? el.offsetHeight : 0);
    const left = document.createElement("div"), right = document.createElement("div");
    left.className = "dcol dcol-left"; right.className = "dcol dcol-right";
    d.appendChild(left); d.appendChild(right);
    [g("dmedia"), g("dlinks"), g("drep")].forEach((el) => el && left.appendChild(el));
    right.appendChild(g("dmain"));
    const leftH = h(g("dmedia")) + h(g("dlinks")) + h(g("drep"));
    const mainH = h(g("dmain")), origH = h(g("dorig"));
    if (leftH >= mainH + 0.35 * origH) right.appendChild(g("dorig")); else left.appendChild(g("dorig"));
  }
  // sticky only when the media fits on screen; a tall media column scrolls normally
  function fitSticky() {
    const m = document.querySelector(".dcol-left");
    if (!m) return;
    m.classList.toggle("nostick", m.offsetHeight > window.innerHeight - 32);
  }
  window.addEventListener("resize", () => { if (ui.openId) { layoutDetail(); fitSticky(); } });
  function renderDetail() {
    const p = BY[ui.openId];
    if (!p) { ui.openId = ""; return render(); }
    const order = detailOrder();
    const i = order.indexOf(p.id);
    const media = (p.media || []).map((m) => {
      if (m.type === "generated") return `<div class="gen-wrap"><img alt="AI가 그린 그림" src="${esc(hf(m.hf_path))}">${AI_BADGE}</div><p class="small">AI 생성 이미지 · 원본 글에 미디어가 없어서 내용을 보고 그린 그림이야${m.generator ? ` (${esc(m.generator)})` : ""}.</p>`;
      if (m.type === "image") return `<img alt="" loading="lazy" src="${esc(hf(m.hf_path) || m.x_url)}" data-fb="${esc(m.x_url)}">`;
      return `<video controls playsinline muted loop preload="metadata" src="${esc(hf(m.hf_path) || m.x_url)}" data-fb="${esc(m.x_url || "")}" poster="${esc(hf(m.poster_hf_path) || m.poster_x_url || "")}"></video>`;
    });
    const imgs = (p.media || []).filter((m) => m.type === "image").length;
    const mt = p.metrics;
    const hasMedia = media.length > 0;
    const linksHTML = (p.links || []).length ? `<h3>관련 링크</h3><div class="lchips wrap">${linkChips(p)}</div>` : "";
    const repliesHTML = (p.top_replies || []).length ? `<h3>댓글 하이라이트</h3><div class="replies">${p.top_replies.map((r) => `<a class="reply" href="${esc(r.url)}" target="_blank" rel="noopener"><div class="rtxt">${esc(r.text)}</div><div class="small">@${esc(r.author)} · ♥ ${num(r.likes)}${r.posted_at ? " · " + esc(fmtTs(ms(r.posted_at))) : ""}</div></a>`).join("")}</div><p class="small">${p.replies_updated_at ? esc(fmtTs(ms(p.replies_updated_at))) + " 기준 · " : ""}좋아요 많은 순, 홍보성·스팸은 뺐어.</p>` : "";
    // desktop: when the left column would otherwise hold only one small piece of media, the metrics move left too
    const metricsLeft = false;
    const metricsHTML = `<h3>반응 <span class="small">(${p.metrics_updated_at ? fmtTs(ms(p.metrics_updated_at)) + " 기준" : ""})</span></h3>
          <div class="metrics">${[["좋아요", mt.likes], ["북마크", mt.bookmarks], ["리포스트", mt.reposts], ["답글", mt.replies], ["인용", mt.quotes]].map(([l, v]) => `<div class="metric"><b>${num(v)}</b><span>${l}</span></div>`).join("")}</div>`;
    $("#view").innerHTML = `<div class="dnav">
        <button class="icon-btn" data-a="back">← 돌아가기</button>
        <button class="icon-btn" data-a="d-prev" ${i <= 0 ? "disabled" : ""}>이전</button>
        <button class="icon-btn" data-a="d-next" ${i < 0 || i >= order.length - 1 ? "disabled" : ""}>다음</button>
        <span class="pos">${i >= 0 ? `${i + 1} / ${order.length}` : ""}</span></div>
      <div class="detail ${hasMedia ? "" : "solo"}">
        <div class="dmedia" id="dmedia">${media.length ? (imgs > 1 ? `<div class="imgs">${media.join("")}</div>` : media.join("")) : ""}</div>
        <div class="dtext" id="dmain">
          <div class="small"><b>${esc(p.author_name || "")}</b> @${esc(p.author_handle)} · X 게시 ${esc(kst(p))} KST · ${esc(p.category || "")}</div>
          <h2>${esc(title(p))}</h2>
          <p class="dgist">${esc(p.gist_ko)}</p>
          <div><span class="pill">${clsLabel(p.class)}</span>${p.promo_suspect ? `<span class="pill warn">홍보성 의심</span>` : ""}${S.liked[p.id] ? `<span class="pill like">관심</span>` : ""}</div>
          <h3>왜 눈에 띄었나</h3><p>${esc(p.why_ko)}</p>
          <h3>쓴 도구</h3><div>${(p.stack || []).map((s) => `<span class="pill gray">${esc(s)}</span>`).join("")}</div>
          ${metricsLeft ? "" : metricsHTML}
          <h3>내 표시</h3>
          <div class="car-controls">
            <button class="icon-btn" data-a="d-like">${S.liked[p.id] ? "♥ 관심 해제" : "♡ 관심"}</button>
            <button class="icon-btn" data-a="d-save">${S.saved[p.id] ? "저장 빼기" : "🔖 저장"}</button>
            <button class="icon-btn" data-a="d-hide">${S.hidden[p.id] ? "숨김 해제" : "숨기기"}</button>
          </div>
        </div>
        <div class="dlinks" id="dlinks">${linksHTML}</div>
        <div class="dorig" id="dorig">
          <h3>원문 (${esc(p.lang || "")})</h3>
          <div class="orig">${cleanText(p.text)}</div>
          <a class="big-link" href="${esc(p.url)}" target="_blank" rel="noopener">X에서 원문 보기 ↗</a>
        </div>
        <div class="drep" id="drep">${metricsLeft ? metricsHTML : ""}${repliesHTML}</div>
      </div>`;
    layoutDetail();
    fitSticky();
    document.querySelectorAll(".detail img, .detail video").forEach((el) => {
      el.addEventListener("load", () => { layoutDetail(); fitSticky(); });
      el.addEventListener("loadedmetadata", () => { layoutDetail(); fitSticky(); });
    });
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
      case "pause": car.paused = !car.paused; el.textContent = car.paused ? "▶" : "❚❚"; break;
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
