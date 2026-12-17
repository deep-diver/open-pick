// node x/tests/feed.test.js
const assert = require("assert");
const fs = require("fs"), path = require("path");
const X = path.join(__dirname, "..");
const rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");
const F = require("../feed.js");
const Flags = require("../flags.js");
let n = 0; const t = (name, fn) => { Flags._reset(); try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };

t("two feeds; anything that is not 'news' is the Builds feed", () => {
  assert.deepStrictEqual(Object.keys(F.FEEDS).sort(), ["built", "news"]);
  for (const id of [undefined, "", "built", "x", "papers"]) assert.strictEqual(F.get(id).id, "built");
  assert.strictEqual(F.get("news").id, "news");
});
t("Builds feed keeps every key and path it had before (/ unchanged)", () => {
  const b = F.get("built");
  assert.strictEqual(b.dataPath, "posts.jsonl"); assert.strictEqual(b.stateKey, "openpick-x-v1"); assert.strictEqual(b.syncKey, "openpick-x-sync-v1");
  assert.strictEqual(b.guideKey, "openpick-x-guide"); assert.strictEqual(b.flag, ""); assert.strictEqual(b.path, "/");
  assert.ok(b.remoteSync && b.community && b.shareManifest); assert.strictEqual(b.i18n, null);
});
t("/news feed config: news/posts.jsonl, own localStorage keys, public flag newsFeed, no community, local marks", () => {
  const f = F.get("news"), b = F.get("built");
  assert.strictEqual(f.dataPath, "news/posts.jsonl"); assert.strictEqual(f.path, "/news/"); assert.strictEqual(f.flag, "newsFeed");
  for (const k of ["stateKey", "syncKey", "guideKey"]) { assert.ok(f[k] && f[k] !== b[k], k + " differs from Builds"); assert.ok(/^openpick-news-/.test(f[k]), k); }
  assert.strictEqual(f.community, false); assert.strictEqual(f.remoteSync, false); assert.strictEqual(f.shareManifest, false); assert.strictEqual(f.stat4, "authors");
  assert.ok(Flags.REGISTRY[f.flag] && Flags.REGISTRY[f.flag].stage === "public", "NB-611: public for everyone");
});
t("news themes: five, each with a colour and KO/EN name + gist; same list as the collector (news_ingest.py)", () => {
  const f = F.get("news");
  assert.deepStrictEqual(f.themeOrder, ["모델·제품 발표", "연구·벤치마크", "연구자 의견·논쟁", "업계 동향"]);
  for (const th of f.themeOrder) {
    assert.ok(/^#[0-9a-f]{6}$/i.test(f.themeAcc[th]), th + " colour");
    for (const l of ["ko", "en"]) { assert.ok(f.i18n[l].themes[th], l + " name " + th); assert.ok(f.i18n[l].themeGist[th], l + " gist " + th); }
  }
});
t("gate: allowed() follows the flag; Builds never gated", () => {
  assert.strictEqual(F.allowed("built"), true); assert.strictEqual(F.allowed("built", () => false), true);
  assert.strictEqual(F.allowed("news"), false); assert.strictEqual(F.allowed("news", () => false), false);
  assert.strictEqual(F.allowed("news", (n) => n === "newsFeed"), true);
  const on = (n) => Flags.on(n);
  Flags.init(""); assert.strictEqual(F.allowed("news", on), true, "NB-611: normal visitor, public");
  Flags.setAdmin(true, "u1"); assert.strictEqual(F.allowed("news", on), true, "admin, master off");
  Flags.setMaster(true); assert.strictEqual(F.allowed("news", on), true, "admin + master");
  Flags.setFlag("newsFeed", false); assert.strictEqual(F.allowed("news", on), true, "public: the per-flag switch does not hide it");
});
t("KO/EN copy: same keys in both languages, gate copy complete, no promo words", () => {
  const f = F.get("news");
  assert.deepStrictEqual(Object.keys(f.i18n.ko).sort(), Object.keys(f.i18n.en).sort());
  for (const l of ["ko", "en"]) {
    const g = f.i18n[l].gate; for (const k of ["eyebrow", "title", "body", "how", "enable", "openSync", "back"]) assert.ok(g[k], l + " gate." + k);
    assert.strictEqual(f.i18n[l].stats.length, 4);
    assert.ok(f.i18n[l].guide.tabs && f.i18n[l].guide.sync);
    assert.ok(!/community|커뮤니티/i.test(f.i18n[l].guide.tabs), "guide does not point at the hidden Community tab");
  }
});
t("mergeI18n: nested objects merge, themes replace, base untouched", () => {
  const base = { a: 1, guide: { tabs: "x", sync: "y", lang: "z" }, themes: { old: "o" }, stats: [1, 2] };
  const m = F.mergeI18n(base, { guide: { tabs: "T" }, themes: { n: "N" }, stats: [3] });
  assert.deepStrictEqual(m.guide, { tabs: "T", sync: "y", lang: "z" }); assert.deepStrictEqual(m.themes, { n: "N" }); assert.deepStrictEqual(m.stats, [3]);
  assert.strictEqual(base.guide.tabs, "x"); assert.strictEqual(F.mergeI18n(base, null), base);
});
t("/news/ page: data-feed=news, indexable, News switcher, shared shell with absolute paths, no Community tab", () => {
  const h = rd("news", "index.html");
  assert.ok(/<body[^>]*data-feed="news"/.test(h)); assert.ok(!h.includes('noindex'), "News is indexable");
  assert.ok(h.includes('data-section="news"') && h.includes('<span class="bx-t">News</span>'));
  for (const a of ["/app.css?v=65", "/feed.js?v=4", "/flags.js?v=10", "/nav-switch.js?v=8", "/sync-ui.js?v=2", "/sync-core.js?v=23", "/app.js?v=74"]) assert.ok(h.includes('"' + a + '"'), a);
  assert.ok(/feed\.js\?v=4[\s\S]*flags\.js[\s\S]*app\.js/.test(h), "feed.js before app.js");
  assert.ok(!/(src|href)="(app|reco|make|pwa|card|flags|sync-core|sync-ui|nav-switch|feed)\.(js|css)/.test(h), "no relative asset paths");
  assert.ok(!h.includes('data-mode="community"')); assert.ok(h.includes('href="/privacy/"') && h.includes('href="/terms/"'));
  assert.ok(h.includes('<meta property="og:image" content="https://openpick.dev/og/openpick-en.png" />'), "News has an English share card");
});
t("/built/ page: Builds feed with the same OG + canonical as /, absolute paths, Built switcher", () => {
  const h = rd("built", "index.html"), home = rd("index.html");
  assert.ok(/<body[^>]*data-feed="built"/.test(h) && h.includes('data-section="built"') && h.includes('<span class="bx-t">Built</span>'));
  for (const tag of ['<link rel="canonical" href="https://openpick.dev/" />', '<meta property="og:image" content="https://openpick.dev/og/home-en.png" />', '<meta property="og:url" content="https://openpick.dev/" />']) { assert.ok(h.includes(tag), tag); assert.ok(home.includes(tag), "home " + tag); }
  assert.ok(!/(src|href)="(app|reco|make|pwa|card|flags|sync-core|sync-ui|nav-switch|feed)\.(js|css)/.test(h), "no relative asset paths");
  assert.ok(h.includes('data-mode="community"'), "Builds keeps Community");
  assert.ok(!h.includes("noindex"));
});
t("/ and /en/ stay as they were: data-section x, OG tags, no data-feed", () => {
  const home = rd("index.html"), en = rd("en", "index.html");
  assert.ok(home.includes('data-section="x"') && !/data-feed=/.test(home));
  assert.ok(home.includes('<meta property="og:image" content="https://openpick.dev/og/home-en.png" />'));
  assert.ok(en.includes('<meta property="og:image" content="https://openpick.dev/og/home-en.png">') && en.includes('location.replace("../?lang=en"'));
});
t("app.js reads its feed: data URL, keys, themes, gate, community + remote sync off for News", () => {
  const a = rd("app.js");
  for (const k of ["const DATA_URL = REPO + FEED.dataPath", "const KEY = FEED.stateKey", "const SYNC_KEY = FEED.syncKey", "const GUIDE_KEY = FEED.guideKey",
    "FEED.themeOrder ||", "FEED.themeAcc ||", "if (!feedAllowed()) { showGate(); return; }", "if (!FEED.remoteSync)", "!FEED.community", "mergeI18n(I18N[k], FEED.i18n[k])",
    'data-fg="', "Flags.setFlag(FEED.flag, true)", "location.origin + FEED.path"]) assert.ok(a.includes(k), k);
  assert.ok(/document\.body\.dataset\.feed/.test(a));
  // fallback without feed.js = exactly the old Builds constants
  assert.ok(a.includes('dataPath: "posts.jsonl", flag: "", stateKey: "openpick-x-v1", syncKey: "openpick-x-sync-v1", guideKey: "openpick-x-guide"'));
});
t("gate styles exist and hide the dock / stats while gated", () => {
  const css = rd("app.css");
  for (const k of [".feed-gate", "body.feed-gated .dock", ".brand-sw[data-section=\"news\"]"]) assert.ok(css.includes(k), k);
});
t("NB-599 Built: the old bottom Saved / Hidden list under the carousel is gone (markup, renderer, handlers, CSS) and the dock status filters stay", () => {
  const js = rd("app.js"), css = rd("app.css");
  for (const s of ['id="lists"', 'renderLists', "hiddenOpen", '"restore"', "hidden-toggle", "savedBox", "hiddenBox", "savedEmpty"]) assert.ok(!js.includes(s), "app.js no longer has " + s);
  for (const s of [".lists", ".box-h", ".mini-list", ".mini-t", ".chev"]) assert.ok(!css.includes(s), "app.css no longer has " + s);
  assert.ok(!/아래 저장함|saved or hidden list below/.test(js), "the all-done copy no longer points at a list below");
  assert.ok(js.includes("dk-f f-"), "dock status filters kept");
  for (const f of ["index.html", "built/index.html", "news/index.html", "papers/index.html"]) { const h = rd(f); assert.ok(/app\.css\?v=65/.test(h), f + " app.css bumped"); }
  for (const f of ["index.html", "built/index.html", "news/index.html"]) assert.ok(/app\.js\?v=74/.test(rd(f)), f + " app.js bumped");
});
console.log("feed tests ok (" + n + ")");
