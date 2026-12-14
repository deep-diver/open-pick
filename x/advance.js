/* open-pick: per-view auto-advance pace. Each view (Home /, Built /built/, Papers /papers/, News /news/, All /all/) keeps its own value,
   a few presets, remembered in this browser under localStorage "openpick-x-adv:<view>", applied at once and restarting the running timer.
   Changing one view never touches another. 10 s is what every view ran at before, so it stays the default.
   A value left by NB-607's shared "openpick-x-adv" seeds a view the first time that view loads, then that view is on its own.
   This file only owns the setting and the small control; each view keeps its own timer and subscribes with on().
   No dependencies; also loads in node for the tests. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.OpenPickAdvance = api;
})(typeof window !== "undefined" ? window : this, function (root) {
  "use strict";
  var PREFIX = "openpick-x-adv:", LEGACY = "openpick-x-adv", PRESETS = [5, 10, 15, 20], DEFAULT = 10;
  var VIEWS = ["home", "built", "papers", "news", "all"];
  // which view this page is: /papers/..., /news/..., /all/..., /built/... ; everything else (/, /en/, a share page under /p/) is Home
  function viewOf(path) {
    var p = String(path || "/").replace(/^\/open-pick\/x(?=\/|$)/, "");
    for (var i = 1; i < VIEWS.length; i++) { var v = VIEWS[i]; if (p === "/" + v || p.indexOf("/" + v + "/") === 0) return v; }
    return "home";
  }
  var VIEW = viewOf(root.location && root.location.pathname);
  var KEY = PREFIX + VIEW;
  var T = {
    ko: { label: "넘김 속도", btn: function (s) { return "자동 넘김 속도 " + s + "초, 바꾸기"; }, sec: function (n) { return n + "초"; }, hint: "이 화면에만 적용돼" },
    en: { label: "Auto-advance", btn: function (s) { return "Auto-advance speed " + s + " seconds, change"; }, sec: function (n) { return n + "s"; }, hint: "Saved for this view only" }
  };
  var GEAR = '<svg class="adv-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm8.4 4.6l1.6 1.2-1.8 3.1-1.9-.7a7.6 7.6 0 0 1-1.9 1.1l-.3 2h-3.6l-.3-2a7.6 7.6 0 0 1-1.9-1.1l-1.9.7-1.8-3.1 1.6-1.2a7.4 7.4 0 0 1 0-2.2L2.6 9.7l1.8-3.1 1.9.7a7.6 7.6 0 0 1 1.9-1.1l.3-2h3.6l.3 2a7.6 7.6 0 0 1 1.9 1.1l1.9-.7 1.8 3.1-1.6 1.2a7.4 7.4 0 0 1 0 2.2z" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
  var mem = 0, subs = [], open = null, seeded = false;
  function norm(v) { var n = Math.round(Number(v)); return PRESETS.indexOf(n) >= 0 ? n : 0; } // 0 = not one of the presets
  function ls() { try { return root.localStorage || null; } catch (e) { return null; } }
  function readKey(k) { try { var s = ls(); return s ? norm(s.getItem(k)) : 0; } catch (e) { return 0; } }
  // first load of this view with no value of its own: take the old shared value once and store it under this view's key
  function seed() {
    if (seeded) return; seeded = true;
    if (readKey(KEY)) return;
    var old = readKey(LEGACY); if (!old) return;
    try { var s = ls(); if (s) s.setItem(KEY, String(old)); } catch (e) { mem = old; }
  }
  function read() { seed(); return readKey(KEY); }
  function get() { return read() || mem || DEFAULT; }
  function isSet() { return !!read(); }
  function ms() { return get() * 1000; }
  function scale() { return get() / DEFAULT; } // 1 at the default; views whose steps are not one flat slide scale their own timings by it
  function lang(l) { if (l === "ko" || l === "en") return l; try { return String((root.document && root.document.documentElement.lang) || "").slice(0, 2) === "ko" ? "ko" : "en"; } catch (e) { return "en"; } }
  function notify() { var arr = subs.slice(); for (var i = 0; i < arr.length; i++) { try { arr[i](get()); } catch (e) { /* a view's own error never blocks the others */ } } }
  function set(v, o) {
    var n = norm(v); if (!n) return false;
    var was = get(); mem = n; seeded = true;
    try { var s = ls(); if (s) s.setItem(KEY, String(n)); } catch (e) { /* private mode: kept for this page only */ }
    paint();
    if (n !== was && !(o && o.quiet)) notify();
    return true;
  }
  function on(fn) { subs.push(fn); return function () { var i = subs.indexOf(fn); if (i >= 0) subs.splice(i, 1); }; }
  // ---- control markup: variant "chip" (a pill that opens the presets) or "row" (the presets inline, e.g. inside a menu) ----
  function seg(l) { var c = get(); return PRESETS.map(function (n) { return '<button type="button" class="adv-p' + (n === c ? " on" : "") + '" data-adv-set="' + n + '" aria-pressed="' + (n === c) + '">' + T[l].sec(n) + "</button>"; }).join(""); }
  function html(o) {
    o = o || {}; var l = lang(o.lang), t = T[l], c = get(), cls = o.cls ? " " + o.cls : "";
    if (o.variant === "row") return '<div class="adv adv-row' + cls + '" data-adv-lang="' + l + '" role="group" aria-label="' + t.label + '"><span class="adv-l">' + t.label + '</span><div class="adv-seg">' + seg(l) + "</div></div>";
    return '<span class="adv adv-chipw' + cls + '" data-adv-lang="' + l + '"><button type="button" class="adv-chip" data-adv-open aria-haspopup="true" aria-expanded="false" aria-label="' + t.btn(c) + '" title="' + t.label + '">' + GEAR + '<span class="adv-v">' + t.sec(c) + '</span></button>' +
      '<div class="adv-pop" role="group" aria-label="' + t.label + '" hidden><span class="adv-l">' + t.label + '</span><div class="adv-seg">' + seg(l) + '</div><span class="adv-h">' + t.hint + "</span></div></span>";
  }
  // refresh every control on the page after a change (the chip text, which preset is lit)
  function paint() {
    var d = root.document; if (!d || !d.querySelectorAll) return;
    var c = get();
    Array.prototype.forEach.call(d.querySelectorAll(".adv"), function (el) {
      var l = lang(el.getAttribute("data-adv-lang")), t = T[l], v = el.querySelector(".adv-v"), b = el.querySelector(".adv-chip");
      if (v) v.textContent = t.sec(c);
      if (b) b.setAttribute("aria-label", t.btn(c));
      Array.prototype.forEach.call(el.querySelectorAll("[data-adv-set]"), function (p) { var on = Number(p.getAttribute("data-adv-set")) === c; p.classList.toggle("on", on); p.setAttribute("aria-pressed", String(on)); });
    });
  }
  // ---- the pop-up (chip variant): fixed so no clipped ancestor hides it; opens toward the side with room ----
  function isOpen() { if (open && !(open.pop.isConnected && !open.pop.hidden)) open = null; return !!open; }
  function close() {
    if (!open) return; var o = open; open = null; if (root.OpenPickBack) root.OpenPickBack.closed("pace");
    try { o.pop.hidden = true; o.btn.setAttribute("aria-expanded", "false"); o.btn.classList.remove("on"); ["left", "top", "bottom", "right"].forEach(function (k) { o.pop.style.removeProperty(k); }); } catch (e) { /* ignore */ }
  }
  function openFor(btn) {
    var host = btn.closest(".adv"), pop = host && host.querySelector(".adv-pop"); if (!pop) return;
    if (open) close();
    pop.hidden = false; btn.setAttribute("aria-expanded", "true"); btn.classList.add("on");
    var r = btn.getBoundingClientRect(), vw = root.innerWidth || 390, vh = root.innerHeight || 800, w = pop.offsetWidth, h = pop.offsetHeight;
    var left = Math.max(8, Math.min(vw - w - 8, r.right - w)), up = r.top > vh / 2 && r.top - h - 8 > 8;
    pop.style.left = Math.round(left) + "px";
    if (up) { pop.style.bottom = Math.round(vh - r.top + 8) + "px"; pop.style.top = "auto"; pop.classList.add("up"); }
    else { pop.style.top = Math.round(r.bottom + 8) + "px"; pop.style.bottom = "auto"; pop.classList.remove("up"); }
    if (root.OpenPickBack) root.OpenPickBack.open("pace", close);
    open = { pop: pop, btn: btn }; // the views poll isOpen() and hold their timers while it is up
  }
  function wire() {
    var d = root.document; if (!d || !d.addEventListener || wire.done) return; wire.done = true;
    d.addEventListener("click", function (e) {
      var t = e.target; if (!t || !t.closest) return;
      var p = t.closest("[data-adv-set]");
      if (p) { set(p.getAttribute("data-adv-set")); return; }
      var b = t.closest("[data-adv-open]");
      if (b) { if (open && open.btn === b) close(); else openFor(b); return; }
      if (open && !t.closest(".adv-pop")) close();
    }, true);
    d.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen()) { var b = open.btn; close(); try { b.focus({ preventScroll: true }); } catch (x) { /* ignore */ } } });
    if (root.addEventListener) {
      root.addEventListener("resize", function () { close(); });
      root.addEventListener("scroll", function (e) { if (open && !(e.target && e.target.closest && e.target.closest(".adv-pop"))) close(); }, true);
      // another tab of the SAME view changed its pace; other views' keys are ignored
      root.addEventListener("storage", function (e) { if (e && e.key === KEY) { mem = 0; paint(); notify(); } });
    }
  }
  wire();
  return { PREFIX: PREFIX, LEGACY: LEGACY, VIEWS: VIEWS, VIEW: VIEW, KEY: KEY, viewOf: viewOf, PRESETS: PRESETS, DEFAULT: DEFAULT, norm: norm, get: get, ms: ms, scale: scale, isSet: isSet, set: set, on: on, html: html, paint: paint, isOpen: isOpen, close: close, wire: wire, T: T };
});
