// Link previews and search metadata: English og/twitter text and English card images on every public page,
// /papers/, /news/, /all/ indexable, robots.txt points at sitemap.xml, sitemap lists every public view.
const assert = require("assert"), fs = require("fs"), path = require("path");
const X = path.join(__dirname, "..");
const rd = (...p) => fs.readFileSync(path.join(X, ...p), "utf8");
let n = 0; const t = (name, fn) => { fn(); n++; };
const head = (h) => h.split("<body")[0];
const metaLines = (h) => head(h).split("\n").filter((l) => /<title>|<meta (name="description"|property="og:|name="twitter:)/.test(l));
const views = [["index.html"], ["built", "index.html"], ["news", "index.html"], ["papers", "index.html"], ["all", "index.html"], ["recap", "index.html"], ["en", "index.html"], ["en", "papers", "index.html"], ["privacy", "index.html"], ["terms", "index.html"]];

t("public views: English preview text, og:locale en_US, English card image, og + twitter tags present", () => {
  for (const p of views) {
    const h = rd(...p), f = p.join("/");
    for (const k of ['property="og:title"', 'property="og:description"', 'name="twitter:title"', 'name="twitter:description"', 'property="og:image"', 'name="twitter:card" content="summary_large_image"']) assert.ok(h.includes(k), f + " " + k);
    for (const l of metaLines(h)) if (!/^(privacy|terms)\//.test(f) || !/<title>|name="description"/.test(l)) assert.ok(!/[가-힣]/.test(l), f + " Korean in metadata: " + l.trim());
    assert.ok(h.includes('<meta property="og:locale" content="en_US"'), f + " og:locale");
    assert.ok(!h.includes("og:locale:alternate"), f + " no locale alternate");
    const img = (h.match(/property="og:image" content="([^"]+)"/) || [])[1];
    assert.ok(/\/og\/(home-en|papers-en|openpick-en)\.png$/.test(img), f + " English og:image " + img);
    assert.ok(h.includes('name="twitter:image" content="' + img + '"'), f + " twitter:image matches");
  }
});
t("every public view is indexable: no noindex on /, /built/, /news/, /papers/, /all/, /recap/, /en/, share pages", () => {
  for (const p of views) assert.ok(!rd(...p).includes("noindex"), p.join("/"));
  for (const dir of ["p", path.join("news", "p"), path.join("papers", "p")]) for (const id of fs.readdirSync(path.join(X, dir))) {
    for (const sub of ["", "en"]) {
      const f = path.join(X, dir, id, sub, "index.html");
      if (!fs.existsSync(f)) continue;
      const h = fs.readFileSync(f, "utf8");
      if (h.includes("location.replace(\"../") && h.includes("canonical\" href=\"https://openpick.dev/p/")) continue; // redirect of a removed duplicate keeps noindex
      assert.ok(!h.includes("noindex"), f);
      for (const l of metaLines(h)) assert.ok(!/[가-힣]/.test(l), f + " Korean in metadata: " + l.trim());
      assert.ok(h.includes('<meta property="og:locale" content="en_US">'), f + " og:locale");
      const img = (h.match(/property="og:image" content="([^"]+)"/) || [])[1] || "";
      assert.ok(dir === "p" || dir === path.join("news", "p") ? /\/og-en\.png\?v=/.test(img) : /-en\.jpg\?v=/.test(img), f + " English card " + img);
    }
  }
});
t("robots.txt allows crawling and names the sitemap; sitemap lists the public views and parses as XML", () => {
  const r = rd("robots.txt");
  assert.ok(/^User-agent: \*/m.test(r) && /^Allow: \/$/m.test(r) && !/^Disallow: \/$/m.test(r));
  assert.ok(r.includes("Sitemap: https://openpick.dev/sitemap.xml"));
  const s = rd("sitemap.xml");
  assert.ok(s.startsWith('<?xml version="1.0" encoding="UTF-8"?>') && s.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">') && s.trim().endsWith("</urlset>"));
  assert.strictEqual((s.match(/<url>/g) || []).length, (s.match(/<\/url>/g) || []).length);
  for (const u of ["/", "/built/", "/news/", "/papers/", "/all/", "/recap/", "/en/", "/en/papers/"]) assert.ok(s.includes("<loc>https://openpick.dev" + u + "</loc>"), u);
  assert.ok(!s.includes("/unsubscribe/") && !s.includes("offline"));
  for (const [dir, pre] of [["p", "/p/"], [path.join("news", "p"), "/news/p/"], [path.join("papers", "p"), "/papers/p/"]]) {
    for (const id of fs.readdirSync(path.join(X, dir))) {
      const full = path.join(X, dir, id);
      if (!fs.statSync(full).isDirectory()) continue;
      const idx = path.join(full, "index.html");
      if (!fs.existsSync(idx) || fs.readFileSync(idx, "utf8").includes("noindex")) continue;
      assert.ok(s.includes("<loc>https://openpick.dev" + pre + id + "/</loc>"), pre + id);
    }
  }
});
console.log("meta tests ok (" + n + ")");
