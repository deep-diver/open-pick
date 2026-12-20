// Builds the static share pages and card images under x/p/ from the public dataset.
//   node gen.mjs [--posts <path-or-url>] [--force] [--only id,id]
// Pages:  x/p/<id>/index.html (Korean) and x/p/<id>/en/index.html (English, opens the app in English)
// Images: x/p/<id>/og.png and x/p/<id>/og-en.png (1200x630)
// Only new posts, or posts whose text, media or shown numbers changed, are rebuilt.
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import sharp from "sharp";
import { genSitemap } from "./gen-sitemap.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const xDir = path.resolve(here, "../..");
const outDir = path.join(xDir, "p");
const SITE = "https://openpick.dev/";
const DATA = "https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/posts.jsonl";
const PAGE_VERSION = 6; // bump when the page template changes: pages are rewritten, images are kept
const MIN_REFRESH_MS = 24 * 3600 * 1000; // shown numbers alone never trigger more than one rebuild per day
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const val = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const force = flag("--force");
const only = val("--only", "") ? new Set(val("--only", "").split(",")) : null;

const sha = (s) => crypto.createHash("sha1").update(s).digest("hex");
const cardVersion = sha(fs.readFileSync(path.join(xDir, "card.js"))).slice(0, 8);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const compact = (n) => { n = Number(n || 0); if (n >= 1e6) return (n / 1e6).toFixed(1) + "M"; if (n >= 1e4) return Math.round(n / 1e3) + "K"; if (n >= 1e3) return (n / 1e3).toFixed(1) + "K"; return String(n); };

async function loadPosts() {
  const src = val("--posts", DATA);
  const txt = /^https?:/.test(src) ? await (await fetch(src)).text() : fs.readFileSync(src, "utf8");
  return txt.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
}
const m0 = (p) => (p.media || [])[0] || {};
const contentHash = (p) => sha(JSON.stringify([cardVersion, p.title_ko, p.title_en, p.gist_ko, p.gist_en, p.theme, p.author_handle, p.generated_media, m0(p).type, m0(p).hf_path, m0(p).poster_hf_path, m0(p).x_url, m0(p).poster_x_url])).slice(0, 10);
const shownNumbers = (p) => [p.metrics?.likes, p.metrics?.bookmarks, p.metrics?.reposts].map(compact).join("|");

function pageHTML(p, lang, hash) {
  const en = lang === "en";
  const title = (en ? p.title_en || p.title_ko : p.title_ko || p.title_en) || "open-pick X";
  const gist = (en ? p.gist_en || p.gist_ko : p.gist_ko || p.gist_en) || "";
  // link previews (og:/twitter:, and the <title>/description crawlers read) are always English, on the Korean page too
  const metaTitle = p.title_en || title;
  const metaGist = p.gist_en || gist;
  const base = `${SITE}p/${p.id}/`;
  const url = en ? base + "en/" : base;
  const img = `${base}og-en.png?v=${hash}`; // English card for link previews in both languages
  const siteName = "open-pick X";
  const fullTitle = `${title} · ${siteName}`;
  const desc = gist.length > 190 ? gist.slice(0, 189) + "…" : gist;
  const metaFullTitle = `${metaTitle} · ${siteName}`;
  const metaDesc = metaGist.length > 190 ? metaGist.slice(0, 189) + "…" : metaGist;
  const up = en ? "../../../" : "../../"; // path from this page back to the site root
  // the English page opens the app in English (?lang=en), the Korean one leaves the visitor's own language setting alone
  const target = en ? `${up}?lang=en#p=${p.id}` : `${up}#p=${p.id}`;
  const cta = en ? "Open on open-pick X" : "open-pick X에서 열기";
  const sub = en ? "Taking you to the full post…" : "자세한 내용으로 이동하는 중…";
  const sibling = en ? "../" : "en/"; // the other language, relative to this page
  return `<!doctype html>
<html lang="${en ? "en" : "ko"}">
<head>
<meta charset="utf-8">
<script>/* old github.io links go to the same page on openpick.dev */
(function () {
  if (location.hostname !== "deep-diver.github.io") return;
  var pre = "/open-pick/x", path = location.pathname, rest = "/";
  if (path === pre) rest = "/";
  else if (path.indexOf(pre + "/") === 0) rest = path.slice(pre.length);
  location.replace("https://openpick.dev" + rest + location.search + location.hash);
})();
</script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(metaFullTitle)}</title>
<meta name="description" content="${esc(metaDesc)}">
<link rel="canonical" href="${esc(url)}">
<link rel="alternate" hreflang="ko" href="${esc(base)}">
<link rel="alternate" hreflang="en" href="${esc(base + "en/")}">
<link rel="alternate" hreflang="x-default" href="${esc(base)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${siteName}">
<meta property="og:title" content="${esc(metaTitle)}">
<meta property="og:description" content="${esc(metaDesc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:locale" content="en_US">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(metaTitle)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(metaTitle)}">
<meta name="twitter:description" content="${esc(metaDesc)}">
<meta name="twitter:image" content="${esc(img)}">
<meta name="twitter:image:alt" content="${esc(metaTitle)}">
<meta name="theme-color" content="#07070c">
<script>if (location.hostname !== "deep-diver.github.io") location.replace(${JSON.stringify(target)});</script>
<style>
html{background:#06060b;color:#f5f4fc;font-family:"Pretendard Variable",Pretendard,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box;background:radial-gradient(120% 80% at 50% -10%,#1a1a45,#06060b 60%)}
main{max-width:560px;text-align:center}
img{width:100%;border-radius:20px;box-shadow:0 30px 70px -30px #000;border:1px solid rgba(255,255,255,.12)}
h1{font-size:28px;line-height:1.25;letter-spacing:-.03em;margin:24px 0 8px;word-break:keep-all}
p{color:rgba(233,231,255,.7);margin:0 0 22px;line-height:1.6}
a.b{display:inline-block;background:#fff;color:#0b0b12;font-weight:800;border-radius:14px;padding:13px 22px;text-decoration:none}
a.s{display:block;margin-top:18px;color:rgba(223,221,245,.5);font-size:14px}
</style>
</head>
<body>
<main>
<img src="${esc((en ? "../og-en.png" : "og.png") + "?v=" + hash)}" alt="" width="1200" height="630">
<h1>${esc(title)}</h1>
<p>${esc(desc)}<br><span style="opacity:.6">${esc(sub)}</span></p>
<a class="b" href="${esc(target)}">${esc(cta)}</a>
<a class="s" href="${esc(sibling)}" hreflang="${en ? "ko" : "en"}">${en ? "한국어" : "English"}</a>
</main>
</body>
</html>
`;
}

function staticServer(root) {
  const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css" };
  return new Promise((resolve) => {
    const s = http.createServer((req, res) => {
      const f = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(); return; }
      res.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); res.end(fs.readFileSync(f));
    }).listen(0, "127.0.0.1", () => resolve(s));
  });
}

async function main() {
  const posts = await loadPosts();
  fs.mkdirSync(outDir, { recursive: true });
  const manPath = path.join(outDir, "manifest.json");
  const man = fs.existsSync(manPath) ? JSON.parse(fs.readFileSync(manPath, "utf8")) : { posts: {} };
  man.posts ||= {};
  const now = Date.now();
  const todo = [];
  for (const p of posts) {
    if (only && !only.has(p.id)) continue;
    const prev = man.posts[p.id];
    const hash = contentHash(p), shown = shownNumbers(p);
    const files = ["index.html", "en/index.html", "og.png", "og-en.png"].every((f) => fs.existsSync(path.join(outDir, p.id, f)));
    let why = "";
    if (force) why = "force";
    else if (!prev || !files) why = "new";
    else if (prev.hash !== hash) why = "content";
    else if (prev.shown !== shown && now - prev.at >= MIN_REFRESH_MS) why = "numbers";
    else if (prev.page !== PAGE_VERSION) why = "page";
    if (why) todo.push({ p, hash, shown, why });
  }
  console.log(`posts: ${posts.length}, to build: ${todo.length}${todo.length ? " (" + todo.map((t) => `${t.p.id}:${t.why}`).join(", ") + ")" : ""}`);
  if (!todo.length) { genSitemap(xDir); return; }
  const pageOnly = todo.filter((t) => t.why === "page");
  for (const t of pageOnly) {
    const dir = path.join(outDir, t.p.id);
    fs.writeFileSync(path.join(dir, "index.html"), pageHTML(t.p, "ko", t.hash));
    fs.writeFileSync(path.join(dir, "en", "index.html"), pageHTML(t.p, "en", t.hash));
    man.posts[t.p.id] = { ...man.posts[t.p.id], page: PAGE_VERSION };
  }
  todo.splice(0, todo.length, ...todo.filter((t) => t.why !== "page"));

  if (!todo.length) { man.version = 1; man.card = cardVersion; fs.writeFileSync(manPath, JSON.stringify(man, null, 1) + "\n"); genSitemap(xDir); return; }
  const server = await staticServer(xDir);
  const port = server.address().port;
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-gpu"] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    page.on("pageerror", (e) => console.log("page error:", e.message));
    await page.goto(`http://127.0.0.1:${port}/tools/share/render.html`, { waitUntil: "networkidle2" });
    for (const t of todo) {
      const { p, hash, shown } = t;
      const dir = path.join(outDir, p.id);
      fs.mkdirSync(path.join(dir, "en"), { recursive: true });
      for (const lang of ["ko", "en"]) {
        const dataUrl = await page.evaluate(async (post, lg) => (await OpenPickCard.render(post, { lang: lg })).toDataURL("image/png"), p, lang);
        const raw = Buffer.from(dataUrl.split(",")[1], "base64");
        let png = await sharp(raw).png({ palette: true, quality: 82, effort: 8, colours: 256, dither: 0.6 }).toBuffer();
        if (png.length > 400 * 1024) png = await sharp(raw).png({ palette: true, quality: 60, effort: 10, colours: 128, dither: 0.8 }).toBuffer();
        fs.writeFileSync(path.join(dir, lang === "en" ? "og-en.png" : "og.png"), png);
        console.log(`  ${p.id} ${lang} og ${(png.length / 1024).toFixed(0)} KB (${t.why})`);
      }
      fs.writeFileSync(path.join(dir, "index.html"), pageHTML(p, "ko", hash));
      fs.writeFileSync(path.join(dir, "en", "index.html"), pageHTML(p, "en", hash));
      man.posts[p.id] = { hash, shown, at: now, page: PAGE_VERSION };
    }
  } finally { await browser.close(); server.close(); }
  man.version = 1; man.card = cardVersion;
  fs.writeFileSync(manPath, JSON.stringify(man, null, 1) + "\n");
}
main().then(() => genSitemap(xDir)).catch((e) => { console.error(e); process.exit(1); });
