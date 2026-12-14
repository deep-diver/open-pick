/* open-pick: paper-title eye-catch (NB-621). On a paper poster in the /papers/ carousel and on /all/ paper slides, the title pops in
   one grapheme at a time ("툭툭툭") before the poster's highlight sequence starts (the block walkthrough on /papers/, the section walk on /all/).
   Every grapheme is laid out from the start and only invisible, so nothing moves while it pops. The full title stays available to
   assistive tech (aria-label on the title link / heading). prefers-reduced-motion: the title shows at once.
   Timing: about 5 s for the whole title at the default pace; shortened with a shorter pace (never more than half the pace, so on /all/
   it ends inside the opening overview phase, which lasts 0.6 x pace); a short title never waits longer than 150 ms per grapheme.
   No dependencies; also loads in node for the tests. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.OpenPickTitlePop = api;
})(typeof window !== "undefined" ? window : this, function (root) {
  "use strict";
  var FULL = 5000, MAX_STEP = 150, POP = 380, TAIL = 350, MIN_TOTAL = 1200, DONE_MS = 900;
  function graphemes(s) {
    s = String(s == null ? "" : s);
    try { if (typeof Intl !== "undefined" && Intl.Segmenter) return Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s), function (x) { return x.segment; }); } catch (e) { /* fallback below */ }
    return Array.from(s);
  }
  // pace in seconds (5/10/15/20) -> how long the whole title takes, in ms
  function total(paceSec) {
    var p = Number(paceSec) > 0 ? Number(paceSec) : 10;
    return Math.round(Math.max(MIN_TOTAL, Math.min(FULL, FULL * p / 10, p * 1000 * 0.5)));
  }
  // n popping graphemes over "tot" ms: step between graphemes, capped so short titles pop briskly
  function plan(n, tot) {
    n = Math.max(0, n | 0); tot = Math.max(MIN_TOTAL, Number(tot) || FULL);
    if (n <= 1) return { step: 0, pop: Math.min(POP, tot), span: Math.min(POP, tot) };
    var pop = Math.min(POP, Math.round(tot * 0.25));
    var step = Math.min(MAX_STEP, Math.max(12, (tot - pop) / (n - 1)));
    return { step: step, pop: pop, span: Math.round(step * (n - 1) + pop) };
  }
  var doc = root && root.document;
  function reduced() { try { return !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { return false; } }
  var states = typeof WeakMap === "function" ? new WeakMap() : null;
  function titleOf(post) { return post && post.querySelector ? post.querySelector(".ps-title") : null; }
  function reset(post) {
    var h = titleOf(post); if (!h) return;
    var s = states && states.get(h);
    if (s) { s.timers.forEach(function (t) { clearTimeout(t); }); states.delete(h); }
    if (h.dataset && h.dataset.tpOrig != null) {
      h.innerHTML = h.dataset.tpOrig; delete h.dataset.tpOrig;
      var hd = h.querySelector("a") || h; if (s && s.hadLabel != null) hd.setAttribute("aria-label", s.hadLabel); else hd.removeAttribute("aria-label");
    }
    h.classList.remove("ps-tp-split", "ps-tp-run", "ps-tp-done");
  }
  function splitText(node, out) {
    var kids = Array.prototype.slice.call(node.childNodes);
    for (var i = 0; i < kids.length; i++) {
      var c = kids[i];
      if (c.nodeType === 3) {
        var frag = doc.createDocumentFragment(), word = null, gs = graphemes(c.nodeValue);
        for (var j = 0; j < gs.length; j++) {
          var g = gs[j];
          if (/^\s$/.test(g)) { word = null; frag.appendChild(doc.createTextNode(g)); continue; }
          if (!word) { word = doc.createElement("span"); word.className = "ps-tpw"; word.setAttribute("aria-hidden", "true"); frag.appendChild(word); }
          var sp = doc.createElement("span"); sp.className = "ps-tpc"; sp.textContent = g; word.appendChild(sp); out.push(sp);
        }
        node.replaceChild(frag, c);
      } else if (c.nodeType === 1 && c.tagName !== "svg" && !(c.tagName === "SPAN" && c.classList.contains("ps-tpw"))) splitText(c, out);
    }
  }
  // play on the poster; returns the intro length in ms that the highlight sequence should wait (0 = no intro)
  function play(post, o) {
    o = o || {};
    var h = titleOf(post); if (!h || !doc) return 0;
    reset(post);
    if (o.reduced != null ? o.reduced : reduced()) return 0;
    var tot = total(o.pace);
    var holder0 = h.querySelector("a") || h, hadLabel = holder0.getAttribute("aria-label");
    h.dataset.tpOrig = h.innerHTML;
    var chars = []; splitText(h, chars);
    if (!chars.length) { reset(post); return 0; }
    var holder = h.querySelector("a") || h, full = (h.textContent || "").replace(/\s+/g, " ").trim();
    holder.setAttribute("aria-label", full);
    var p = plan(chars.length, tot), s = { timers: [], hadLabel: hadLabel, holder: holder };
    if (states) states.set(h, s);
    h.style.setProperty("--tp-pop", Math.round(p.pop) + "ms");
    h.classList.add("ps-tp-split");
    var delay0 = Math.max(0, Number(o.delay) || 0);
    chars.forEach(function (c, i) { s.timers.push(setTimeout(function () { c.classList.add("on"); }, Math.round(delay0 + i * p.step))); });
    var end = delay0 + p.span;
    s.timers.push(setTimeout(function () { h.classList.add("ps-tp-done"); }, Math.round(end)));
    // once every grapheme has landed, put the plain title back (same layout, no leftover spans)
    s.timers.push(setTimeout(function () { if (states && states.get(h) === s) { var keep = h.classList.contains("ps-tp-done"); reset(post); if (keep) { h.classList.add("ps-tp-done"); setTimeout(function () { h.classList.remove("ps-tp-done"); }, DONE_MS); } } }, Math.round(end + 120)));
    return tot;
  }
  return { FULL: FULL, MAX_STEP: MAX_STEP, graphemes: graphemes, total: total, plan: plan, play: play, reset: reset, reduced: reduced };
});
