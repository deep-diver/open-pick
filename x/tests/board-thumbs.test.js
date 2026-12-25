// node x/tests/board-thumbs.test.js
// Round 17: Built Board video thumbnails with a near-black opening-frame poster get a centered play badge + duration,
// and (when readable) a brighter later frame of the clip.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const X = path.join(__dirname, "..");
const rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };
const src = rd("app.js"), css = rd("app.css");

function dur() {
  const a = src.indexOf("  // Round 17: video length");
  assert.ok(a > 0, "durLabel present");
  const b = src.indexOf("  function cardSmall", a);
  return new Function(src.slice(a, b) + "\nreturn durLabel;")();
}

t("duration label formats m:ss and h:mm:ss, empty when unknown", () => {
  const d = dur();
  assert.strictEqual(d(71.5), "1:12");
  assert.strictEqual(d(105), "1:45");
  assert.strictEqual(d(41.6), "0:42");
  assert.strictEqual(d(3725), "1:02:05");
  assert.strictEqual(d(0), "");
  assert.strictEqual(d(undefined), "");
  assert.strictEqual(d("x"), "");
});

t("board video cards render the play badge, duration and clip URL; image cards do not", () => {
  assert.ok(src.includes('const isVid = !!(v && v.kind === "video" && t);'));
  assert.ok(src.includes('${isVid ? " is-video" : ""}'));
  assert.ok(src.includes('data-vsrc="${esc(v.src)}" data-pid="${esc(p.id)}"'));
  assert.ok(src.includes('<span class="bplay" aria-hidden="true">${ICON.play}${dur ? `<b>${esc(dur)}</b>` : ""}</span>'));
  // the existing "영상" kind tag stays
  assert.ok(src.includes('${v && v.kind === "video" ? `<span class="tag-kind">${ICON.play}${esc(L.video)}</span>` : ""}'));
});

t("frame lift only touches near-black posters, runs lazily one at a time, caches, and keeps the poster on failure", () => {
  assert.ok(src.includes("const LIFT_DARK = 34"));
  assert.ok(src.includes("if (poster >= LIFT_DARK) { lift.cache.set(pid, \"\"); return; }"), "bright posters untouched");
  assert.ok(src.includes("best.luma >= poster + 14 && best.luma >= 26"), "swap only when clearly brighter");
  assert.ok(src.includes("new IntersectionObserver"), "lazy: only thumbs near the viewport");
  assert.ok(src.includes("if (lift.busy) return;"), "one clip at a time");
  assert.ok(src.includes("c.saveData"), "respects Save-Data");
  assert.ok(src.includes('probe.crossOrigin = "anonymous"') && src.includes('vid.crossOrigin = "anonymous"'));
  assert.ok(src.includes('if (ui.mode === "board" || ui.mode === "catchup") scanVideoThumbs();'));
  assert.ok(src.includes("LIFT_TIMES = [1.5, 3, 5, 8]"));
});

t("play badge CSS: centered, non-interactive, faint inner edge on video thumbs", () => {
  assert.ok(/\.bthumb \.bplay \{[^}]*left: 50%; top: 50%[^}]*pointer-events: none/.test(css));
  assert.ok(/\.bthumb\.is-video \{[^}]*box-shadow: inset/.test(css));
});

t("banned word stays out", () => {
  assert.ok(!src.includes("숨기기") && !css.includes("숨기기"));
});

t("versions bumped", () => {
  for (const f of ["index.html", "built/index.html", "news/index.html"]) assert.ok(rd(f).includes("app.js?v=89") && rd(f).includes("app.css?v=70"), f);
});

console.log("board-thumbs: " + n + " tests passed");
