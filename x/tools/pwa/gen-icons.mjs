// Renders the open-pick PWA icon set from the header logo (conic-gradient ring on the dark background).
// Run: node x/tools/pwa/gen-icons.mjs   (needs puppeteer-core and a Chrome; set CHROME_PATH / PPTR)
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const require = createRequire(process.env.PPTR || "/workspace/layout-fix/pptr/package.json");
const puppeteer = require("puppeteer-core");
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "icons");
mkdirSync(OUT, { recursive: true });
const BG = "#06060b";

// ring radius R (as a fraction of the canvas) and corner radius (fraction) per kind
function html(size, kind) {
  const R = kind === "maskable" ? 0.285 : kind === "splash" ? 0.5 : 0.335; // splash: size is the ring diameter box
  const r = Math.round(size * (kind === "splash" ? 1 : R * 2));
  const corner = kind === "any" ? "22.5%" : "0";
  const bg = kind === "any" || kind === "apple" || kind === "maskable" ? `radial-gradient(120% 90% at 50% 18%, #14142a 0%, ${BG} 62%)` : BG;
  return `<!doctype html><meta charset=utf-8><style>
  html,body{margin:0;background:transparent}
  .c{width:${size}px;height:${size}px;border-radius:${corner};background:${bg};position:relative;overflow:hidden}
  .ring{position:absolute;left:50%;top:50%;width:${r}px;height:${r}px;margin:${-r / 2}px 0 0 ${-r / 2}px;border-radius:50%;
    background:conic-gradient(from 0deg,#8f98ff,#ff5fa2,#ffbd4a,#34f5c5,#8f98ff);
    -webkit-mask:radial-gradient(circle closest-side,transparent 52.6%,#000 53.4%);
    box-shadow:0 0 ${Math.round(r * 0.5)}px rgba(143,152,255,.5)}
  .glow{position:absolute;left:50%;top:50%;width:${r}px;height:${r}px;margin:${-r / 2}px 0 0 ${-r / 2}px;border-radius:50%;
    box-shadow:0 0 ${Math.round(r * 0.45)}px ${Math.round(r * 0.04)}px rgba(143,152,255,.38)}
  </style><div class=c><i class=glow></i><i class=ring></i></div>`;
}

const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"], headless: true });
const page = await browser.newPage();
async function shot(file, size, kind, w = size, h = size) {
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await page.setContent(html(size, kind));
  const el = await page.$(".c");
  await el.screenshot({ path: path.join(OUT, file), omitBackground: true });
}
// "any": rounded tile; "maskable": full-bleed, ring inside the 80% safe zone
for (const s of [48, 72, 96, 128, 144, 152, 167, 192, 256, 384, 512]) await shot(`icon-${s}.png`, s, "any");
for (const s of [192, 512]) await shot(`maskable-${s}.png`, s, "maskable");
await shot("apple-touch-icon.png", 180, "apple");
await shot("favicon-32.png", 32, "any");
await shot("favicon-16.png", 16, "any");

// monochrome badge for the Android status bar (white ring on transparent)
await page.setViewport({ width: 96, height: 96, deviceScaleFactor: 1 });
await page.setContent(`<!doctype html><meta charset=utf-8><style>html,body{margin:0;background:transparent}.r{width:80px;height:80px;margin:8px;border-radius:50%;background:#fff;-webkit-mask:radial-gradient(circle closest-side,transparent 52.6%,#000 53.4%)}</style><div class=r></div>`);
await page.screenshot({ path: path.join(OUT, "badge-96.png"), omitBackground: true, clip: { x: 0, y: 0, width: 96, height: 96 } });

// iOS startup (splash) images: dark field + the ring, portrait
const splash = [[1290, 2796], [1179, 2556], [1206, 2622], [1320, 2868], [1170, 2532], [1284, 2778], [1125, 2436], [1242, 2688], [828, 1792], [750, 1334], [1640, 2360], [1668, 2388], [2048, 2732], [1620, 2160]];
for (const [w, h] of splash) {
  const ring = Math.round(Math.min(w, h) * 0.2);
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><meta charset=utf-8><style>html,body{margin:0;width:${w}px;height:${h}px;background:${BG}}
  .b{position:absolute;left:0;top:0;width:100%;height:100%;background:radial-gradient(70% 45% at 50% 42%, #14142a 0%, ${BG} 70%)}
  .ring{position:absolute;left:50%;top:44%;width:${ring}px;height:${ring}px;margin:${-ring / 2}px 0 0 ${-ring / 2}px;border-radius:50%;
   background:conic-gradient(from 0deg,#8f98ff,#ff5fa2,#ffbd4a,#34f5c5,#8f98ff);-webkit-mask:radial-gradient(circle closest-side,transparent 52.6%,#000 53.4%);box-shadow:0 0 ${ring * 0.5}px rgba(143,152,255,.5)}
  </style><div class=b></div><div class=ring></div>`);
  await page.screenshot({ path: path.join(OUT, `splash-${w}x${h}.png`) });
}
await browser.close();
console.log("icons ->", OUT);
