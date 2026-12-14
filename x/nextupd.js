/* open-pick: "time left until the next update" as a small line at the very bottom of every view (NB-612).
 * Built (/, /built/) and News: the open-pick-x routine every 6 h at 00/06/12/18 KST. Papers: the open-pick-ai routine daily around 09:00 KST.
 * All: whichever of the two comes first. Ticks once a minute (aligned to the minute). Pure helpers are exported for the node tests.
 * The old header pill (#nextUpdRow) stays in the markup but is hidden by CSS on every width; this line replaces it. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(null);
  else factory(root);
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  var KST = 9 * 3600e3, H6 = 6 * 3600e3, DAY = 24 * 3600e3, PAPER_HOUR = 9;
  function viewOf(path) {
    var p = String(path || "/").replace(/^\/open-pick\/x(?=\/|$)/, "");
    var m = p.match(/^\/(built|papers|news|all)(?:\/|$)/);
    return m ? m[1] : "home";
  }
  function next6(now) { var k = now + KST; var into = ((k % H6) + H6) % H6; return now + (H6 - into); }
  function nextDaily(now, hour) { var k = now + KST; var into = (((k - hour * 3600e3) % DAY) + DAY) % DAY; return now + (DAY - into); }
  // { at, kind: "x" | "papers" }
  function nextFor(view, now) {
    if (view === "papers") return { at: nextDaily(now, PAPER_HOUR), kind: "papers" };
    if (view === "all") { var a = next6(now), b = nextDaily(now, PAPER_HOUR); return b < a ? { at: b, kind: "papers" } : { at: a, kind: "x" }; }
    return { at: next6(now), kind: "x" };
  }
  function parts(now, at) { var total = Math.max(1, Math.ceil((at - now) / 60e3)); return { hours: Math.floor(total / 60), mins: total % 60 }; }
  function dur(lang, h, m) {
    if (lang === "en") return (h ? h + "h" : "") + (h && m ? " " : "") + (m || !h ? m + "m" : "");
    return (h ? h + "시간" : "") + (h && m ? " " : "") + (m || !h ? m + "분" : "");
  }
  function slotLabel(at) { var d = new Date(at + KST); return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0"); }
  function text(lang, view, now) {
    var n = nextFor(view, now), p = parts(now, n.at), t = dur(lang, p.hours, p.mins), about = n.kind === "papers";
    var html = lang === "en" ? "Next update in " + (about ? "about " : "") + "<b>" + t + "</b>" : "다음 업데이트까지 " + (about ? "약 " : "") + "<b>" + t + "</b>";
    var slot = slotLabel(n.at);
    var title = lang === "en" ? "Next update " + (about ? "around " : "") + slot + " KST" : "다음 업데이트 " + (about ? "약 " : "") + slot + " KST";
    return { html: html, title: title, at: n.at, kind: n.kind };
  }
  var api = { viewOf: viewOf, nextFor: nextFor, next6: next6, nextDaily: nextDaily, parts: parts, text: text };
  if (!root || !root.document) return api;

  var doc = root.document, timer = 0;
  var ICON = '<svg class="fu-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  function lang() { return doc.documentElement.lang === "en" ? "en" : "ko"; }
  function mount() {
    var foot = doc.getElementById("siteFoot"); if (!foot) return null;
    var el = doc.getElementById("footUpd");
    if (!el) {
      el = doc.createElement("p"); el.id = "footUpd"; el.className = "foot-upd";
      el.innerHTML = ICON + '<span class="fu-t"></span>';
      foot.appendChild(el);
    }
    return el;
  }
  function render() {
    var el = mount(); if (!el) return;
    var t = text(lang(), viewOf(root.location.pathname), Date.now());
    var s = el.querySelector(".fu-t"); if (s.innerHTML !== t.html) s.innerHTML = t.html;
    if (el.title !== t.title) el.title = t.title;
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(function () { render(); schedule(); }, 60e3 - (Date.now() % 60e3) + 50);
  }
  function start() {
    render(); schedule();
    new root.MutationObserver(render).observe(doc.documentElement, { attributes: true, attributeFilter: ["lang"] });
    doc.addEventListener("visibilitychange", function () { if (doc.visibilityState === "visible") { render(); schedule(); } });
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start); else start();
  return api;
});
