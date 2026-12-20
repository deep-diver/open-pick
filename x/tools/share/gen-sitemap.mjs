// Regenerates x/sitemap.xml (and x/papers/p/manifest.json) from the public views and static share pages.
//   node gen-sitemap.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const defaultXDir = path.resolve(here, "../..");
const SITE = "https://openpick.dev";

const PUBLIC_ROOTS = [
  "/",
  "/built/",
  "/news/",
  "/papers/",
  "/all/",
  "/en/",
  "/en/papers/",
  "/privacy/",
  "/terms/",
];

function listShareIds(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((id) => {
      const full = path.join(dir, id);
      if (!fs.statSync(full).isDirectory()) return false;
      const idx = path.join(full, "index.html");
      if (!fs.existsSync(idx)) return false;
      const h = fs.readFileSync(idx, "utf8");
      if (h.includes("noindex")) return false;
      return true;
    })
    .sort();
}

export function syncPapersManifest(xDir = defaultXDir) {
  const dir = path.join(xDir, "papers", "p");
  if (!fs.existsSync(dir)) return 0;
  const ids = listShareIds(dir);
  const posts = {};
  for (const id of ids) posts[id] = true;
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify({ version: 1, posts }, null, 1) + "\n");
  return ids.length;
}

export function genSitemap(xDir = defaultXDir) {
  const paperCount = syncPapersManifest(xDir);
  const urls = PUBLIC_ROOTS.map((u) => SITE + u);
  const sections = [
    ["p", "/p/"],
    [path.join("news", "p"), "/news/p/"],
    [path.join("papers", "p"), "/papers/p/"],
  ];
  const counts = {};
  for (const [rel, prefix] of sections) {
    const dir = path.join(xDir, rel);
    const ids = listShareIds(dir);
    counts[prefix] = ids.length;
    for (const id of ids) {
      urls.push(`${SITE}${prefix}${id}/`);
      if (fs.existsSync(path.join(dir, id, "en", "index.html"))) {
        urls.push(`${SITE}${prefix}${id}/en/`);
      }
    }
  }
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => `  <url><loc>${u}</loc></url>`).join("\n") +
    "\n</urlset>\n";
  fs.writeFileSync(path.join(xDir, "sitemap.xml"), xml);
  console.log(`sitemap.xml: ${urls.length} urls (built=${counts["/p/"] || 0}, news=${counts["/news/p/"] || 0}, papers=${counts["/papers/p/"] || 0}, papersManifest=${paperCount})`);
  return { total: urls.length, counts };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  genSitemap();
}
