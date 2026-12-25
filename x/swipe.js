/* open-pick: shared horizontal touch swipe for the News (/news/) and All (/all/) carousels (Controls Round 1).
 * Same feel as the Built (/) and Papers (/papers/) carousels: touchstart / touchmove / touchend / touchcancel, one finger only.
 * Once the finger has moved ~11px the gesture is locked: mostly vertical -> the page scrolls (and the pull-down gesture keeps working);
 * clearly horizontal (ax > ay * 1.25) -> the slide follows the finger a little (up to 64px, slight fade); diagonal -> left to the page.
 * On release a swipe past 48px, or a quick flick (short and fast), moves to the next / previous slide; a short drag snaps back.
 * The click that ends a real swipe is swallowed so it never opens a tile or presses a button.
 * An inner box that can still scroll sideways in the swipe direction keeps the gesture.
 * Pure helpers are exported for node unit tests (x/tests/controls-swipe.test.js). */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.OPSwipe = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var LOCK = 11, DIST = 48, FLICK = 32, DIAG = 26, RATIO = 1.25, FLICK_MS = 280, FLICK_V = 0.3, FOLLOW = 0.32, FOLLOW_MAX = 64;
  var EDGE_PCT = 0.12, EDGE_MAX = 56;
  var EDGE_SEL = "a, button, input, textarea, select, label, summary, video, audio, [role=button], [role=link], [role=tab], [role=menuitem], [contenteditable], .nw-acts, .nw-acts3, [data-nw-act], .dock, #dock, .chips, #chips, .car-tap, .car-hud, .car-actions, .al-nav, .ps-nav, .pp-act, [data-mk-tool], [data-mk-detail], .adv-pop";
  var lastSwipeAt = 0;

  // Direction lock after the finger moved. Returns "" (undecided), "v" (vertical / diagonal: page keeps it),
  // "inner" (an inner sideways scroller keeps it) or "h" (the carousel takes it).
  function lockOf(dx, dy, inner) {
    var ax = Math.abs(dx), ay = Math.abs(dy);
    if (Math.max(ax, ay) < LOCK) return "";
    if (ay >= ax) return "v";
    if (ax > ay * RATIO) return inner ? "inner" : "h";
    if (Math.max(ax, ay) > DIAG) return "v";
    return "";
  }
  // quick flick: short and fast on average (touchmove events can be coalesced, so no per-move velocity)
  function isFlick(ax, dt) { return dt <= FLICK_MS && ax >= FLICK && ax / Math.max(dt, 1) >= FLICK_V; }
  // release decision: { lock, dx, dy, dt, inner, blocked } -> { go: bool, dir: 1 next | -1 prev | 0, lock }
  function decide(o) {
    var dx = +o.dx || 0, dy = +o.dy || 0, dt = +o.dt || 0;
    var ax = Math.abs(dx), ay = Math.abs(dy);
    var lock = o.lock || "";
    if (!lock && Math.max(ax, ay) >= LOCK) lock = ax > ay * RATIO ? (o.inner ? "inner" : "h") : "v";
    var go = lock === "h" && (ax >= DIST || isFlick(ax, dt)) && ax > ay * RATIO && !o.blocked;
    return { go: go, dir: go ? (dx < 0 ? 1 : -1) : 0, lock: lock };
  }
  function follow(dx) { return Math.max(-FOLLOW_MAX, Math.min(FOLLOW_MAX, dx * FOLLOW)); }
  function followOpacity(dx) { return 1 - Math.min(0.16, Math.abs(dx) / 1000); }

  function innerScrolls(target, card, dx) {
    for (var el = target; el && el !== card && el.nodeType === 1; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 1) {
        var ox = "";
        try { ox = getComputedStyle(el).overflowX; } catch (e) { ox = ""; }
        if (ox === "auto" || ox === "scroll") {
          var max = el.scrollWidth - el.clientWidth;
          if (dx < 0 ? el.scrollLeft < max - 1 : el.scrollLeft > 1) return true;
        }
      }
    }
    return false;
  }

  // bind(host, opts): host gets the touch listeners once.
  // opts: stage(target) -> the element the finger must start on (or null), card(stageEl) -> the element that follows the finger,
  //       blocked() -> true while swiping is off (detail, search, overlays), step(dir), motionOK() -> animate the snap-back
  function bind(host, opts) {
    if (!host || host._opSwipe) return;
    host._opSwipe = true;
    var s = null, swipedAt = 0;
    function motionOK() { try { return opts.motionOK ? opts.motionOK() : true; } catch (e) { return true; } }
    function clear(card, animate) {
      if (!card) return;
      clearTimeout(card._opSwT);
      if (animate && card.isConnected && motionOK()) {
        card.style.transition = "translate .2s cubic-bezier(.2,.8,.2,1), opacity .2s ease";
        card.style.translate = ""; card.style.opacity = "";
        card._opSwT = setTimeout(function () { card.style.transition = ""; card.style.translate = ""; card.style.opacity = ""; }, 240);
      } else { card.style.transition = ""; card.style.translate = ""; card.style.opacity = ""; }
    }
    function abort() { var g = s; s = null; if (g && g.moved) clear(g.card, true); }
    host.addEventListener("touchstart", function (e) {
      if (s) { abort(); return; } // a second finger (pinch) ends the gesture
      if (e.touches.length !== 1 || opts.blocked()) return;
      var t = e.target;
      var stage = opts.stage(t);
      if (!stage || (t.closest && t.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']"))) return;
      var card = opts.card(stage) || stage;
      var p = e.touches[0];
      s = { id: p.identifier, x: p.clientX, y: p.clientY, t: performance.now(), card: card, target: t, lock: "", moved: false };
    }, { passive: true });
    host.addEventListener("touchmove", function (e) {
      if (!s) return;
      if (e.touches.length !== 1) { abort(); return; }
      var p = e.touches[0];
      if (p.identifier !== s.id) return;
      var dx = p.clientX - s.x, dy = p.clientY - s.y;
      if (!s.lock) {
        s.lock = lockOf(dx, dy, false);
        if (s.lock === "h" && innerScrolls(s.target, s.card, dx)) s.lock = "inner";
        if (!s.lock) return;
      }
      if (s.lock !== "h") return;
      if (e.cancelable) e.preventDefault();
      var card = s.card;
      if (!card.isConnected) return;
      if (!s.moved) { clearTimeout(card._opSwT); card.style.transition = ""; }
      s.moved = true;
      card.style.translate = follow(dx).toFixed(1) + "px 0";
      card.style.opacity = String(followOpacity(dx));
    }, { passive: false });
    host.addEventListener("touchend", function (e) {
      var g = s;
      if (!g) return;
      s = null;
      var p = null, list = e.changedTouches || [];
      for (var i = 0; i < list.length; i++) if (list[i].identifier === g.id) p = list[i];
      if (!p) p = list[0];
      var dx = p ? p.clientX - g.x : 0, dy = p ? p.clientY - g.y : 0;
      var dt = performance.now() - g.t;
      var r = decide({ lock: g.lock, dx: dx, dy: dy, dt: dt, inner: innerScrolls(g.target, g.card, dx), blocked: opts.blocked() });
      if (r.go) {
        clear(g.card, false);
        swipedAt = Date.now(); lastSwipeAt = performance.now();
        opts.step(r.dir);
        return;
      }
      if (g.moved) clear(g.card, true);
    });
    host.addEventListener("touchcancel", abort);
    // capture phase: runs before the view's own click handlers
    host.addEventListener("click", function (e) {
      if (swipedAt && Date.now() - swipedAt < 400) { swipedAt = 0; e.preventDefault(); e.stopPropagation(); }
    }, true);
  }


  // ---------- Controls Round 2: horizontal two-finger trackpad swipe (wheel) ----------
  // wheelStep(state, ev) is pure: ev = { dx, dy, t, ctrl, blocked, inner }.
  // Returns { fire: 0 | 1 (next) | -1 (prev), prevent }: prevent = true only when the carousel owns this horizontal wheel event.
  // Inertia lock: after a step, further horizontal wheel events are ignored while the stream keeps coming. The lock ends only
  // when the stream has been quiet for 140ms AND at least 450ms passed since the step, so one flick always moves exactly 1 slide.
  var WH_RATIO = 1.35, WH_ONE = 24, WH_ACC = 36, WH_COOL = 450, WH_QUIET = 140;
  function wheelState() { return { last: 0, acc: 0, locked: false, firedAt: 0 }; }
  function wheelStep(st, ev) {
    var dx = +ev.dx || 0, dy = +ev.dy || 0, t = +ev.t || 0;
    var gap = st.last ? t - st.last : Infinity;
    if (st.locked && gap >= WH_QUIET && t - st.firedAt >= WH_COOL) { st.locked = false; st.acc = 0; }
    else if (!st.locked && gap >= WH_QUIET) st.acc = 0;
    st.last = t;
    if (ev.ctrl || ev.blocked) { st.acc = 0; return { fire: 0, prevent: false }; }
    var ax = Math.abs(dx), ay = Math.abs(dy);
    if (!(ax > ay * WH_RATIO)) { if (!st.locked) st.acc = 0; return { fire: 0, prevent: false }; }
    if (ev.inner) return { fire: 0, prevent: false };
    if (st.locked) return { fire: 0, prevent: true };
    if (st.acc && Math.sign(st.acc) !== Math.sign(dx)) st.acc = 0;
    st.acc += dx;
    if (ax >= WH_ONE || Math.abs(st.acc) >= WH_ACC) {
      var d = ax >= WH_ONE ? dx : st.acc;
      st.locked = true; st.firedAt = t; st.acc = 0;
      // natural scrolling: fingers move left -> deltaX > 0 -> next slide (same as a finger swiping left)
      return { fire: d > 0 ? 1 : -1, prevent: true };
    }
    return { fire: 0, prevent: true };
  }
  function wheelInnerScrolls(target, dx) {
    for (var el = target; el && el.nodeType === 1 && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 1) {
        var ox = "";
        try { ox = getComputedStyle(el).overflowX; } catch (e) { ox = ""; }
        if (ox === "auto" || ox === "scroll") {
          var max = el.scrollWidth - el.clientWidth;
          if (dx > 0 ? el.scrollLeft < max - 1 : el.scrollLeft > 1) return true;
        }
      }
    }
    return false;
  }
  // bindWheel(opts): opts.blocked() -> overlays / board mode, opts.step(dir)
  function bindWheel(opts) {
    var st = wheelState();
    window.addEventListener("wheel", function (e) {
      var k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerWidth : 1;
      var dx = e.deltaX * k, dy = e.deltaY * k;
      var horizontal = Math.abs(dx) > Math.abs(dy) * WH_RATIO;
      var r = wheelStep(st, { dx: dx, dy: dy, t: performance.now(), ctrl: !!(e.ctrlKey || e.metaKey), blocked: !!opts.blocked(), inner: horizontal && wheelInnerScrolls(e.target, dx) });
      if (r.prevent && e.cancelable) e.preventDefault();
      if (r.fire) opts.step(r.fire);
    }, { passive: false });
  }

  // ---------- Controls Round 3: desktop one-key navigation and triage ----------
  // keyAction(ev, ctx) is pure. ev = { key, ctrlKey, metaKey, altKey, shiftKey, isComposing, repeat, tag, editable, onControl }
  // ctx = { active, detail, multi, canUndo } (active: carousel mode; detail: open detail view with no modal/lightbox on top; multi: News slide with 2+ stories; canUndo: an Undo toast is active).
  // Returns "" | "next" | "prev" | "like" | "save" | "hide" | "open" | "undo".
  function keyAction(ev, ctx) {
    if (!ctx || (!ctx.active && !ctx.detail && !ctx.canUndo)) return "";
    if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.isComposing) return "";
    var tag = String(ev.tag || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || ev.editable) return "";
    var k = ev.key;
    if ((k === "z" || k === "u") && ctx.canUndo) return ev.repeat ? "" : "undo";
    if (!ctx.active && !ctx.detail) return "";
    if (k === "j") return "next";
    if (k === "k") return "prev";
    if (!ctx.detail && ctx.multi) return ""; // never guess which of 2-4 News tiles was meant
    if (k === "l") return ev.repeat ? "" : "like";
    if (k === "s") return ev.repeat ? "" : "save";
    if (k === "x") return ev.repeat ? "" : "hide";
    if (ctx.detail) return ""; // already inside detail view
    if (k === "o") return "open";
    if (k === "Enter" && !ev.shiftKey && !ev.onControl) return "open";
    return "";
  }
  function keyEventInfo(e) {
    var t = e.target, tag = t && t.tagName ? t.tagName : "";
    var editable = !!(t && t.closest && t.closest("[contenteditable=''], [contenteditable='true'], [contenteditable]"));
    var onControl = !!(t && t.closest && t.closest("button, a, summary, video, [role=button], [role=menuitem], [tabindex]:not([tabindex='-1'])") && tag !== "BODY" && tag !== "HTML");
    return { key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, shiftKey: e.shiftKey, isComposing: e.isComposing, repeat: e.repeat, tag: tag, editable: editable, onControl: onControl };
  }
  // bindKeys(opts): opts.ctx() -> { active, multi }, opts.run(action)
  function bindKeys(opts) {
    document.addEventListener("keydown", function (e) {
      if (e.defaultPrevented) return;
      var a = keyAction(keyEventInfo(e), opts.ctx());
      if (!a) return;
      e.preventDefault();
      opts.run(a);
    });
  }
  // ---------- Controls Round 6: one-hand left/right edge-tap navigation ----------
  // edgeZone(x, left, width) -> -1 (left strip) | 0 (center / outside) | 1 (right strip).
  // Strip is ~12% of stage width, capped at 56px so wide screens stay unobtrusive.
  function edgeZone(x, left, width) {
    if (!(width > 0)) return 0;
    var rx = x - left;
    if (rx < 0 || rx > width) return 0;
    var strip = Math.min(EDGE_MAX, width * EDGE_PCT);
    if (rx <= strip) return -1;
    if (rx >= width - strip) return 1;
    return 0;
  }
  function edgeBlocked(target, allowSel) {
    if (!target || !target.closest) return false;
    var hit = target.closest(EDGE_SEL);
    if (!hit) return false;
    if (allowSel && hit.matches && hit.matches(allowSel)) return false;
    return true;
  }
  function bindEdgeTap(el, opts) {
    if (!el || !el.addEventListener) return;
    el.addEventListener("click", function (e) {
      if (e.defaultPrevented || (e.button && e.button !== 0)) return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (opts.blocked && opts.blocked()) return;
      if (performance.now() - lastSwipeAt < 400) return;
      if (opts.swiped && opts.swiped()) return;
      try { var sel = window.getSelection && window.getSelection(); if (sel && !sel.isCollapsed && String(sel).trim()) return; } catch (x) { /* ignore */ }
      var stage = opts.stage && opts.stage();
      if (!stage || !stage.contains(e.target)) return;
      var rect = stage.getBoundingClientRect();
      var dir = edgeZone(e.clientX, rect.left, rect.width);
      if (!dir) return;
      if (edgeBlocked(e.target, opts.allowSel)) return;
      e.preventDefault();
      e.stopPropagation();
      opts.step(dir);
    }, true);
  }
  return { LOCK: LOCK, DIST: DIST, FLICK: FLICK, EDGE_PCT: EDGE_PCT, EDGE_MAX: EDGE_MAX, EDGE_SEL: EDGE_SEL, lockOf: lockOf, isFlick: isFlick, decide: decide, follow: follow, followOpacity: followOpacity, innerScrolls: innerScrolls, bind: bind, wheelState: wheelState, wheelStep: wheelStep, wheelInnerScrolls: wheelInnerScrolls, bindWheel: bindWheel, keyAction: keyAction, keyEventInfo: keyEventInfo, bindKeys: bindKeys, edgeZone: edgeZone, edgeBlocked: edgeBlocked, bindEdgeTap: bindEdgeTap, WH_COOL: WH_COOL, WH_QUIET: WH_QUIET };
});
