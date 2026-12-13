/* open-pick PWA layer: service worker, install prompt, update check, Web Push opt-in.
 * Kept out of app.js on purpose; app.js only calls __opPwa.decorateSyncModal(modal) after it renders the Sync dialog. */
(function () {
  "use strict";
  var SUPABASE = "https://mbubqlrthckqmqmulpfr.supabase.co";
  var SUBSCRIBE_URL = SUPABASE + "/functions/v1/push-subscribe";
  var VAPID_PUBLIC = "BMOf8UPKvTwXzg7n3HzBHFcFk33sx3oiyjx__rRkI617tenD9Ut1lRpjevbR4q327M7hP_ijdC31UgiRmIvK8eg";
  var AUTH_KEY = "sb-mbubqlrthckqmqmulpfr-auth-token";
  var STORE = "openpick-pwa-v1";
  var DAY = 86400000;
  var doc = document, html = doc.documentElement;

  // ---------- helpers ----------
  var lang = function () { return html.lang === "en" ? "en" : "ko"; };
  function load() { try { return JSON.parse(localStorage.getItem(STORE) || "{}") || {}; } catch (e) { return {}; } }
  function save(s) { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch (e) { /* private mode */ } }
  var S = load();
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var ua = navigator.userAgent || "";
  var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var inApp = /FBAN|FBAV|Instagram|Line\/|KAKAOTALK|NAVER\(inapp|; wv\)|Twitter/i.test(ua);
  var standaloneQ = window.matchMedia("(display-mode: standalone), (display-mode: minimal-ui), (display-mode: fullscreen)");
  var isStandalone = function () { return standaloneQ.matches || navigator.standalone === true; };
  function applyMode() { html.classList.toggle("is-standalone", isStandalone()); if (isStandalone() && !S.installed) { S.installed = true; save(S); } }
  applyMode();
  if (standaloneQ.addEventListener) standaloneQ.addEventListener("change", applyMode);

  var T = {
    ko: {
      instTitle: "홈 화면에 추가해봐", instSub: "앱처럼 바로 열리고, 새 사례 알림도 받을 수 있어", instGo: "추가", close: "닫기",
      iosTitle: "홈 화면에 추가해서 앱처럼 써봐", iosStep1: "공유", iosStep2: "홈 화면에 추가", iosOk: "알겠어",
      updText: "새 버전이 있어", updGo: "업데이트",
      pushRow: "새 글 알림", pushSub: "새 사례가 올라오면 알려줘 · 하루 최대 4번", pushOn: "새 글 알림을 켰어. 새 사례가 올라오면 알려줄게.", pushOff: "새 글 알림을 껐어.",
      pushDenied: "브라우저에서 알림이 차단돼 있어. 사이트 설정에서 알림을 허용해줘.", pushDeniedSub: "브라우저 설정에서 차단됨", pushFail: "알림을 켜지 못했어. 잠시 뒤에 다시 해줘.",
      pushIos: "아이폰·아이패드는 홈 화면에 추가한 앱에서만 알림을 받을 수 있어 (iOS 16.4 이상).", pushIosRow: "새 글 알림", pushIosSub: "먼저 홈 화면에 추가해줘 (iOS 16.4+)", pushHow: "추가 방법",
      instRow: "앱으로 설치", instRowSub: "홈 화면에서 바로 열어", instRowDone: "설치했어",
    },
    en: {
      instTitle: "Add to your home screen", instSub: "Opens like an app, and can notify you of new posts", instGo: "Add", close: "Close",
      iosTitle: "Add open-pick to your Home Screen", iosStep1: "Share", iosStep2: "Add to Home Screen", iosOk: "Got it",
      updText: "A new version is ready", updGo: "Update",
      pushRow: "New post alerts", pushSub: "Get a ping when new posts land · at most 4 a day", pushOn: "Alerts are on. We'll ping you when new posts land.", pushOff: "Alerts are off.",
      pushDenied: "Notifications are blocked in your browser. Allow them in the site settings.", pushDeniedSub: "Blocked in browser settings", pushFail: "Couldn't turn alerts on. Try again in a moment.",
      pushIos: "On iPhone and iPad, alerts only work in the app you add to the Home Screen (iOS 16.4 or later).", pushIosRow: "New post alerts", pushIosSub: "Add to Home Screen first (iOS 16.4+)", pushHow: "How to add",
      instRow: "Install the app", instRowSub: "Open it straight from your home screen", instRowDone: "Installed",
    },
  };
  var t = function (k) { return T[lang()][k]; };

  // ---------- manifest language ----------
  function syncManifestLang() {
    var l = doc.querySelector('link[rel="manifest"]');
    if (l) { var want = lang() === "en" ? "/manifest-en.webmanifest" : "/manifest.webmanifest"; if (l.getAttribute("href") !== want) l.setAttribute("href", want); }
  }
  syncManifestLang();

  // ---------- service worker + update check ----------
  var swReg = null;
  var assetSig = function (d) {
    var out = [];
    d.querySelectorAll('script[src], link[rel="stylesheet"][href]').forEach(function (n) {
      var u = n.getAttribute("src") || n.getAttribute("href");
      if (u && !/^(?:https?:)?\/\//.test(u) && /\.(?:js|css)(?:\?|$)/.test(u)) out.push(u);
    });
    return out.sort().join("|");
  };
  var mySig = assetSig(doc);
  var updateReady = false, lastCheck = Date.now(), hiddenAt = 0;
  function checkUpdate(force) {
    if (!navigator.onLine || (!force && Date.now() - lastCheck < 5 * 60000)) return;
    lastCheck = Date.now();
    /* this page's own HTML (/, /papers/ ...), so a page never compares itself against another page's assets */ fetch(location.pathname + "?_=" + Date.now(), { cache: "no-store", credentials: "omit" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (txt) {
      if (!txt) return;
      var d = new DOMParser().parseFromString(txt, "text/html");
      var sig = assetSig(d);
      if (sig && mySig && sig !== mySig) { updateReady = true; offerUpdate(); }
    }).catch(function () { /* offline */ });
    if (swReg) swReg.update().catch(function () {});
  }
  function register() {
    if (!("serviceWorker" in navigator)) return;
    if (!(location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) return;
    if (location.hostname === "deep-diver.github.io") return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).then(function (reg) {
      swReg = reg;
      refreshPushState();
    }).catch(function (e) { console.warn("sw", e && e.message); });
    navigator.serviceWorker.addEventListener("message", function (e) {
      var d = e.data || {};
      if (d.type === "open-url" && d.url) location.href = d.url;
    });
  }
  if (doc.readyState === "complete") register(); else window.addEventListener("load", register);

  function pageBusy() {
    var b = doc.body;
    return !b || b.classList.contains("sm-open") || b.classList.contains("lb-open") || b.classList.contains("is-detail") || !!doc.querySelector(".gd");
  }
  doc.addEventListener("visibilitychange", function () {
    if (doc.visibilityState === "hidden") { hiddenAt = Date.now(); return; }
    var away = hiddenAt ? Date.now() - hiddenAt : 0;
    checkUpdate(away > 5 * 60000);
    // away a long while and a new version is waiting: swap quietly (state lives in storage and the URL hash)
    if (updateReady && away > 20 * 60000 && !pageBusy()) location.reload();
  });
  window.addEventListener("online", function () { checkUpdate(true); });
  setInterval(function () { if (doc.visibilityState === "visible") checkUpdate(false); }, 30 * 60000);

  // ---------- floating cards (install hint, update) ----------
  var card = null, cardKind = "";
  function closeCard(animate) {
    var c = card; if (!c) return;
    card = null; cardKind = "";
    if (animate === false) { c.remove(); return; }
    c.classList.remove("on"); setTimeout(function () { c.remove(); }, 320);
  }
  var RING = '<span class="pwa-ico" aria-hidden="true"><i></i></span>';
  var SHARE_SVG = '<svg class="pwa-share" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3.5M8 7l4-4 4 4"/><path d="M7.5 10.5H6a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6.5a2 2 0 0 0-2-2h-1.5"/></svg>';
  var PLUS_SVG = '<svg class="pwa-plus" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><path d="M12 8v8M8 12h8"/></svg>';
  var X_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  function showCard(kind, inner) {
    if (card) closeCard(false);
    var c = doc.createElement("aside");
    c.className = "pwa-card pwa-" + kind;
    c.setAttribute("role", kind === "upd" ? "status" : "dialog");
    c.innerHTML = inner;
    doc.body.appendChild(c);
    card = c; cardKind = kind;
    requestAnimationFrame(function () { requestAnimationFrame(function () { c.classList.add("on"); }); });
    return c;
  }

  // install prompt: Chrome/Edge/Samsung give beforeinstallprompt; iOS gets a hint
  var deferred = null;
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault(); deferred = e;
    if (S.installed) { S.installed = false; save(S); } // the browser only offers install when the app is not installed (it was uninstalled)
    refreshRows();
  });
  window.addEventListener("appinstalled", function () { S.installed = true; save(S); deferred = null; if (cardKind === "inst") closeCard(); refreshRows(); });

  var sessionStart = Date.now(), actions = 0, lastTap = 0;
  function trackVisit() {
    var d = new Date().toISOString().slice(0, 10);
    S.days = (S.days || []).filter(function (x) { return x !== d; }).concat(d).slice(-14);
    save(S);
  }
  trackVisit();
  doc.addEventListener("pointerup", function (e) {
    var n = Date.now(); if (n - lastTap < 350) return; lastTap = n;
    if (e.target.closest && e.target.closest("#view, #dock, .dock, .sm")) actions++;
  }, { passive: true, capture: true });

  var installable = function () { return !S.installed && !isStandalone() && !inApp && (!!deferred || isIOS); };
  function dismissedFor() { var n = S.dismissed || 0; return n >= 3 ? Infinity : n === 0 ? 0 : n === 1 ? 14 * DAY : 60 * DAY; }
  function eligible() {
    if (!installable() || card) return false;
    if (S.dismissedAt && Date.now() - S.dismissedAt < dismissedFor()) return false;
    if (Date.now() - sessionStart < (typeof S.minDwellMs === "number" ? S.minDwellMs : 20000)) return false;
    var days = (S.days || []).length;
    return (days >= 2 && actions >= 3) || actions >= 10;
  }
  function showInstall() {
    var ios = !deferred;
    var c = ios
      ? showCard("inst", RING + '<div class="pwa-tx"><b>' + esc(t("iosTitle")) + '</b><small class="pwa-steps"><span>' + SHARE_SVG + esc(t("iosStep1")) + '</span><em aria-hidden="true">→</em><span>' + PLUS_SVG + esc(t("iosStep2")) + '</span></small></div><button type="button" class="pwa-x" data-pwa="inst-close" aria-label="' + esc(t("close")) + '">' + X_SVG + '</button>')
      : showCard("inst", RING + '<div class="pwa-tx"><b>' + esc(t("instTitle")) + '</b><small>' + esc(t("instSub")) + '</small></div><button type="button" class="pwa-go" data-pwa="inst-go">' + esc(t("instGo")) + '</button><button type="button" class="pwa-x" data-pwa="inst-close" aria-label="' + esc(t("close")) + '">' + X_SVG + '</button>');
    return c;
  }
  function dismissInstall() { if (card && card.classList.contains("from-row")) return closeCard(); S.dismissed = (S.dismissed || 0) + 1; S.dismissedAt = Date.now(); save(S); closeCard(); }
  function promptInstall() {
    if (!deferred) return Promise.resolve();
    var e = deferred; deferred = null;
    e.prompt();
    return e.userChoice.then(function (r) {
      if (r && r.outcome === "accepted") { S.installed = true; save(S); } else { S.dismissed = (S.dismissed || 0) + 1; S.dismissedAt = Date.now(); save(S); }
    }).catch(function () {}).then(function () { closeCard(); refreshRows(); });
  }
  function offerUpdate() {
    if (cardKind === "inst") return;
    if (card && cardKind === "upd") return;
    if (pageBusy()) { setTimeout(offerUpdate, 8000); return; }
    showCard("upd", '<div class="pwa-tx"><b>' + esc(t("updText")) + '</b></div><button type="button" class="pwa-go" data-pwa="upd-go">' + esc(t("updGo")) + '</button><button type="button" class="pwa-x" data-pwa="upd-close" aria-label="' + esc(t("close")) + '">' + X_SVG + '</button>');
    var mine = card; setTimeout(function () { if (card === mine) closeCard(); }, 15000); // out of the way if ignored; the next check offers it again
  }
  setInterval(function () {
    if (card && cardKind === "inst" && pageBusy()) closeCard(false); // never over a dialog or the viewer
    if (!card && eligible() && !pageBusy() && doc.visibilityState === "visible") showInstall();
  }, 1500);

  // ---------- Web Push ----------
  var pushSupported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  var push = { status: "unknown", msg: "", busy: false }; // off | on | denied | ios | none | unknown
  function u8(s) { var p = "=".repeat((4 - (s.length % 4)) % 4), r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")), o = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) o[i] = r.charCodeAt(i); return o; }
  function sameKey(sub) { try { var k = sub.options && sub.options.applicationServerKey; if (!k) return true; var a = new Uint8Array(k), b = u8(VAPID_PUBLIC); if (a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; } catch (e) { return true; } }
  function bearer() { try { var j = JSON.parse(localStorage.getItem(AUTH_KEY) || "null"); return j && j.access_token ? { Authorization: "Bearer " + j.access_token } : {}; } catch (e) { return {}; } }
  function post(body) {
    return fetch(SUBSCRIBE_URL, { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, bearer()), body: JSON.stringify(body), credentials: "omit" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
  }
  function refreshPushState() {
    if (!pushSupported) { push.status = isIOS && !isStandalone() ? "ios" : "none"; refreshRows(); return Promise.resolve(); }
    if (Notification.permission === "denied") { push.status = "denied"; refreshRows(); return Promise.resolve(); }
    if (!("serviceWorker" in navigator)) { push.status = "none"; refreshRows(); return Promise.resolve(); }
    return navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
      push.status = sub && Notification.permission === "granted" ? "on" : "off";
      if (push.status === "on" && Date.now() - (S.pushSyncedAt || 0) > DAY) { // keep the server row fresh (language, signed-in user)
        post({ action: "subscribe", subscription: sub.toJSON(), lang: lang() }).then(function () { S.pushSyncedAt = Date.now(); save(S); }).catch(function () {});
      }
      refreshRows();
    }).catch(function () { push.status = "off"; refreshRows(); });
  }
  function enablePush() {
    if (push.busy) return; push.busy = true; push.msg = ""; refreshRows();
    var perm = Notification.requestPermission(); // first, inside the tap
    Promise.resolve(perm).then(function (p) {
      if (p !== "granted") { push.status = p === "denied" ? "denied" : "off"; if (p === "denied") push.msg = t("pushDenied"); throw "stop"; }
      return navigator.serviceWorker.ready;
    }).then(function (reg) {
      return reg.pushManager.getSubscription().then(function (sub) {
        if (sub && !sameKey(sub)) return sub.unsubscribe().then(function () { return null; });
        return sub;
      }).then(function (sub) { return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8(VAPID_PUBLIC) }); });
    }).then(function (sub) {
      return post({ action: "subscribe", subscription: sub.toJSON(), lang: lang() }).then(function () { S.pushSyncedAt = Date.now(); save(S); push.status = "on"; push.msg = t("pushOn"); })
        .catch(function (e) { return sub.unsubscribe().catch(function () {}).then(function () { throw e; }); });
    }).catch(function (e) { if (e !== "stop") { push.status = "off"; push.msg = t("pushFail"); console.warn("push", e && e.message || e); } })
      .then(function () { push.busy = false; refreshRows(); });
  }
  function disablePush() {
    if (push.busy) return; push.busy = true; refreshRows();
    navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
      if (!sub) return;
      var ep = sub.endpoint;
      return sub.unsubscribe().then(function () { return post({ action: "unsubscribe", endpoint: ep }).catch(function () {}); });
    }).then(function () { push.status = "off"; push.msg = t("pushOff"); }).catch(function () { push.status = "off"; })
      .then(function () { push.busy = false; refreshRows(); });
  }
  // the site language also picks the language of the pushes
  new MutationObserver(function () {
    syncManifestLang();
    if (push.status === "on" && pushSupported) navigator.serviceWorker.ready.then(function (r) { return r.pushManager.getSubscription(); }).then(function (sub) { if (sub) post({ action: "update", endpoint: sub.endpoint, lang: lang() }).catch(function () {}); });
  }).observe(html, { attributes: true, attributeFilter: ["lang"] });

  // ---------- rows inside the Sync dialog ----------
  var BELL = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9.5a6 6 0 0 1 12 0c0 5.2 2 6.5 2 6.5H4s2-1.3 2-6.5z"/><path d="M10 19.5a2 2 0 0 0 4 0"/></svg>';
  function pushRowHTML() {
    var s = push.status;
    if (s === "none" || s === "unknown") return "";
    if (s === "ios") return '<button type="button" class="ml-row pwa-row" data-pwa="ios-how"><span class="sm-ic">' + BELL + '</span><span class="ml-rt"><b>' + esc(t("pushIosRow")) + '</b><small>' + esc(t("pushIosSub")) + '</small></span><span class="pwa-chip">' + esc(t("pushHow")) + '</span></button>';
    var denied = s === "denied";
    return '<button type="button" class="ml-row pwa-row" role="switch" aria-checked="' + (s === "on") + '" data-pwa="push-toggle"' + (push.busy || denied ? " disabled" : "") + '><span class="sm-ic">' + BELL + '</span><span class="ml-rt"><b>' + esc(t("pushRow")) + '</b><small>' + esc(denied ? t("pushDeniedSub") : t("pushSub")) + '</small></span><span class="ml-sw" aria-hidden="true"><i></i></span></button>';
  }
  function installRowHTML() {
    if (isStandalone() || inApp) return "";
    if (S.installed) return '<div class="ml-row pwa-row pwa-done"><span class="sm-ic">' + PLUS_SVG + '</span><span class="ml-rt"><b>' + esc(t("instRow")) + '</b><small>' + esc(t("instRowDone")) + '</small></span></div>';
    if (!deferred && !isIOS) return "";
    return '<button type="button" class="ml-row pwa-row" data-pwa="' + (deferred ? "inst-go-row" : "ios-how") + '"><span class="sm-ic">' + PLUS_SVG + '</span><span class="ml-rt"><b>' + esc(t("instRow")) + '</b><small>' + esc(t("instRowSub")) + '</small></span><span class="pwa-chip">' + esc(deferred ? t("instGo") : t("pushHow")) + '</span></button>';
  }
  function decorate(m) {
    if (!m || m.querySelector("[data-pwa-wrap]")) return;
    var anchor = m.querySelector(".sm-msg"); if (!anchor) return;
    var wrap = doc.createElement("div");
    wrap.setAttribute("data-pwa-wrap", ""); wrap.className = "pwa-rows";
    wrap.innerHTML = pushRowHTML() + installRowHTML() + (push.msg ? '<p class="pwa-msg" role="status">' + esc(push.msg) + '</p>' : "");
    if (!wrap.firstChild) return;
    anchor.parentNode.insertBefore(wrap, anchor);
  }
  function refreshRows() {
    // the app patches the open dialog in place (no rebuild, so the scroll position stays); it calls decorate() on the new markup itself
    if (window.__opSyncRender) { window.__opSyncRender(); return; }
    var m = doc.getElementById("syncModal"); if (!m) return;
    var old = m.querySelector("[data-pwa-wrap]"); if (old) old.remove();
    if (!m.hidden) decorate(m);
  }
  doc.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-pwa]"); if (!a) return;
    var k = a.getAttribute("data-pwa");
    if (k === "push-toggle") { if (push.status === "on") disablePush(); else enablePush(); }
    else if (k === "inst-go" || k === "inst-go-row") promptInstall();
    else if (k === "inst-close") dismissInstall();
    else if (k === "upd-go") location.reload();
    else if (k === "upd-close") closeCard();
    else if (k === "ios-how") { var sm = doc.querySelector("#syncModal .sm-x"); if (sm) sm.click(); setTimeout(function () { if (!card || cardKind !== "inst") { var c = showInstall(); if (c) c.classList.add("from-row"); } }, 350); }
  });

  window.__opPwa = { decorateSyncModal: decorate, refresh: refreshRows, _state: function () { return { S: S, push: push, actions: actions, deferred: !!deferred, installable: installable(), eligible: eligible() }; }, _showInstall: showInstall, _checkUpdate: function () { checkUpdate(true); } };
})();
