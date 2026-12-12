// node x/tests/nav-switch.test.js
const assert = require("assert");
const fs = require("fs"), path = require("path");
const rd = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
const N = require("../nav-switch.js");
const Flags = require("../flags.js");
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };

const PAGES = [["x", "index.html", "X", ""], ["papers", "papers/index.html", "Papers", "/"], ["recipes", "recipes/index.html", "Recipes", "/"]];
const ids = (l) => l.map((i) => i.id);
const off = () => false, recipesOn = (f) => f === "recipes";

t("all three pages carry the brand section switcher with the right active section", () => {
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
t("every page loads the shared script and the bumped app.css; papers + recipes load flags.js before it", () => {
  for (const [, file] of PAGES) { const h = rd(file); assert.ok(/nav-switch\.js\?v=2/.test(h) && /app\.css\?v=55/.test(h), file); assert.ok(/flags\.js\?v=5[\s\S]*nav-switch\.js\?v=2/.test(h), file + " flags.js first"); }
  assert.ok(/nav-switch\.js\?v=2[\s\S]*app\.js\?v=58/.test(rd("index.html")), "home: before app.js");
  assert.ok(/recipes\.css\?v=3/.test(rd("recipes/index.html")) && /recipes\.js\?v=2/.test(rd("recipes/index.html")) && /papers\.css\?v=31/.test(rd("papers/index.html")));
});
t("anonymous / flag off: only X and Papers, on every page (never Recipes)", () => {
  for (const sec of ["x", "papers", "recipes"]) for (const lang of ["ko", "en"]) {
    const l = N.items(sec, lang, off); assert.deepStrictEqual(ids(l), ["x", "papers"], sec + lang);
    assert.ok(!JSON.stringify(l).includes("Recipes"));
  }
  assert.deepStrictEqual(ids(N.items("x", "ko")), ["x", "papers"], "no flag function = off");
});
t("admin with the recipes preview on: X, Papers, Recipes (Recipes carries the preview tag)", () => {
  for (const sec of ["x", "papers", "recipes"]) for (const lang of ["ko", "en"]) {
    const l = N.items(sec, lang, recipesOn); assert.deepStrictEqual(ids(l), ["x", "papers", "recipes"]);
    assert.strictEqual(l.filter((i) => i.active).length, 1); assert.strictEqual(l.find((i) => i.active).id, sec);
    const r = l.find((i) => i.id === "recipes"); assert.strictEqual(r.preview, true); assert.strictEqual(r.previewLabel, lang === "ko" ? "프리뷰" : "Preview");
    assert.ok(l.filter((i) => i.id !== "recipes").every((i) => !i.preview && i.previewLabel === ""));
  }
  assert.deepStrictEqual(N.items("papers", "ko", recipesOn).map((i) => i.href), ["/", "/papers/", "/recipes/"]);
});
t("KO and EN labels exist for every item", () => {
  const ko = N.items("x", "ko", recipesOn), en = N.items("x", "en", recipesOn);
  assert.deepStrictEqual(ko.map((i) => i.sub), ["AI 실사용 사례", "에이전틱 AI 논문", "사후학습(SFT·RL) 실전 가이드"]);
  assert.deepStrictEqual(en.map((i) => i.sub), ["AI use cases on X", "Agentic AI papers", "Post-training (SFT & RL) practical guides"]);
  assert.deepStrictEqual(ko.map((i) => i.label), ["X", "Papers", "Recipes"]);
  assert.deepStrictEqual(Object.keys(N.UI.ko).sort(), Object.keys(N.UI.en).sort());
  for (const l of ["ko", "en"]) for (const k of Object.keys(N.UI[l])) assert.ok(N.UI[l][k]);
  assert.deepStrictEqual(N.items("x", "fr", off).map((i) => i.sub), N.items("x", "ko", off).map((i) => i.sub), "unknown language falls back to KO");
});
t("with the real flags.js: only an admin with the master switch and the flag sees Recipes", () => {
  const f = (name) => Flags.on(name);
  Flags._reset(); Flags.init("");
  assert.deepStrictEqual(ids(N.items("x", "ko", f)), ["x", "papers"]);
  Flags.setAdmin(true, "u1"); assert.deepStrictEqual(ids(N.items("x", "ko", f)), ["x", "papers"], "admin without the master switch");
  Flags.setMaster(true); assert.deepStrictEqual(ids(N.items("papers", "en", f)), ["x", "papers", "recipes"]);
  Flags.setFlag("recipes", false); assert.deepStrictEqual(ids(N.items("papers", "en", f)), ["x", "papers"], "flag toggled off");
  Flags.setFlag("recipes", true); Flags.setAdmin(false); assert.deepStrictEqual(ids(N.items("recipes", "en", f)), ["x", "papers"], "signed out");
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
t("shared look lives in app.css; section pills have their own accents; papers.css / recipes.css no longer set the pill padding", () => {
  const css = rd("app.css");
  for (const k of [".bx-btn", ".bx-chev", ".bs-menu", ".bs-it.on", ".bs-pv", 'data-section="papers"', 'data-section="recipes"', "backdrop-filter: blur(26px)"]) assert.ok(css.includes(k), k);
  assert.ok(!/\.pp-bx \{[^}]*padding/.test(rd("papers/papers.css")) && !/\.rc-bx \{[^}]*padding/.test(rd("recipes/recipes.css")));
});
t("the home page has no separate Papers / Recipes pills any more: the switcher is the only way in (and its extra width never pushes the crowded header past 1280px)", () => {
  const app = rd("app.js"), css = rd("app.css");
  assert.ok(!/rcEntry|syncRecipesEntry|rc-entry|RC_ENTRY|ppEntry|syncPapersEntry|pp-entry|PP_ENTRY/.test(app + css), "no #ppEntry / #rcEntry pills on /");
  assert.ok(!/id="(pp|rc)Entry"/.test(rd("index.html")));
});
console.log("nav-switch tests ok (" + n + ")");
