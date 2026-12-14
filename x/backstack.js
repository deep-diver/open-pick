/* open-pick back-button stack (NB-609)
 * Every overlay (detail modal, share sheet, finder, guide, sync dialog, pace popup, ...) registers here when it opens. That pushes one
 * history entry with the same URL, so the phone's / browser's Back button closes only that overlay and lands on the exact screen
 * (and slide) underneath. Closing an overlay with its own X / Esc / outside tap pops its entry again, so no stray entries are left.
 *
 *   OpenPickBack.open(id, close)  an overlay just opened; close() is called when the user presses Back
 *   OpenPickBack.adopt(id, close) same, for an overlay that already owns the current entry (after seed())
 *   OpenPickBack.closed(id)       the overlay was closed by its own control (does nothing when Back closed it)
 *   OpenPickBack.back()           history.back() for detail routes: later opens / navigation wait for it
 *   OpenPickBack.drop(id)         forget an overlay without touching history (its entry is already gone)
 *   OpenPickBack.after(fn)        run fn once a pending history.back() from closed() has settled (before navigating on)
 *   OpenPickBack.seed(re)         a deep link (#p=, #n=, #car=) gets one base entry behind it, so Back returns to the view itself;
 *                                 true when the detail entry is now "ours" (closing it should call history.back())
 *   OpenPickBack.depth()          number of open overlays
 *   OpenPickBack.top()            id of the topmost live overlay ("" when none): lets the pull-down tell a detail from a sheet on top of it
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.OpenPickBack = api;
})(typeof window !== "undefined" ? window : null, function (root) {
  "use strict";
  var KEY = "opb";
  var stack = [];       // [{ id, close }] oldest first
  var pending = 0;      // history.back() calls issued by closed() that have not produced their popstate yet
  var waiters = [];
  var hist = function () { return root && root.history; };

  function find(id) { for (var i = stack.length - 1; i >= 0; i--) if (stack[i].id === id && !stack[i].dead) return i; return -1; }
  // entries of overlays that were closed while another overlay sat on top of them: popped once everything above them is gone
  function sweepDead() { var n = 0; while (stack.length && stack[stack.length - 1].dead) { stack.pop(); n++; } for (var i = 0; i < n; i++) back(); }
  function flush() { if (pending > 0) return; var w = waiters; waiters = []; w.forEach(function (f) { try { f(); } catch (e) { /* ignore */ } }); }

  var queued = {}; // overlays that opened while a pop from closed() was still in flight: registered once it has settled
  function open(id, close) {
    var i = find(id);
    if (i >= 0) { stack[i].close = close; return false; }
    if (pending > 0) { queued[id] = true; waiters.push(function () { if (queued[id]) { delete queued[id]; open(id, close); } }); return false; }
    var h = hist(); if (!h) return false;
    try {
      var s = {}; var cur = h.state; if (cur && typeof cur === "object") for (var k in cur) s[k] = cur[k];
      s[KEY] = id;
      h.pushState(s, "", root.location.href);
    } catch (e) { return false; }
    stack.push({ id: id, close: close });
    return true;
  }

  // history.back() that the stack knows about, so overlays opening / navigation right after it wait until it has settled
  function back() {
    var h = hist(); if (!h) return;
    pending++;
    try { h.back(); } catch (e) { pending--; return; }
    setTimeout(function () { if (pending > 0) { pending = 0; flush(); } }, 1500);
  }

  function closed(id) {
    if (queued[id]) { delete queued[id]; return; }
    var i = find(id); if (i < 0) return;
    if (i !== stack.length - 1) { stack[i].dead = true; return; } // closed from underneath another overlay: its entry goes with the overlay above
    stack.pop();
    back(); sweepDead(); // if the browser never reports the pop (nothing to go back to), back() lets go after 1.5 s
  }

  // forget an overlay whose history entry is already gone (the hash changed under it): no history.back()
  function drop(id) { if (queued[id]) delete queued[id]; var i = find(id); if (i >= 0) stack.splice(i, 1); }
  function busy() { return pending > 0; }

  function after(fn) { if (pending > 0) waiters.push(fn); else fn(); }

  function onPop() {
    if (pending > 0) { pending--; flush(); return; }
    var h = hist(), st = h && h.state, mark = st && typeof st === "object" ? st[KEY] : null;
    if (stack.length) {
      var top = stack[stack.length - 1];
      if (top.dead) { stack.pop(); sweepDead(); return; }
      if (mark === top.id) return; // still on the overlay's own entry (forward / reload of it): nothing to close
      stack.pop();
      try { top.close({ fromPop: true }); } catch (e) { /* ignore */ }
      sweepDead();
      return;
    }
    // a forward step into an entry whose overlay is gone: step back out again instead of showing nothing
    if (mark) { pending++; try { h.back(); } catch (e) { pending--; } }
  }

  // an overlay that already owns the current history entry (a seeded deep link): register it without pushing another one
  function adopt(id, close) { var i = find(id); if (i >= 0) { stack[i].close = close; return; } stack.push({ id: id, close: close }); }

  // a deep link opened straight on a detail route: put the bare view URL behind it so Back lands on the view, not on the previous site
  function seed(re) {
    var h = hist(), L = root && root.location; if (!h || !L) return false;
    var hash = L.hash || ""; if (!re.test(hash)) return false;
    var st = h.state && typeof h.state === "object" ? h.state : null;
    if (st && st.opbDeep) return true; // already seeded (reload of the seeded entry)
    var nav = null;
    try { nav = (root.performance.getEntriesByType("navigation")[0] || {}).type; } catch (e) { /* ignore */ }
    if (nav && nav !== "navigate") return false; // reload / back-forward onto an older entry: leave it alone
    try {
      h.replaceState({ opbBase: 1 }, "", L.pathname + L.search);
      h.pushState({ opbDeep: 1 }, "", L.pathname + L.search + hash);
      return true;
    } catch (e) { return false; }
  }

  if (root && root.addEventListener) {
    root.addEventListener("popstate", onPop);
    // a reload on an overlay entry: the overlay is gone, drop the marker so Back / Forward do not bounce
    try { var s0 = root.history.state; if (s0 && typeof s0 === "object" && s0[KEY]) { var c = {}; for (var k in s0) if (k !== KEY) c[k] = s0[k]; root.history.replaceState(c, "", root.location.href); } } catch (e) { /* ignore */ }
  }
  return { open: open, drop: drop, busy: busy, adopt: adopt, closed: closed, back: back, after: after, seed: seed, depth: function () { return stack.length; }, top: function () { for (var i = stack.length - 1; i >= 0; i--) if (!stack[i].dead) return stack[i].id; return ""; }, _reset: function () { stack = []; pending = 0; waiters = []; queued = {}; } };
});
