/* open-pick: two-stage pull-down on touch screens (NB-614), shared by /, /built/, /papers/, /news/ and /all/.
 *
 * Pull down from the very top of a view with one finger:
 *   shallow stage (past ~70px)  a chip row with the sections (the same entries and labels as the brand switcher in nav-switch.js) drops in.
 *                               Slide the finger sideways to put a chip under it, release to open that section. Release without
 *                               sliding sideways and the switcher's own menu opens, so the visitor taps the target there.
 *   deep stage (past ~170px)    the panel turns into a refresh hint; release reloads the page (every data fetch of the views uses
 *                               cache: "no-cache", so a reload always revalidates the dataset on Hugging Face).
 *   Below the shallow stage, or after pulling back up past a threshold, releasing does nothing.
 * It never starts when the page (or a scroller under the finger) is not at its very top, when any overlay is open (back-button stack,
 * a locked body, a dialog, the switcher menu), when the first movement is horizontal or upward (carousel swipes keep working),
 * or with a second finger.
 * Detail views (NB-615): it also works inside the detail layer of each view (Built's #p= detail page, News' #n= magazine page, All's News magazine or #p=src:id
 * modal, Papers' evidence / figure sheet) as long as that detail is the only thing open, the scroller under the finger is at its top
 * and the finger starts moving down (scrolling the detail up first, then reversing, is left alone for the rest of that touch).
 * Shallow stage from a detail: a chip opens that section (the detail closes with the page change); the chip of the section you are
 * in returns to its list; release with no sideways move opens the switcher menu (it floats above the detail). Deep stage reloads the
 * same URL, so a detail with its own hash (#p=, #n=) comes back on the same item. Mouse and keyboard are not affected: only touch events are used. The browser's own pull-to-refresh is
 * switched off in app.css (overscroll-behavior-y: contain on coarse pointers) so this is the only one.
 * Pure helpers (thresholds, stage, offset, lock, chip pick, release action) are exported for the node tests; the DOM part runs only in a browser. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(null);
  else root.PullDown = factory(root);
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  var LOCK = 8;      // px of finger travel before the gesture is classified (pull / leave alone)
  var S1 = 70;       // pulled distance (after the lock) that arms stage 1: view change
  var S2 = 170;      // ... that arms stage 2: refresh
  var HYST = 8;      // pulling back this far under a threshold cancels that stage (no flicker around the line)
  var SIDE = 22;     // sideways travel in stage 1 before a chip is highlighted under the finger
  var RES = 0.35;    // the panel moves at this fraction of the finger once it is fully out
  var CAP = 56;      // ... and never more than this far beyond fully out
  var UP = 6;        // upward finger travel that ends the gesture for good (a scroll that was started and then reversed is not a pull)

  // "pull" = downward and mostly vertical; "none" = anything else (the gesture is left alone for good); "" = not decided yet
  function lockOf(dx, dy) {
    var ax = Math.abs(dx), ay = Math.abs(dy);
    if (Math.max(ax, ay) < LOCK) return "";
    return dy > 0 && ay > ax ? "pull" : "none";
  }
  function pulled(dy) { return Math.max(0, dy - LOCK); }
  // 0 nothing, 1 view change, 2 refresh. prev gives the hysteresis: a stage that is already reached is kept until the finger is HYST above its line
  function stageOf(d, prev) {
    prev = prev || 0;
    var a = prev >= 1 ? S1 - HYST : S1, b = prev >= 2 ? S2 - HYST : S2;
    return d >= b ? 2 : d >= a ? 1 : 0;
  }
  // how far the panel is pulled out: 1:1 with the finger until it is fully out (full px) at stage 1, then with resistance
  function offset(d, full) {
    if (d <= 0) return 0;
    if (d <= S1) return d * full / S1;
    return full + Math.min(CAP, (d - S1) * RES);
  }
  // 0..1 progress between stage 1 and stage 2 (the thin bar and the refresh icon)
  function depth(d) { return Math.max(0, Math.min(1, (d - S1) / (S2 - S1))); }
  // the chip (index) nearest to x; rects are { left, right }
  function chipAt(rects, x) {
    var best = -1, bd = 1e9;
    for (var i = 0; i < rects.length; i++) {
      var r = rects[i], dd = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      if (dd < bd) { bd = dd; best = i; }
    }
    return best;
  }
  function sideArmed(x0, x) { return Math.abs(x - x0) >= SIDE; }
  // what a release does. hlId: the highlighted section id or "", activeId: the section of this page
  // inDetail: the pull started inside a detail view, where the chip of the current section leads back to that section's list
  function releaseAction(stage, hlId, activeId, inDetail) {
    if (stage >= 2) return { type: "refresh" };
    if (stage === 1) {
      if (hlId) return hlId === activeId && !inDetail ? { type: "none" } : { type: "go", id: hlId };
      return { type: "picker" };
    }
    return { type: "none" };
  }
  var T = {
    ko: { s0: "더 당기면 뷰 전환", s1: "놓으면 뷰 전환", side: "좌우로 밀어 고르기", open: "놓으면 {x} 열기", here: "지금 보는 뷰야", list: "놓으면 {x} 목록으로", s2: "놓으면 새로고침" },
    en: { s0: "Keep pulling to switch view", s1: "Release to switch view", side: "slide to pick", open: "Release to open {x}", here: "You're already here", list: "Release for the {x} list", s2: "Release to refresh" }
  };
  var api = { UP: UP, LOCK: LOCK, S1: S1, S2: S2, HYST: HYST, SIDE: SIDE, RES: RES, CAP: CAP, T: T, lockOf: lockOf, pulled: pulled, stageOf: stageOf, offset: offset, depth: depth, chipAt: chipAt, sideArmed: sideArmed, releaseAction: releaseAction };
  if (!root || !root.document) return api;

  var doc = root.document, g = null, menuWasOpen = false, panel = null, hintEl, progEl, chipsEl, spinEl, boxEl;
  var STYLE = ".pd-panel{position:fixed;left:0;right:0;top:0;z-index:9000;display:flex;justify-content:center;padding:calc(env(safe-area-inset-top,0px) + 8px) 12px 0;pointer-events:none;transform:translate3d(0,-120%,0);opacity:0;will-change:transform}" +
    ".pd-panel.pd-snap{transition:transform .22s cubic-bezier(.2,.8,.2,1),opacity .18s ease}" +
    ".pd-box{position:relative;width:min(440px,100%);height:64px;box-sizing:border-box;border-radius:18px;background:rgba(14,14,24,.95);border:1px solid rgba(255,255,255,.16);box-shadow:0 16px 40px -12px rgba(0,0,0,.75);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);padding:7px 8px 6px;display:grid;grid-template-rows:30px 1fr;gap:4px;overflow:hidden;color:#e9e9f2;font-family:var(--f-sans,system-ui,sans-serif)}" +
    ".pd-chips{display:flex;gap:6px;transition:opacity .15s ease}" +
    ".pd-chip{flex:1;min-width:0;display:grid;place-items:center;border-radius:12px;font-size:13.5px;font-weight:700;letter-spacing:-.01em;color:#aeb0c4;background:rgba(255,255,255,.06);border:1px solid transparent;white-space:nowrap}" +
    ".pd-chip.cur{color:#fff;border-color:rgba(255,255,255,.3)}" +
    ".pd-chip.hl{color:#0a0a1a;background:var(--acc,#5eead4);border-color:transparent;transform:scale(1.04)}" +
    ".pd-panel[data-stage='0'] .pd-chips{opacity:.45}" +
    ".pd-hint{align-self:center;text-align:center;font-size:12.5px;line-height:1.2;color:#cfd0de;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".pd-hint b{color:#fff;font-weight:700}.pd-hint i{font-style:normal;color:#8d8fa6}" +
    ".pd-spin{position:absolute;left:0;right:0;top:8px;height:30px;display:grid;place-items:center;opacity:0;pointer-events:none}" +
    ".pd-spin svg{width:26px;height:26px;stroke:var(--acc,#5eead4);fill:none;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}" +
    ".pd-panel[data-stage='2'] .pd-chips{opacity:0}.pd-panel[data-stage='2'] .pd-spin{opacity:1}" +
    ".pd-prog{position:absolute;left:0;bottom:0;height:3px;width:0;background:var(--acc,#5eead4);opacity:.85}" +
    ".pd-panel[data-stage='2'] .pd-prog{opacity:1}" +
    "@media (prefers-reduced-motion:reduce){.pd-panel.pd-snap{transition:none}.pd-chip.hl{transform:none}.pd-chips{transition:none}}";

  function lang() { return doc.documentElement.lang === "en" ? "en" : "ko"; }
  function reduced() { try { return root.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function tick(ms) { try { if (root.navigator && root.navigator.vibrate) root.navigator.vibrate(ms); } catch (e) { /* unsupported */ } }
  function cs(el) { try { return root.getComputedStyle(el); } catch (e) { return null; } }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function activeId() {
    var b = doc.getElementById("brandSw"), id = b && b.getAttribute("data-section") || "built";
    return root.NavSwitch ? root.NavSwitch.normId(id) : id;
  }

  // the detail layer on top, if the page shows one: { kind, el (null = the page itself scrolls), own (its id on the back stack, "" = none) }
  function detailLayer() {
    var b = doc.body, el = doc.getElementById("nwModal");
    if (el && el.classList.contains("on")) return { kind: "news", el: el, own: "" };
    el = doc.getElementById("alMd");
    if (el && !el.hidden && el.classList.contains("on") && b.classList.contains("al-md-open")) return { kind: "all", el: el, own: "detail" };
    el = doc.querySelector(".pp-ovl.in");
    if (el && !el.classList.contains("zoomed")) return { kind: "papers", el: el, own: "ovl" }; // a zoomed figure pans sideways and up / down itself
    if (b.classList.contains("is-detail")) {
      if (b.getAttribute("data-feed") === "news") return { kind: "news", el: null, own: "" };
      if (b.getAttribute("data-page") === "all" || b.getAttribute("data-page") === "recap") return { kind: "all", el: null, own: "detail" };
      return { kind: "built", el: null, own: "" };
    }
    return null;
  }
  // an overlay of any kind is open: nothing underneath may react to a pull. L: the detail layer, which is allowed to be open (alone)
  function overlayOpen(L) {
    var B = root.OpenPickBack, depth = B && B.depth ? B.depth() : 0, allowed = L && L.own ? 1 : 0;
    if (depth > allowed) return true;
    if (depth > 0 && allowed && B.top && B.top() !== L.own) return true; // something else (a sheet) sits on the detail's entry
    var N = root.NavSwitch; if (N && N.isOpen && N.isOpen()) return true;
    if (menuWasOpen) return true; // the switcher closes itself on the pointerdown that precedes this touchstart: that touch only dismissed it
    var b = doc.body, h = doc.documentElement;
    if (b.classList.contains("lb-open") || (root.OPMake && root.OPMake.isOpen && root.OPMake.isOpen())) return true;
    if (!L && (b.classList.contains("is-detail") || b.classList.contains("al-md-open") || b.classList.contains("sm-open"))) return true;
    if (L && !L.el && b.classList.contains("sm-open")) return true; // share / sync sheet over a page-scroll detail
    if (!L) { var sb = cs(b), sh = cs(h); if ((sb && sb.overflowY === "hidden") || (sh && sh.overflowY === "hidden")) return true; } // a detail locks the page itself
    var ds = doc.querySelectorAll("dialog[open], [aria-modal='true']:not([hidden])");
    for (var i = 0; i < ds.length; i++) if (!(L && L.el && L.el.contains(ds[i]))) return true;
    return false;
  }
  // the page, and every scroller between the finger and the page, is at its very top. Inside a fixed detail layer only the scrollers
  // inside that layer count (the page behind it may be scrolled anywhere)
  function atTop(target, L) {
    var stop = L && L.el ? L.el : null;
    if (!stop) {
      var se = doc.scrollingElement || doc.documentElement;
      if ((se.scrollTop || 0) > 0 || (root.pageYOffset || 0) > 0) return false;
    }
    for (var el = target; el && el.nodeType === 1 && el !== doc.body && el !== doc.documentElement; el = el.parentElement) {
      if (el.scrollTop > 0) return false;
      if (el === stop) return true;
    }
    return !stop; // the finger is not inside the detail layer
  }
  // false, or the detail layer the pull starts in ({} on a list view)
  function eligible(e) {
    if (!root.NavSwitch || !doc.getElementById("brandSw")) return false;
    if (e.touches.length !== 1) return false;
    var t = e.target;
    if (!t || t.nodeType !== 1) return false;
    if (t.closest && t.closest("input, textarea, select, [contenteditable=''], [contenteditable='true'], #brandSwMenu, .pd-panel")) return false;
    var L = detailLayer();
    if (overlayOpen(L)) return false;
    return atTop(t, L) ? (L || {}) : false;
  }

  function build() {
    if (!doc.getElementById("pdStyle")) { var st = doc.createElement("style"); st.id = "pdStyle"; st.textContent = STYLE; doc.head.appendChild(st); }
    var L = lang(), its = root.NavSwitch.items(activeId(), L, function (n) { try { return !!(root.Flags && root.Flags.on(n)); } catch (e) { return false; } });
    panel = doc.createElement("div"); panel.className = "pd-panel"; panel.setAttribute("aria-hidden", "true"); panel.setAttribute("data-stage", "0");
    panel.innerHTML = '<div class="pd-box"><div class="pd-chips">' + its.map(function (it) {
      return '<span class="pd-chip' + (it.active ? " cur" : "") + '" data-id="' + esc(it.id) + '" data-href="' + esc(it.href) + '">' + esc(it.label) + "</span>";
    }).join("") + '</div><div class="pd-hint"></div><div class="pd-spin"><svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/></svg></div><div class="pd-prog"></div></div>';
    doc.body.appendChild(panel);
    boxEl = panel.firstChild; chipsEl = boxEl.querySelector(".pd-chips"); hintEl = boxEl.querySelector(".pd-hint"); spinEl = boxEl.querySelector(".pd-spin"); progEl = boxEl.querySelector(".pd-prog");
    g.full = panel.offsetHeight || 72; g.chips = Array.prototype.slice.call(chipsEl.children); g.its = its; g.L = L;
  }
  function setHint(stage, hlIdx, armed) {
    var s = T[g.L], h;
    if (stage >= 2) h = "<b>" + esc(s.s2) + "</b>";
    else if (stage === 1) {
      if (hlIdx >= 0) { var it = g.its[hlIdx]; h = it.active ? "<b>" + esc(g.det && g.det.kind ? s.list.replace("{x}", it.label) : s.here) + "</b>" : "<b>" + esc(s.open.replace("{x}", it.label)) + "</b>"; }
      else h = "<b>" + esc(s.s1) + "</b> <i>· " + esc(s.side) + "</i>";
    } else h = esc(s.s0);
    if (hintEl.getAttribute("data-h") !== h) { hintEl.setAttribute("data-h", h); hintEl.innerHTML = h; }
  }
  function paint(d) {
    var off = offset(d, g.full);
    panel.style.opacity = d > 2 ? "1" : "0";
    panel.style.transform = "translate3d(0," + (off - g.full - 8).toFixed(1) + "px,0)";
    progEl.style.width = (d >= S1 - HYST ? depth(d) * 100 : 0).toFixed(1) + "%";
    var dp = depth(d);
    spinEl.firstChild.style.transform = "rotate(" + (g.stage >= 2 ? 180 : Math.round(dp * 160)) + "deg)";
    spinEl.firstChild.style.transition = reduced() ? "none" : "transform .18s ease";
  }
  function setHl(i) {
    if (g.hl === i) return;
    g.hl = i;
    g.chips.forEach(function (c, k) { c.classList.toggle("hl", k === i); });
    if (i >= 0) tick(6);
  }
  function update(d, x) {
    var st = stageOf(d, g.stage);
    if (st !== g.stage) {
      g.stage = st; tick(10);
      panel.setAttribute("data-stage", String(st));
      g.armed = false; g.x1 = x; setHl(-1);
    }
    if (g.stage === 1) {
      if (!g.armed && sideArmed(g.x1, x)) g.armed = true;
      if (g.armed) setHl(chipAt(g.chips.map(function (c) { var r = c.getBoundingClientRect(); return { left: r.left, right: r.right }; }), x));
    }
    setHint(g.stage, g.hl, g.armed);
    paint(d);
  }
  function dismiss(instant, then) {
    var p = panel; panel = null;
    if (!p) { if (then) then(); return; }
    if (instant || reduced()) { if (p.parentNode) p.parentNode.removeChild(p); if (then) then(); return; }
    p.classList.add("pd-snap"); p.style.opacity = "0"; p.style.transform = "translate3d(0,-120%,0)";
    setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); if (then) then(); }, 230);
  }
  function go(href) {
    // a real link click, so lastview.js sees an in-site click to "/" and the page leaves the way the switcher's own links do
    var a = doc.createElement("a"); a.href = href; a.style.display = "none"; doc.body.appendChild(a);
    try { a.click(); } finally { if (a.parentNode) a.parentNode.removeChild(a); }
  }

  function onStart(e) {
    if (g) { end(true); return; }
    var det = eligible(e); if (!det) return;
    var p = e.touches[0];
    g = { det: det, id: p.identifier, x0: p.clientX, y0: p.clientY, lock: "", stage: 0, hl: -1, armed: false, x1: 0, d: 0, last: 0 };
    doc.addEventListener("touchmove", onMove, { passive: false, capture: true });
    doc.addEventListener("touchend", onEnd, true);
    doc.addEventListener("touchcancel", onCancel, true);
  }
  function find(e) { for (var i = 0; i < e.touches.length; i++) if (e.touches[i].identifier === g.id) return e.touches[i]; return null; }
  function onMove(e) {
    if (!g) return;
    if (e.touches.length !== 1) { end(true); return; }
    var p = find(e); if (!p) return;
    var dx = p.clientX - g.x0, dy = p.clientY - g.y0;
    // the finger went up first (a scroll that may already have moved the content): whatever it does next, this touch is not a pull
    if (dy < -UP) { if (g.lock === "pull") { end(true); } else { detach(); g = null; } return; }
    if (!g.lock) {
      g.lock = lockOf(dx, dy);
      if (!g.lock) return;
      if (g.lock === "none") { detach(); g = null; return; }
      try { build(); } catch (er) { detach(); g = null; return; }
    }
    // something scrolled the page under the finger: not a pull any more
    var L = detailLayer();
    if (!!(L && L.kind) !== !!g.det.kind || (L && L.el !== g.det.el) || !atTop(e.target, L) || overlayOpen(L)) { end(true); return; }
    if (e.cancelable) e.preventDefault();
    g.d = pulled(dy); g.last = p.clientX;
    update(g.d, p.clientX);
  }
  function detach() {
    doc.removeEventListener("touchmove", onMove, { passive: false, capture: true });
    doc.removeEventListener("touchend", onEnd, true);
    doc.removeEventListener("touchcancel", onCancel, true);
  }
  function end(cancel) {
    var s = g; g = null; detach();
    if (!s) return;
    if (!panel) return;
    if (cancel) { dismiss(false); return; }
    var hlId = s.hl >= 0 && s.its[s.hl] ? s.its[s.hl].id : "", act = releaseAction(s.stage, hlId, activeId(), !!(s.det && s.det.kind));
    if (act.type === "refresh") {
      panel.setAttribute("data-stage", "2");
      var pn = panel; panel = null;
      var fire = function () { try { root.location.reload(); } catch (e) { /* ignore */ } };
      if (reduced()) fire(); else setTimeout(fire, 140);
      setTimeout(function () { if (pn.parentNode) pn.parentNode.removeChild(pn); }, 4000);
      return;
    }
    if (act.type === "go") {
      var it = null; for (var i = 0; i < s.its.length; i++) if (s.its[i].id === act.id) it = s.its[i];
      dismiss(true); if (it) go(it.href); return;
    }
    if (act.type === "picker") { dismiss(false, function () { try { root.NavSwitch.open(false); } catch (e) { /* ignore */ } }); return; }
    dismiss(false);
  }
  function onEnd(e) {
    if (!g) return;
    for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === g.id) { end(false); return; }
  }
  function onCancel() { end(true); }

  function init() {
    if (doc.documentElement.getAttribute("data-pd")) return;
    doc.documentElement.setAttribute("data-pd", "1");
    // registered before the switcher's own pointerdown listener (it starts on DOMContentLoaded), so this still sees the menu open
    doc.addEventListener("pointerdown", function () { menuWasOpen = !!(root.NavSwitch && root.NavSwitch.isOpen && root.NavSwitch.isOpen()); }, true);
    doc.addEventListener("touchstart", onStart, { passive: true, capture: true });
  }
  api.init = init; api.isActive = function () { return !!g && g.lock === "pull"; };
  init();
  return api;
});
