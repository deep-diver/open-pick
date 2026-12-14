/* open-pick X: share-card renderer. One canvas drawing routine used by the browser (download / share)
 * and by the CI script (static og.png files), so both always look the same.
 *   OpenPickCard.render(post, { lang: "ko" | "en", variant: "landscape" | "portrait" }) -> Promise<HTMLCanvasElement>
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.OpenPickCard = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const HF = "https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/";
  const SITE = "openpick.dev";
  const F_KO = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", "Segoe UI", sans-serif';
  const F_DISP = '"Bricolage Grotesque", "Pretendard Variable", Pretendard, -apple-system, sans-serif';
  const ACC = { "로컬·오픈소스 추론": "#34f5c5", "게임·3D·영상 창작": "#ff5fa2", "개발 도구·에이전트": "#8f98ff", "생활·개인 도구": "#ffbd4a", "트레이딩/홍보성": "#a0a6ba" };
  const THEME = {
    ko: { "로컬·오픈소스 추론": "로컬·오픈소스 추론", "게임·3D·영상 창작": "게임·3D·영상 창작", "개발 도구·에이전트": "개발 도구·에이전트", "생활·개인 도구": "생활·개인 도구", "트레이딩/홍보성": "트레이딩" },
    en: { "로컬·오픈소스 추론": "Local & open-source AI", "게임·3D·영상 창작": "Games, 3D & video", "개발 도구·에이전트": "Dev tools & agents", "생활·개인 도구": "Everyday & personal tools", "트레이딩/홍보성": "Trading" },
  };
  const LABELS = { ko: ["좋아요", "북마크", "리포스트"], en: ["Likes", "Bookmarks", "Reposts"] };
  const AI_TAG = { ko: "AI 생성 이미지", en: "AI-generated image" };
  const PATH = {
    heart: new Path2D("M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.6 4.5 7.1 4.5c2 0 3.5 1.1 4.9 2.9 1.4-1.8 2.9-2.9 4.9-2.9 3.5 0 5.7 3.5 4.4 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"),
    bookmark: new Path2D("M6.5 3.5h11a1 1 0 0 1 1 1v16l-6.5-4.2-6.5 4.2v-16a1 1 0 0 1 1-1z"),
    repost: new Path2D("M7 7h10l-2.5-2.5M17 17H7l2.5 2.5M4 12V9.5A2.5 2.5 0 0 1 6.5 7M20 12v2.5A2.5 2.5 0 0 1 17.5 17"),
  };

  const hf = (p) => (p ? HF + p.split("/").map(encodeURIComponent).join("/") : "");
  const accent = (p) => ACC[p.theme] || "#8f98ff";
  const pickText = (p, base, lang) => (lang === "en" && p[base + "_en"]) || p[base + "_ko"] || p[base + "_en"] || "";
  function compact(n) {
    n = Number(n || 0);
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M";
    if (n >= 1e4) return Math.round(n / 1e3) + "K";
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
    return String(n);
  }
  // The still the site itself shows for a media item: image or generated picture as is, video / GIF by its poster.
  function stillOf(m) {
    if (!m) return null;
    if (m.type === "video" || m.type === "gif") { // a GIF is stored as clip_<n>.mp4, which an <img> cannot decode: use its poster
      const urls = [hf(m.poster_hf_path), m.poster_x_url].filter(Boolean);
      return urls.length ? { urls, kind: "video" } : null;
    }
    const urls = [hf(m.hf_path), m.x_url].filter(Boolean);
    return urls.length ? { urls, kind: m.type === "generated" ? "generated" : "image" } : null;
  }
  // the first media item that has a still (NB-616: GIFs used to hand the card their .mp4 clip, so the card fell back to the placeholder)
  function heroSources(p) {
    for (const m of p.media || []) { const s = stillOf(m); if (s) return s; }
    return { urls: [], kind: "none" };
  }
  function loadViaImg(u) {
    return new Promise((resolve) => {
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = () => resolve(im.naturalWidth ? im : null);
      im.onerror = () => resolve(null);
      im.src = u;
    });
  }
  // NB-616: the feed shows these pictures in plain <img>s (no CORS). The browser may then answer the card's CORS re-read from that
  // cached copy, which carries no CORS headers, so the load fails and the card drew its placeholder. fetch() in CORS mode with
  // cache "reload" always gets a fresh CORS response; the bytes become a same-origin blob URL for the canvas.
  async function loadViaFetch(u) {
    if (typeof fetch !== "function" || typeof URL === "undefined" || !URL.createObjectURL || /^(blob|data):/.test(u)) return null;
    try {
      const r = await fetch(u, { mode: "cors", credentials: "omit", cache: "reload" });
      if (!r.ok) return null;
      const b = await r.blob();
      if (!b.size || (b.type && !/^image\//.test(b.type))) return null;
      const obj = URL.createObjectURL(b);
      const im = await new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i.naturalWidth ? i : null); i.onerror = () => resolve(null); i.src = obj; });
      setTimeout(() => { try { URL.revokeObjectURL(obj); } catch (e) { /* ignore */ } }, 60000);
      return im;
    } catch (e) { return null; }
  }
  function loadImage(urls) {
    return urls.reduce((chain, u) => chain.then((got) => got || loadViaFetch(u).then((im) => im || loadViaImg(u))), Promise.resolve(null));
  }
  async function ensureFonts(text) {
    if (!(typeof document !== "undefined" && document.fonts && document.fonts.load)) return;
    const t = text.slice(0, 400);
    try {
      await Promise.all([
        document.fonts.load('800 56px "Pretendard Variable"', t), document.fonts.load('600 28px "Pretendard Variable"', t), document.fonts.load('500 26px "Pretendard Variable"', t),
        document.fonts.load('800 46px "Bricolage Grotesque"', "0123456789.KM@/-open pick"), document.fonts.load('700 24px "Bricolage Grotesque"', "open-pick"),
      ]);
      await document.fonts.ready;
    } catch (e) { /* draw with fallback fonts */ }
  }

  // greedy line wrap that keeps Korean words together when it can and breaks inside a long word when it must
  function wrap(ctx, text, maxW, maxLines) {
    const words = String(text).replace(/\s+/g, " ").trim().split(" ");
    const lines = []; let cur = "";
    const push = () => { if (cur) lines.push(cur); cur = ""; };
    for (const w of words) {
      const trial = cur ? cur + " " + w : w;
      if (ctx.measureText(trial).width <= maxW) { cur = trial; continue; }
      push();
      if (ctx.measureText(w).width <= maxW) { cur = w; continue; }
      for (const ch of w) { // a single very long word: break by character
        if (ctx.measureText(cur + ch).width > maxW) push();
        cur += ch;
      }
    }
    push();
    let truncated = false;
    if (lines.length > maxLines) { lines.length = maxLines; truncated = true; }
    if (truncated) {
      let last = lines[maxLines - 1];
      while (last && ctx.measureText(last + "…").width > maxW) last = last.slice(0, -1);
      lines[maxLines - 1] = last.replace(/[\s,.·-]+$/, "") + "…";
    }
    return lines;
  }
  function fitTitle(ctx, text, maxW, maxLines, sizes, weight) {
    for (const s of sizes) {
      ctx.font = `${weight} ${s}px ${F_KO}`;
      const lines = wrap(ctx, text, maxW, 99);
      if (lines.length <= maxLines) return { size: s, lines };
    }
    const s = sizes[sizes.length - 1];
    ctx.font = `${weight} ${s}px ${F_KO}`;
    return { size: s, lines: wrap(ctx, text, maxW, maxLines) };
  }
  const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); };
  const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

  // soft backdrop without ctx.filter (Safari lacks it): shrink the picture, then stretch it back with smoothing
  function blurredCover(img, W, H) {
    const tiny = document.createElement("canvas");
    const tw = 40, th = Math.max(8, Math.round(40 * H / W));
    tiny.width = tw; tiny.height = th;
    const t = tiny.getContext("2d");
    t.imageSmoothingQuality = "high";
    drawCover(t, img, 0, 0, tw, th);
    const big = document.createElement("canvas");
    big.width = W; big.height = H;
    const b = big.getContext("2d");
    b.imageSmoothingEnabled = true; b.imageSmoothingQuality = "high";
    b.drawImage(tiny, 0, 0, W, H);
    return big;
  }
  function drawCover(ctx, img, x, y, w, h) {
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
  function drawContain(ctx, img, x, y, w, h) {
    const s = Math.min(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }

  function drawLogo(ctx, x, y, size) {
    const cx = x + size / 2, cy = y + size / 2;
    if (ctx.createConicGradient) {
      const g = ctx.createConicGradient(-Math.PI / 2, cx, cy);
      [[0, "#8f98ff"], [.28, "#ff5fa2"], [.52, "#ffbd4a"], [.76, "#34f5c5"], [1, "#8f98ff"]].forEach(([o, c]) => g.addColorStop(o, c));
      ctx.fillStyle = g;
    } else ctx.fillStyle = "#8f98ff";
    ctx.beginPath(); ctx.arc(cx, cy, size / 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#06060b"; ctx.beginPath(); ctx.arc(cx, cy, size * 0.3, 0, Math.PI * 2); ctx.fill();
  }
  function drawBrand(ctx, x, y, s) {
    drawLogo(ctx, x, y, 38 * s);
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f5f4fc"; ctx.font = `700 ${26 * s}px ${F_DISP}`;
    const tx = x + 38 * s + 12 * s, cy = y + 19 * s;
    ctx.fillText("open-pick", tx, cy);
    let w = ctx.measureText("open-pick").width;
    ctx.fillStyle = "rgba(223,221,245,.5)"; ctx.font = `400 ${26 * s}px ${F_DISP}`;
    ctx.fillText("/", tx + w + 8 * s, cy);
    const bx = tx + w + 8 * s + ctx.measureText("/").width + 8 * s;
    ctx.fillStyle = "#fff"; rr(ctx, bx, cy - 15 * s, 30 * s, 30 * s, 8 * s); ctx.fill();
    ctx.fillStyle = "#000"; ctx.font = `800 ${22 * s}px ${F_DISP}`; ctx.textAlign = "center";
    ctx.fillText("X", bx + 15 * s, cy + 1 * s); ctx.textAlign = "left";
  }
  function drawIcon(ctx, name, x, y, size, color) {
    ctx.save(); ctx.translate(x, y); ctx.scale(size / 24, size / 24);
    if (name === "repost") { ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke(PATH.repost); }
    else { ctx.fillStyle = color; ctx.fill(PATH[name]); }
    ctx.restore();
  }
  function drawStats(ctx, p, lang, x, y, colW, s, acc) {
    const m = p.metrics || {};
    const items = [["heart", m.likes], ["bookmark", m.bookmarks], ["repost", m.reposts]];
    const labels = LABELS[lang] || LABELS.ko;
    items.forEach(([ic, v], i) => {
      const cx = x + i * colW;
      drawIcon(ctx, ic, cx, y + 4 * s, 26 * s, acc);
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "#ffffff"; ctx.font = `800 ${50 * s}px ${F_DISP}`;
      ctx.fillText(compact(v), cx + 36 * s, y + 30 * s);
      ctx.fillStyle = "rgba(223,221,245,.58)"; ctx.font = `600 ${19 * s}px ${F_KO}`;
      ctx.fillText(labels[i], cx + 2 * s, y + 62 * s);
    });
  }
  function drawHeroFrame(ctx, img, kind, x, y, w, h, r, acc, lang, s) {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 50 * s; ctx.shadowOffsetY = 24 * s;
    ctx.fillStyle = "#0b0b13"; rr(ctx, x, y, w, h, r); ctx.fill();
    ctx.restore();
    ctx.save();
    rr(ctx, x, y, w, h, r); ctx.clip();
    if (img) {
      const cover = Math.max(w / img.naturalWidth, h / img.naturalHeight), fit = Math.min(w / img.naturalWidth, h / img.naturalHeight);
      if (fit / cover < 0.62) { // cover would crop too much: letterbox over a soft copy of the same picture
        ctx.drawImage(blurredCover(img, Math.round(w), Math.round(h)), x, y, w, h);
        ctx.fillStyle = "rgba(6,6,11,.28)"; ctx.fillRect(x, y, w, h);
        drawContain(ctx, img, x, y, w, h);
      } else drawCover(ctx, img, x, y, w, h);
    } else {
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, hexA(acc, .55)); g.addColorStop(1, "rgba(20,18,50,.95)");
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "rgba(255,255,255,.14)"; ctx.lineWidth = 2 * s;
      for (let i = 1; i <= 4; i++) { ctx.beginPath(); ctx.arc(x + w * .62, y + h * .42, i * 70 * s, 0, Math.PI * 2); ctx.stroke(); }
    }
    const sh = ctx.createLinearGradient(0, y, 0, y + h);
    sh.addColorStop(0, "rgba(255,255,255,.08)"); sh.addColorStop(.3, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(0,0,0,.25)");
    ctx.fillStyle = sh; ctx.fillRect(x, y, w, h);
    if (kind === "video") {
      const cx = x + w / 2, cy = y + h / 2, R = 44 * s;
      ctx.fillStyle = "rgba(10,10,18,.55)"; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 2.5 * s; ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(cx - 12 * s, cy - 20 * s); ctx.lineTo(cx + 22 * s, cy); ctx.lineTo(cx - 12 * s, cy + 20 * s); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    if (kind === "generated" && img) { // the badge only when the generated picture is actually drawn
      ctx.font = `700 ${17 * s}px ${F_KO}`;
      const t = AI_TAG[lang] || AI_TAG.ko, tw = ctx.measureText(t).width + 26 * s;
      ctx.fillStyle = "rgba(120,80,255,.82)"; rr(ctx, x + 18 * s, y + h - 18 * s - 34 * s, tw, 34 * s, 17 * s); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; ctx.fillText(t, x + 31 * s, y + h - 18 * s - 16 * s);
    }
    ctx.strokeStyle = hexA(acc, .55); ctx.lineWidth = 2 * s; rr(ctx, x, y, w, h, r); ctx.stroke();
  }
  function drawKicker(ctx, text, x, y, acc, s, maxW) {
    ctx.textBaseline = "middle";
    ctx.fillStyle = acc; ctx.shadowColor = acc; ctx.shadowBlur = 14 * s;
    ctx.beginPath(); ctx.arc(x + 8 * s, y, 7 * s, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(245,244,252,.9)"; ctx.font = `700 ${22 * s}px ${F_KO}`;
    let t = text;
    while (t.length > 2 && ctx.measureText(t).width > maxW - 26 * s) t = t.slice(0, -1);
    ctx.fillText(t === text ? t : t + "…", x + 26 * s, y + 1 * s);
  }

  // title (up to 3 lines) followed by the gist (up to 2 lines), stacked from `top`
  function flow(ctx, title, gist, x, top, colW, sizes, gistSize, gistStep, tracking) {
    const t = fitTitle(ctx, title, colW, 3, sizes, 800);
    ctx.textBaseline = "alphabetic";
    ctx.letterSpacing = tracking + "px"; ctx.fillStyle = "#fff"; ctx.font = `800 ${t.size}px ${F_KO}`;
    t.lines.forEach((ln, i) => ctx.fillText(ln, x, top + t.size * 0.92 + i * t.size * 1.16));
    ctx.letterSpacing = "0px";
    const gTop = top + t.size * 1.16 * t.lines.length + 12;
    ctx.font = `500 ${gistSize}px ${F_KO}`; ctx.fillStyle = "rgba(233,231,255,.78)";
    wrap(ctx, gist, colW, 2).forEach((ln, i) => ctx.fillText(ln, x, gTop + gistSize * 0.95 + i * gistStep));
  }

  async function render(p, opt) {
    const lang = opt && opt.lang === "en" ? "en" : "ko";
    const portrait = !!(opt && opt.variant === "portrait");
    const W = portrait ? 1080 : 1200, H = portrait ? 1350 : 630;
    const canvas = (opt && opt.canvas) || document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    const acc = accent(p);
    const title = pickText(p, "title", lang) || pickText(p, "gist", lang);
    const gist = pickText(p, "gist", lang);
    const theme = (THEME[lang] || THEME.ko)[p.theme] || p.theme || "";
    const hero = heroSources(p);
    const [img] = await Promise.all([loadImage(hero.urls), ensureFonts(title + gist + theme + "0123456789@" + AI_TAG[lang] + LABELS[lang].join(""))]);
    const s = portrait ? 1.0 : 1.0;

    // backdrop
    ctx.fillStyle = "#06060b"; ctx.fillRect(0, 0, W, H);
    if (img) { ctx.drawImage(blurredCover(img, W, H), 0, 0, W, H); ctx.globalAlpha = .9; }
    ctx.fillStyle = "rgba(6,6,11,.66)"; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    let g = ctx.createRadialGradient(W * .05, 0, 0, W * .05, 0, W * .75);
    g.addColorStop(0, hexA(acc, .38)); g.addColorStop(1, hexA(acc, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createRadialGradient(W * .98, H, 0, W * .98, H, W * .7);
    g.addColorStop(0, "rgba(124,92,255,.32)"); g.addColorStop(1, "rgba(124,92,255,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "rgba(6,6,11,0)"); g.addColorStop(1, "rgba(6,6,11,.55)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    ctx.textAlign = "left";
    if (!portrait) {
      const PAD = 56, colW = 552;
      drawBrand(ctx, PAD, PAD - 4, 1);
      drawHeroFrame(ctx, img, hero.kind, 660, 56, 484, 518, 34, acc, lang, 1);
      drawKicker(ctx, theme, PAD, 134, acc, 1, colW);
      flow(ctx, title, gist, PAD, 160, colW, [52, 47, 43, 40], 24, 33, -1.4);
      drawStats(ctx, p, lang, PAD, 466, 178, 1, acc);
      ctx.textBaseline = "middle"; ctx.font = `600 21px ${F_KO}`; ctx.fillStyle = "rgba(223,221,245,.62)";
      ctx.fillText(`@${p.author_handle}`, PAD, 589);
      ctx.textAlign = "right"; ctx.font = `600 20px ${F_DISP}`; ctx.fillStyle = "rgba(223,221,245,.5)";
      ctx.fillText(SITE, W - PAD, 598); ctx.textAlign = "left";
    } else {
      const PAD = 64, colW = W - PAD * 2;
      drawBrand(ctx, PAD, 56, 1.1);
      drawHeroFrame(ctx, img, hero.kind, PAD, 132, colW, 560, 40, acc, lang, 1.2);
      drawKicker(ctx, theme, PAD, 748, acc, 1.15, colW);
      flow(ctx, title, gist, PAD, 782, colW, [72, 66, 60, 54], 32, 46, -2);
      drawStats(ctx, p, lang, PAD, 1176, 300, 1.2, acc);
      ctx.textBaseline = "middle"; ctx.font = `600 26px ${F_KO}`; ctx.fillStyle = "rgba(223,221,245,.62)";
      ctx.fillText(`@${p.author_handle}`, PAD, 1312);
      ctx.textAlign = "right"; ctx.font = `600 24px ${F_DISP}`; ctx.fillStyle = "rgba(223,221,245,.5)";
      ctx.fillText(SITE, W - PAD, 1312); ctx.textAlign = "left";
    }
    return canvas;
  }
  const toBlob = (canvas, type) => new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("toBlob"))), type || "image/png"));

  return { render, toBlob, compact, accent, HF };
});
