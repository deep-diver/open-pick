// Renders the homepage share images: x/og/home.png (Korean) and x/og/home-en.png (English), 1200x630.
//   node home-og.mjs [out-dir]     (default: ../../og)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import sharp from "sharp";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(process.argv[2] || path.join(here, "../../og"));
fs.mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-gpu"] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  for (const [lang, file] of [["ko", "home.png"], ["en", "home-en.png"]]) {
    await page.goto("file://" + path.join(here, "home-og.html") + "?lang=" + lang, { waitUntil: "networkidle0" });
    await page.evaluate(() => document.fonts.ready);
    await new Promise((r) => setTimeout(r, 800));
    const raw = await page.screenshot({ clip: { x: 0, y: 0, width: 1200, height: 630 } });
    // lossless truecolor (palette PNGs leave dithering blobs in the soft glows)
    const png = await sharp(raw).removeAlpha().png({ palette: false, compressionLevel: 9 }).toBuffer();
    fs.writeFileSync(path.join(outDir, file), png);
    console.log(file, (png.length / 1024).toFixed(0) + " KB");
  }
} finally { await browser.close(); }
