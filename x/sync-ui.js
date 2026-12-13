/* open-pick: the ONE Sync button + Sync dialog, shared by the X view (/, app.js) and the Papers view (/papers, papers.js).
 * Pure rendering (strings in, HTML out) plus the KO/EN copy, so both pages show exactly the same button (avatar, status dot,
 * the admin "P" preview pip) and exactly the same dialog (logins, account, sync now / sign out, preview features, update
 * emails; pwa.js adds the alert / install rows to both). Each page keeps its own data (user_state vs paper_state) and wires
 * the data-sy actions itself. Works in the browser (window.OpenPickSyncUI) and in node (require) for the tests. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.OpenPickSyncUI = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const STR = {
    ko: {
      syncLabel: "동기화", close: "닫기",
      syTitle: "기기끼리 이어 보기",
      syLead: "GitHub나 Google로 로그인하면 폰에서 누른 관심·북마크가 노트북에도 그대로 떠. 로그인 안 해도 지금처럼 이 브라우저에서 다 돼.",
      syLeadIn: "로그인돼 있어. 이 계정으로 연 모든 기기가 같은 표시를 공유해.",
      syRow1: "관심 · 북마크 · 숨김", syNews: "Built와 Papers 표시는 로그인하면 기기끼리 이어져. News 표시는 아직 이 기기에만 저장돼.", syRow2: "본 글 표시", syRow3: "넘김 속도, 언어 선택",
      syLogin: "GitHub로 로그인", syLoginGoogle: "Google로 로그인", syWait: "잠깐만…",
      syPrivacy: "저장되는 건 위 표시 상태뿐이야. 마지막 방문 시각은 기기마다 따로 둬.",
      syNow: "지금 동기화", syLogout: "로그아웃",
      mlTitle: "새 글 소식을 메일로 받을래?", mlLead: "하루 한 번, 아침 8시에 지난 24시간 동안 새로 모은 글만 묶어서 보내. 새 글이 없으면 안 보내.",
      mlCheck: "새 글 업데이트 메일 받기 (하루 한 번)", mlTo: (e) => `받는 주소: ${e}`, mlOk: "확인",
      mlNote: "메일마다 있는 수신 거부 링크나 이 동기화 창에서 언제든 끌 수 있어.",
      pvAdmin: "관리자", pvTitle: "프리뷰 기능", pvSub: "공개 전 기능을 이 브라우저에서만 켜 봐. 다른 사람한테는 안 보여.", pvMaster: "프리뷰 기능 켜기", pvMasterSub: "끄면 모두가 보는 화면 그대로야", pvNone: "지금 프리뷰 중인 기능은 없어.", pvStageTag: "프리뷰", pvOnTag: "프리뷰 켜짐",
      mlRow: "업데이트 메일", mlRowSub: "하루 한 번 · 새 글이 있을 때만", mlOn: "메일 받기를 켰어. 다음 아침 8시부터 받아.", mlOff: "메일 받기를 껐어.", mlFail: "저장하지 못했어. 잠시 뒤 다시 해 봐.",
      syLocal: "로그인 안 됨 · 이 브라우저에만 저장 중", sySyncing: "동기화 중…", syOffline: "오프라인 · 연결되면 자동으로 올릴게", syError: "동기화 실패 · 곧 다시 시도해",
      syDone: (t) => `동기화됨 · ${t} KST`, syDoneNow: "동기화됨", syWelcome: "로그인했어. 표시를 합쳤어", syBye: "로그아웃했어. 이 브라우저의 표시는 그대로 남아 있어.",
      syNotReadyGoogle: "Google 로그인이 아직 준비 중이야. 설정이 끝나면 여기서 바로 쓸 수 있어. 그동안은 GitHub로 로그인하거나 이 브라우저에 저장하면 돼.",
      syNotReady: "GitHub 로그인이 아직 준비 중이야. 설정이 끝나면 여기서 바로 쓸 수 있어. 그동안은 이 브라우저에 저장돼.",
      syNeedNet: "인터넷 연결을 확인하고 다시 눌러줘.", syLoginFail: "로그인을 끝내지 못했어. 잠시 뒤 다시 해봐.",
    },
    en: {
      syncLabel: "Sync", close: "Close",
      syTitle: "Pick up on any device",
      syLead: "Sign in with GitHub or Google and the likes and saves you tap on your phone show up on your laptop too. Without signing in, everything still works in this browser.",
      syLeadIn: "You're signed in. Every device using this account shares the same marks.",
      syRow1: "Likes, saves, hidden posts", syNews: "Built and Papers marks sync across your devices when you're signed in. News marks stay on this device for now.", syRow2: "Seen posts", syRow3: "Auto-advance speed, language",
      syLogin: "Sign in with GitHub", syLoginGoogle: "Sign in with Google", syWait: "One moment…",
      syPrivacy: "Only the marks above are stored. Your last-visit time stays separate on each device.",
      syNow: "Sync now", syLogout: "Sign out",
      mlTitle: "Get new posts by email?", mlLead: "Once a day at 8 AM KST, one email with only the posts added in the last 24 hours. No new posts, no email.",
      mlCheck: "Email me new post updates (once a day)", mlTo: (e) => `Sent to: ${e}`, mlOk: "Done",
      mlNote: "Turn it off any time with the unsubscribe link in each email or here in the Sync dialog.",
      pvAdmin: "Admin", pvTitle: "Preview features", pvSub: "Try features before they are released. Only this browser shows them, nobody else sees them.", pvMaster: "Turn on preview features", pvMasterSub: "Off shows the same site everyone sees", pvNone: "No features in preview right now.", pvStageTag: "Preview", pvOnTag: "Preview on",
      mlRow: "Update emails", mlRowSub: "Once a day · only when there are new posts", mlOn: "Update emails are on. The next one arrives at 8 AM KST.", mlOff: "Update emails are off.", mlFail: "Couldn't save that. Try again in a moment.",
      syLocal: "Signed out · saved in this browser only", sySyncing: "Syncing…", syOffline: "Offline · will upload when you're back", syError: "Sync failed · retrying soon",
      syDone: (t) => `Synced · ${t} KST`, syDoneNow: "Synced", syWelcome: "Signed in. Your marks are merged", syBye: "Signed out. The marks in this browser stay put.",
      syNotReadyGoogle: "Google sign-in isn't switched on yet. Once it is, you can use it right here. Until then, sign in with GitHub or keep your marks in this browser.",
      syNotReady: "GitHub sign-in isn't switched on yet. Once it is, you can use it right here. Until then your marks stay in this browser.",
      syNeedNet: "Check your connection and try again.", syLoginFail: "Couldn't finish signing in. Please try again in a moment.",
    },
  };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const svg = (d, extra) => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" ' + (extra || "") + ">" + d + "</svg>";
  const SYNC_ICON = svg('<path d="M7 18.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9.2a4.7 4.7 0 0 1-.5 9.3H7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9.5 13.5l2.5-2.5 2.5 2.5M12 11v5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>');
  const GH_ICON = svg('<path d="M12 .5a11.5 11.5 0 0 0-3.64 22.4c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5z"/>');
  const GOOGLE_ICON = '<svg class="ic" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
  const PREVIEW_ICON = svg('<path d="M9 3.5h6M10 3.5v5.2L5.2 17a2.4 2.4 0 0 0 2.1 3.5h9.4a2.4 2.4 0 0 0 2.1-3.5L14 8.7V3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.5 14.5h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>');
  const MAIL_ICON = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" fill="none"/><path d="m4 7 8 6 8-6" fill="none"/></svg>`;
  const ICON = {
    heart: svg('<path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.6 4.5 7.1 4.5c2 0 3.5 1.1 4.9 2.9 1.4-1.8 2.9-2.9 4.9-2.9 3.5 0 5.7 3.5 4.4 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"/>'),
    bookmark: svg('<path d="M6.5 3.5h11a1 1 0 0 1 1 1v16l-6.5-4.2-6.5 4.2v-16a1 1 0 0 1 1-1z"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
  };
  const T = (lang) => STR[lang === "en" ? "en" : "ko"];
  const avatarOf = (u) => { const a = u && u.user_metadata && (u.user_metadata.avatar_url || u.user_metadata.picture); return typeof a === "string" && /^https:\/\//.test(a) ? a : ""; };
  const loginOf = (u) => { const m = (u && u.user_metadata) || {}; return String(m.user_name || m.preferred_username || m.name || (u && u.email) || ""); };
  // c = { lang, user, status: local | syncing | synced | offline | error, lastSync (ms) }
  function statusText(c) {
    const L = T(c.lang);
    if (!c.user) return L.syLocal;
    if (c.status === "syncing") return L.sySyncing;
    if (c.status === "offline") return L.syOffline;
    if (c.status === "error") return L.syError;
    return c.lastSync ? L.syDone(new Date(c.lastSync).toLocaleTimeString(c.lang === "en" ? "en-US" : "ko-KR", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Seoul" })) : L.syDoneNow;
  }
  // the admin "P" pip: signed in + admin + preview master switch on
  const pvOn = (c, Flags) => !!(c.user && Flags && Flags.isAdmin() && Flags.master());
  // the header button: { className, label, title, pv, html } (the page patches #syncBtn with it)
  function button(c, Flags) {
    const L = T(c.lang), av = avatarOf(c.user), st = statusText(c), pv = pvOn(c, Flags);
    return {
      className: "sync-btn" + (c.user ? " in" : "") + (pv ? " pv-on" : ""),
      label: L.syncLabel + ": " + st, title: st, pv,
      html: (c.user && av ? '<img class="sb-av" alt="" referrerpolicy="no-referrer" src="' + esc(av) + '">' : SYNC_ICON) + '<span class="sb-t">' + esc(L.syncLabel) + "</span>" +
        (c.user ? '<i class="sdot sd-' + (c.status === "local" ? "ok" : esc(c.status)) + '" aria-hidden="true"></i>' : "") + (pv ? '<span class="pv-pip" aria-hidden="true">P</span>' : ""),
    };
  }
  function paintButton(b, c, Flags, morph) {
    if (!b) return;
    const o = button(c, Flags);
    b.className = o.className;
    b.setAttribute("aria-label", o.label);
    b.title = o.title;
    if (morph) morph(b, o.html); else if (b.innerHTML !== o.html) b.innerHTML = o.html;
  }
  // admin only: master switch + one toggle per preview flag (nothing is rendered for other users)
  function previewPanelHTML(lang, Flags) {
    if (!Flags || !Flags.isAdmin()) return "";
    const L = T(lang), m = Flags.master();
    const rows = Flags.list().map((f) => '<button class="ml-row pv-row" role="switch" aria-checked="' + f.enabled + '" data-sy="pv-flag" data-flag="' + esc(f.name) + '" ' + (m ? "" : "disabled") + '><span class="ml-rt"><b>' + esc(lang === "en" ? f.en : f.ko) + "</b><small>" + esc(lang === "en" ? f.desc_en : f.desc_ko) + '</small></span><span class="ml-sw" aria-hidden="true"><i></i></span></button>').join("");
    return '<div class="pv-panel"><div class="pv-head"><span class="pv-tag">' + PREVIEW_ICON + esc(L.pvStageTag) + "</span><b>" + esc(L.pvTitle) + "</b></div>" +
      '<p class="pv-sub">' + esc(L.pvSub) + "</p>" +
      '<button class="ml-row pv-master" role="switch" aria-checked="' + m + '" data-sy="pv-master"><span class="ml-rt"><b>' + esc(L.pvMaster) + "</b><small>" + esc(L.pvMasterSub) + '</small></span><span class="ml-sw" aria-hidden="true"><i></i></span></button>' +
      (rows || '<p class="pv-none">' + esc(L.pvNone) + "</p>") + "</div>";
  }
  // the one-time "update emails?" question (mail = { check })
  function mailAskHTML(c, mail) {
    const L = T(c.lang), email = c.user && c.user.email, chk = !!(mail && mail.check);
    return '<div class="sm-back"></div><div class="sm-card glass" role="dialog" aria-modal="true" aria-labelledby="smTitle">' +
      '<button class="sm-x" data-sy="close" aria-label="' + esc(L.close) + '">' + ICON.x + "</button>" +
      '<div class="sm-orb ml" aria-hidden="true"><i></i>' + MAIL_ICON + "</div>" +
      '<h2 id="smTitle">' + esc(L.mlTitle) + '</h2><p class="sm-lead">' + esc(L.mlLead) + "</p>" +
      '<button class="ml-check' + (chk ? " on" : "") + '" role="checkbox" aria-checked="' + chk + '" data-sy="ml-check"><span class="ml-box" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span><span class="ml-txt"><b>' + esc(L.mlCheck) + "</b>" + (email ? "<small>" + esc(L.mlTo(email)) + "</small>" : "") + "</span></button>" +
      '<button class="sm-gh ml-ok" data-sy="ml-ok"><span>' + esc(L.mlOk) + "</span></button>" +
      '<p class="sm-note">' + esc(L.mlNote) + "</p></div>";
  }
  // the dialog. c = { lang, user, status, lastSync }, ui = { busy, provider, msg, msgKind, mode }, mail = { row, busy, check }
  function modalHTML(c, ui, mail, Flags) {
    ui = ui || {}; mail = mail || {};
    if (ui.mode === "mail" && c.user) return mailAskHTML(c, mail);
    const L = T(c.lang), u = c.user, av = avatarOf(u), busy = !!ui.busy;
    const rows = [[ICON.heart, L.syRow1], [ICON.bookmark, L.syRow2], [SYNC_ICON, L.syRow3]].map(([ic, tx]) => '<li><span class="sm-ic">' + ic + "</span><span>" + esc(tx) + "</span></li>").join("");
    const body = u
      ? '<div class="sm-user"><span class="sm-av">' + (av ? '<img alt="" referrerpolicy="no-referrer" src="' + esc(av) + '">' : GH_ICON) + "</span>" +
        '<div class="sm-who"><b>' + esc(loginOf(u)) + (Flags && Flags.isAdmin() ? '<em class="pv-admin">' + esc(L.pvAdmin) + "</em>" : "") + '</b><span><i class="sdot sd-' + (c.status === "local" ? "synced" : esc(c.status)) + '" aria-hidden="true"></i>' + esc(statusText(c)) + "</span></div></div>" +
        '<div class="sm-actions"><button class="sm-btn ghost" data-sy="now" ' + (busy || c.status === "syncing" ? "disabled" : "") + ">" + esc(L.syNow) + "</button>" +
        '<button class="sm-btn ghost danger" data-sy="logout" ' + (busy ? "disabled" : "") + ">" + esc(L.syLogout) + "</button></div>" +
        previewPanelHTML(c.lang, Flags) +
        (mail.row ? '<button class="ml-row" role="switch" aria-checked="' + !!mail.row.opted_in + '" data-sy="ml-toggle" ' + (mail.busy ? "disabled" : "") + '><span class="sm-ic">' + MAIL_ICON + '</span><span class="ml-rt"><b>' + esc(L.mlRow) + "</b><small>" + esc(L.mlRowSub) + '</small></span><span class="ml-sw" aria-hidden="true"><i></i></span></button>' : "")
      : '<div class="sm-logins"><button class="sm-gh" data-sy="login" ' + (busy ? "disabled" : "") + ">" + GH_ICON + "<span>" + esc(busy && ui.provider === "github" ? L.syWait : L.syLogin) + "</span></button>" +
        '<button class="sm-gh" data-sy="login-google" ' + (busy ? "disabled" : "") + ">" + GOOGLE_ICON + "<span>" + esc(busy && ui.provider === "google" ? L.syWait : L.syLoginGoogle) + "</span></button></div>" +
        '<p class="sm-note">' + esc(L.syPrivacy) + "</p>";
    return '<div class="sm-back"></div><div class="sm-card glass" role="dialog" aria-modal="true" aria-labelledby="smTitle">' +
      '<button class="sm-x" data-sy="close" aria-label="' + esc(L.close) + '">' + ICON.x + "</button>" +
      '<div class="sm-orb" aria-hidden="true"><i></i>' + SYNC_ICON + "</div>" +
      '<h2 id="smTitle">' + esc(L.syTitle) + '</h2><p class="sm-lead">' + esc(u ? L.syLeadIn : L.syLead) + "</p>" +
      '<ul class="sm-list">' + rows + '</ul><p class="sm-note sm-news">' + esc(L.syNews) + "</p>" + body +
      '<p class="sm-msg ' + esc(ui.msgKind || "") + '" role="status" ' + (ui.msg ? "" : "hidden") + ">" + esc(ui.msg || "") + "</p></div>";
  }
  // Reconcile an element's children with new HTML, touching only what differs (scroll, focus, momentum and loaded images survive)
  function morphAttrs(a, b) {
    for (const at of [...a.attributes]) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
    for (const at of [...b.attributes]) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
  }
  function morphKids(a, b) {
    const ac = a.childNodes, bc = b.childNodes;
    for (let i = 0; i < bc.length; i++) {
      const x = ac[i], y = bc[i];
      if (!x) { a.appendChild(y.cloneNode(true)); continue; }
      if (x.isEqualNode(y)) continue;
      if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) { a.replaceChild(y.cloneNode(true), x); continue; }
      if (x.nodeType === 1) { morphAttrs(x, y); morphKids(x, y); }
      else if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue;
    }
    while (a.childNodes.length > bc.length) a.removeChild(a.lastChild);
  }
  function morphInto(el, html, prep) {
    if (!el.firstChild) { el.innerHTML = html; if (prep) prep(el); return; }
    const t = el.ownerDocument.createElement(el.nodeName === "BUTTON" ? "button" : "div");
    t.innerHTML = html;
    if (prep) prep(t);
    morphKids(el, t);
  }
  // feature flags: a body class per active flag, plus the demo flag's PREVIEW tab (same on every page)
  function applyFlags(doc, Flags, lang) {
    if (!doc || !Flags) return;
    for (const f of Flags.list()) doc.body.classList.toggle("flag-" + f.name, f.active);
    let mk = doc.getElementById("pvMark");
    if (Flags.on("preview-badge-demo")) {
      if (!mk) { mk = doc.createElement("div"); mk.id = "pvMark"; mk.className = "pv-mark"; mk.setAttribute("aria-hidden", "true"); doc.body.appendChild(mk); }
      mk.textContent = T(lang).pvStageTag.toUpperCase() + " · badge-demo";
    } else if (mk) mk.remove();
  }
  // update emails (public.email_prefs, own row only): undefined = unreachable, null = never answered, else { opted_in, lang }
  async function mailLoad(client) {
    const r = await client.from("email_prefs").select("opted_in, lang").maybeSingle();
    if (r.error) return undefined;
    return r.data || null;
  }
  async function mailSet(client, uid, on, lang) {
    const r = await client.from("email_prefs").update({ opted_in: on, lang }).eq("user_id", uid).select("opted_in");
    if (r.error || !r.data || !r.data.length) throw r.error || new Error("none");
    return true;
  }
  return { STR, T, esc, ICON, SYNC_ICON, GH_ICON, GOOGLE_ICON, PREVIEW_ICON, MAIL_ICON, avatarOf, loginOf, statusText, pvOn, button, paintButton, previewPanelHTML, mailAskHTML, modalHTML, morphInto, applyFlags, mailLoad, mailSet };
});
