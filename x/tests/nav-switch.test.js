// node x/tests/nav-switch.test.js
const assert = require("assert");
const fs = require("fs"), path = require("path");
const X = path.join(__dirname, "..");
const rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");
const N = require("../nav-switch.js");
const Flags = require("../flags.js");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };

const PAGES = [["x", "index.html", "Built"], ["papers", "papers/index.html", "Papers"], ["built", "built/index.html", "Built"], ["news", "news/index.html", "News"], ["all", "all/index.html", "All"]];
const ids = (l) => l.map((i) => i.id);
const off = () => false, allOn = () => true;

t("every page carries the brand section switcher with the right active section", () => {
  for (const [sec, file, label] of PAGES) {
    const html = rd(file);
    assert.ok(html.includes('id="brandSw"') && html.includes('data-section="' + sec + '"'), file + " switcher root");
    assert.ok(/<a class="brand-home" href="\/"/.test(html), file + " logo + name still link home (/)");
    const btn = html.match(/<button[^>]*id="brandSwBtn"[^>]*>/)[0];
    assert.ok(/aria-haspopup="menu"/.test(btn) && /aria-expanded="false"/.test(btn) && /aria-controls="brandSwMenu"/.test(btn), file + " button aria");
    assert.ok(html.includes('<span class="bx-t">' + label + "</span>") && html.includes('class="bx-chev"'), file + " pill label + chevron");
    assert.strictEqual((html.match(/id="brandSw"/g) || []).length, 1);
    assert.ok(!/<a class="brand"/.test(html), file + " old single-link brand is gone");
  }
});
t("every page loads the shared script and the bumped assets", () => {
  for (const [, file] of PAGES) { const h = rd(file); assert.ok(/nav-switch\.js\?v=8/.test(h) && /app\.css\?v=68/.test(h), file); assert.ok(/flags\.js\?v=10[\s\S]*nav-switch\.js\?v=8/.test(h), file + " flags.js first"); }
  assert.ok(/nav-switch\.js\?v=8[\s\S]*app\.js\?v=81/.test(rd("index.html")), "home: before app.js");
  assert.ok(/papers\.css\?v=51/.test(rd("papers/index.html")) && /papers\.js\?v=57/.test(rd("papers/index.html")));
});
t("NB-611: News and All are public: the switcher lists Built, Papers, News and All on every page, in both languages, whatever the preview flags say", () => {
  for (const sec of ["x", "built", "papers", "news", "all"]) for (const lang of ["ko", "en"]) for (const f of [off, undefined, (n) => n !== "newsFeed" && n !== "unifiedFeed"]) {
    const l = N.items(sec, lang, f); assert.deepStrictEqual(ids(l), ["built", "papers", "news", "all"], sec + lang);
    assert.ok(l.every((i) => !i.preview && i.previewLabel === ""), "no preview tag on public sections");
    if (sec !== "news" && sec !== "all") { assert.strictEqual(l.filter((i) => i.active).length, 1); assert.strictEqual(l.find((i) => i.active).id, sec === "x" ? "built" : sec); }
  }
  assert.deepStrictEqual(N.items("papers", "ko", off).map((i) => i.href), ["/", "/papers/", "/news/", "/all/"]);
  assert.deepStrictEqual(N.SECTIONS.map((s) => s.id), ["built", "papers", "news", "all"]);
  assert.strictEqual(N.normId("x"), "built", "data-section=x on / is the Built section");
});
t("NB-611: no Preview tag on News or All any more", () => {
  for (const sec of ["x", "built", "papers", "news", "all"]) for (const lang of ["ko", "en"]) {
    const l = N.items(sec, lang, allOn); assert.deepStrictEqual(ids(l), ["built", "papers", "news", "all"], sec + lang);
    assert.deepStrictEqual(l.map((i) => i.preview), [false, false, false, false]);
    assert.strictEqual(l[2].previewLabel, "");
    assert.strictEqual(l[3].previewLabel, "");
    assert.strictEqual(l[3].label, "All");
    assert.strictEqual(l.find((i) => i.active).id, sec === "x" ? "built" : sec);
  }
  assert.deepStrictEqual(N.items("news", "en", allOn).map((i) => i.href), ["/", "/papers/", "/news/", "/all/"]);
  assert.deepStrictEqual(ids(N.items("built", "ko", (n) => n === "unifiedFeed")), ["built", "papers", "news", "all"], "no flag gates the list");
  assert.ok(N.SECTIONS.every((s) => !s.flag && !s.preview), "no section carries a flag or preview tag");
});
t("KO and EN labels exist for every item; labels are Built / Papers / News / All", () => {
  const ko = N.items("x", "ko", allOn), en = N.items("x", "en", allOn);
  assert.deepStrictEqual(ko.map((i) => i.sub), ["AI로 진짜 만든 것", "에이전틱 AI 논문", "AI 소식·발표·의견", "News·Built·Papers 한 번에"]);
  assert.deepStrictEqual(en.map((i) => i.sub), ["What people built with AI", "Agentic AI papers", "AI news, launches & takes", "News, Built & Papers together"]);
  assert.deepStrictEqual(ko.map((i) => i.label), ["Built", "Papers", "News", "All"]);
  assert.deepStrictEqual(en.map((i) => i.label), ["Built", "Papers", "News", "All"]);
  assert.deepStrictEqual(Object.keys(N.UI.ko).sort(), Object.keys(N.UI.en).sort());
  for (const l of ["ko", "en"]) for (const k of Object.keys(N.UI[l])) assert.ok(N.UI[l][k]);
  assert.deepStrictEqual(N.items("x", "fr", off).map((i) => i.sub), N.items("x", "ko", off).map((i) => i.sub), "unknown language falls back to KO");
});
t("NB-611: with the real flags.js, News and All are listed for everyone (visitor, admin, signed out)", () => {
  const f = (name) => Flags.on(name);
  Flags._reset(); Flags.init("");
  assert.deepStrictEqual(ids(N.items("x", "ko", f)), ["built", "papers", "news", "all"], "normal visitor");
  Flags.setMaster(true); assert.deepStrictEqual(ids(N.items("x", "ko", f)), ["built", "papers", "news", "all"], "master stored on, not admin");
  Flags.setAdmin(true, "u1"); assert.deepStrictEqual(ids(N.items("papers", "en", f)), ["built", "papers", "news", "all"], "admin + master");
  Flags.setFlag("unifiedFeed", false); assert.deepStrictEqual(ids(N.items("papers", "en", f)), ["built", "papers", "news", "all"], "unifiedFeed toggled off: still listed, public");
  Flags.setFlag("newsFeed", false); assert.deepStrictEqual(ids(N.items("papers", "en", f)), ["built", "papers", "news", "all"], "flag toggled off: still listed");
  Flags.setFlag("unifiedFeed", true);
  Flags.setFlag("newsFeed", true); Flags.setMaster(false); assert.deepStrictEqual(ids(N.items("papers", "en", f)), ["built", "papers", "news", "all"], "master off: still listed");
  Flags.setMaster(true); Flags.setAdmin(false); assert.deepStrictEqual(ids(N.items("x", "en", f)), ["built", "papers", "news", "all"], "signed out");
  Flags._reset();
});
t("interaction contract is in the script: menu role, aria-expanded, Esc / arrows / outside click, live lang + flag updates", () => {
  const s = rd("nav-switch.js");
  for (const k of ['"menu"', '"role", "menu"', "aria-expanded", '"Escape"', '"ArrowDown"', '"ArrowUp"', "pointerdown", "MutationObserver", "attributeFilter: [\"lang\"]", "Flags.subscribe", "aria-current"]) assert.ok(s.includes(k), k);
  assert.ok(s.includes('role="menuitem"'), "items are menu items");
  assert.ok(!/Flags\.(setAdmin|setMaster|setFlag|init)/.test(s), "the switcher only reads flags");
});
t("preview strip no longer overlaps the header: compact pill and the header starts below it", () => {
  const css = rd("app.css");
  const mark = css.match(/\.pv-mark \{[^}]*\}/)[0];
  assert.ok(/line-height: 1\.2/.test(mark) && /padding: 1px 12px 2px/.test(mark), "compact: ~16px tall");
  const m = css.match(/body\.flag-preview-badge-demo \.hero \{ padding-top: (\d+)px; \}/); assert.ok(m && +m[1] >= 22, "header clears the strip");
});
t("shared look lives in app.css; the Papers pill keeps its accent; papers.css no longer sets the pill padding", () => {
  const css = rd("app.css");
  for (const k of [".bx-btn", ".bx-chev", ".bs-menu", ".bs-it.on", ".bs-pv", 'data-section="papers"', "backdrop-filter: blur(26px)"]) assert.ok(css.includes(k), k);
  assert.ok(!/\.pp-bx \{[^}]*padding/.test(rd("papers/papers.css")));
});
t("the home page has no separate Papers pill any more: the switcher is the only way in", () => {
  const app = rd("app.js"), css = rd("app.css");
  assert.ok(!/ppEntry|syncPapersEntry|pp-entry|PP_ENTRY/.test(app + css), "no #ppEntry pill on /");
  assert.ok(!/id="ppEntry"/.test(rd("index.html")));
});
t("the removed preview section is gone from the whole site: no files, flags, links, styles or strings left", () => {
  const gone = "recipes";
  assert.ok(!fs.existsSync(path.join(X, gone)) && !fs.existsSync(path.join(__dirname, gone + ".test.js")), "directory and test deleted");
  const files = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (!/^(p|og|icons|tools|tests)$/.test(e.name)) walk(p); } else if (/\.(js|css|html|json|webmanifest)$/.test(e.name)) files.push(p); } })(X);
  assert.ok(files.length > 20);
  for (const f of files) assert.ok(!new RegExp(gone + "|rcOpen|pv-link", "i").test(fs.readFileSync(f, "utf8")), "leftover in " + path.relative(X, f));
});
console.log("nav-switch tests ok (" + n + ")");
