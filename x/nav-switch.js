/* open-pick: brand section switcher (Built / Papers / News / All), shared by /, /built/, /papers/, /news/ and /all/.
 *
 * Markup lives in each page's header:  <div class="brand brand-sw" id="brandSw" data-section="x|built|papers|news"> ... <button id="brandSwBtn"> ...
 * This script turns the section pill into a dropdown (role="menu") with the sections the visitor may see:
 *   Built (the X builds feed, also data-section="x" on /), Papers, News and All are public (News and All since 2026-12-14). A section with a
 *   preview flag is listed only while that flag is on and carries a Preview tag; none is a preview today, the support stays for future flags.
 * The language comes from <html lang> (every page already keeps it in sync with the KO/EN toggle), so the menu follows it live.
 * Pure helpers (SECTIONS, items) work in node for the unit tests; the DOM part runs only in a browser. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(null);
  else root.NavSwitch = factory(root);
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  var SECTIONS = [
    { id: "built", href: "/", label: "Built", ko: "AI로 진짜 만든 것", en: "What people built with AI" },
    { id: "papers", href: "/papers/", label: "Papers", ko: "에이전틱 AI 논문", en: "Agentic AI papers" },
    { id: "news", href: "/news/", label: "News", ko: "AI 소식·발표·의견", en: "AI news, launches & takes" },
    // NB-603: the unified stream (News + Built + Papers). Its label is All in both languages
    { id: "all", href: "/all/", label: "All", label_ko: "All", label_en: "All", ko: "News·Built·Papers 한 번에", en: "News, Built & Papers together" },
  ];
  // the pill / menu label of a section in a language (only "all" differs between KO and EN)
  function labelOf(s, L) { return (s && (L === "en" ? s.label_en : s.label_ko)) || (s && s.label) || ""; }
  // "x" is the old id of the Builds section (data-section="x" on /)
  function normId(id) { return id === "x" ? "built" : id; }
  var UI = {
    ko: { aria: "섹션 전환", menu: "open-pick 섹션", preview: "프리뷰", home: "open-pick 홈" },
    en: { aria: "Switch section", menu: "open-pick sections", preview: "Preview", home: "open-pick home" }
  };
  function langOf(l) { return l === "en" ? "en" : "ko"; }
  // the entries the menu shows for a page: flagOn(name) says whether a preview flag is on
  function items(active, lang, flagOn) {
    var L = langOf(lang), on = typeof flagOn === "function" ? flagOn : function () { return false; };
    active = normId(active);
    return SECTIONS.filter(function (s) { return !s.flag || on(s.flag) === true; }).map(function (s) {
      return { id: s.id, href: s.href, label: labelOf(s, L), sub: s[L], active: s.id === active, preview: !!s.preview, previewLabel: s.preview ? UI[L].preview : "" };
    });
  }
  var api = { SECTIONS: SECTIONS, UI: UI, items: items, normId: normId, labelOf: labelOf };
  if (!root || !root.document) return api;

  var doc = root.document, box, btn, menu, active = "built", isOpen = false;
  function lang() { return langOf(doc.documentElement.lang); }
  function flagOn(n) { try { return !!(root.Flags && root.Flags.on(n)); } catch (e) { return false; } }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function secOf(id) { id = normId(id); for (var i = 0; i < SECTIONS.length; i++) if (SECTIONS[i].id === id) return SECTIONS[i]; return SECTIONS[0]; }

  function labels() {
    var L = lang(), s = secOf(active), t = btn.querySelector(".bx-t");
    var lb = labelOf(s, L);
    if (t && t.textContent !== lb) t.textContent = lb;
    btn.setAttribute("aria-label", UI[L].aria + ": " + lb);
    var h = box.querySelector(".brand-home"); if (h) h.setAttribute("aria-label", UI[L].home);
    if (menu) menu.setAttribute("aria-label", UI[L].menu);
  }
  function render() {
    var L = lang();
    menu.innerHTML = items(active, L, flagOn).map(function (it) {
      return '<a class="bs-it' + (it.active ? " on" : "") + '" role="menuitem" href="' + it.href + '"' + (it.active ? ' aria-current="page"' : "") + ' data-sec="' + it.id + '">' +
        '<span class="bs-t"><b>' + esc(it.label) + (it.preview ? '<em class="bs-pv"><i aria-hidden="true"></i>' + esc(it.previewLabel) + "</em>" : "") + "</b><small>" + esc(it.sub) + "</small></span>" +
        '<span class="bs-ck" aria-hidden="true">' + (it.active ? "✓" : "") + "</span></a>";
    }).join("");
  }
  function place() {
    if (!isOpen) return;
    var r = btn.getBoundingClientRect(), vw = doc.documentElement.clientWidth, vh = doc.documentElement.clientHeight, w = menu.offsetWidth || 300;
    var left = Math.max(8, Math.min(r.left, vw - w - 8));
    // the pill is not on screen (hidden header, scrolled away, e.g. the menu was opened from a detail view by the pull-down): drop the menu at the top instead
    var gone = !r.width || !r.height || r.bottom < 0 || r.top > vh - 40;
    menu.style.left = Math.round(gone ? Math.max(8, (vw - w) / 2) : left) + "px";
    menu.style.top = Math.round(gone ? 72 : r.bottom + 8) + "px";
  }
  function open(focusLast) {
    if (isOpen) return;
    render(); labels();
    menu.hidden = false; isOpen = true;
    btn.setAttribute("aria-expanded", "true"); box.classList.add("open");
    place();
    var its = menu.querySelectorAll(".bs-it"), cur = menu.querySelector(".bs-it.on");
    var target = focusLast ? its[its.length - 1] : (cur || its[0]);
    if (target) target.focus({ preventScroll: true });
  }
  function close(refocus) {
    if (!isOpen) return;
    isOpen = false; menu.hidden = true;
    btn.setAttribute("aria-expanded", "false"); box.classList.remove("open");
    if (refocus) btn.focus({ preventScroll: true });
  }
  function move(d) {
    var its = Array.prototype.slice.call(menu.querySelectorAll(".bs-it")); if (!its.length) return;
    var i = its.indexOf(doc.activeElement);
    its[(i < 0 ? (d > 0 ? 0 : its.length - 1) : (i + d + its.length) % its.length)].focus({ preventScroll: true });
  }
  function init() {
    box = doc.getElementById("brandSw"); btn = doc.getElementById("brandSwBtn");
    if (!box || !btn || btn.dataset.nsBound) return;
    btn.dataset.nsBound = "1";
    active = normId(box.getAttribute("data-section") || "built");
    menu = doc.createElement("div");
    menu.id = "brandSwMenu"; menu.className = "bs-menu"; menu.setAttribute("role", "menu"); menu.hidden = true;
    btn.setAttribute("aria-haspopup", "menu"); btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", "brandSwMenu");
    doc.body.appendChild(menu);
    labels();
    btn.addEventListener("click", function (e) { e.preventDefault(); if (isOpen) close(false); else open(false); });
    btn.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (isOpen) move(e.key === "ArrowDown" ? 1 : -1); else open(e.key === "ArrowUp"); }
    });
    menu.addEventListener("click", function (e) {
      var a = e.target.closest ? e.target.closest(".bs-it") : null; if (!a) return;
      if (a.classList.contains("on")) { e.preventDefault(); close(true); } else close(false); // another section: let the link navigate
    });
    // while the menu is open it owns Esc, the arrows, Home/End and Tab (capture + stopImmediate: the page behind must not also react)
    doc.addEventListener("keydown", function (e) {
      if (!isOpen) return;
      var k = e.key;
      if (k === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(true); }
      else if (k === "ArrowDown" || k === "ArrowUp") { e.preventDefault(); e.stopImmediatePropagation(); move(k === "ArrowDown" ? 1 : -1); }
      else if (k === "Home" || k === "End") { e.preventDefault(); e.stopImmediatePropagation(); var its = menu.querySelectorAll(".bs-it"); if (its.length) its[k === "Home" ? 0 : its.length - 1].focus({ preventScroll: true }); }
      else if (k === "Tab") close(false);
    }, true);
    doc.addEventListener("pointerdown", function (e) { if (isOpen && !menu.contains(e.target) && !btn.contains(e.target)) close(false); }, true);
    root.addEventListener("resize", place);
    root.addEventListener("scroll", place, true);
    root.addEventListener("pagehide", function () { close(false); });
    // the language toggle of each page sets <html lang>; flag changes (sign-in, master switch) rebuild the entries
    new root.MutationObserver(function () { labels(); if (isOpen) { render(); place(); } }).observe(doc.documentElement, { attributes: true, attributeFilter: ["lang"] });
    if (root.Flags && root.Flags.subscribe) root.Flags.subscribe(function () { if (isOpen) { render(); place(); } });
  }
  api.init = init; api.open = open; api.close = close; api.isOpen = function () { return isOpen; };
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init); else init();
  return api;
});
