/* open-pick service worker
 * - app shell: precached on install; pages are network-first (2.5s) so a deploy shows up on the next load,
 *   with the cached copy as the offline fallback. Asset URLs carry ?v=N, so every version has its own cache
 *   key and an old script can never be served for a new page. Entries for older versions are pruned.
 * - data (posts.jsonl): network-first, last good copy offline.
 * - images / fonts: stale-while-revalidate with a size cap.
 * - Supabase (auth, sync, functions) and everything that is not GET is never touched.
 * - Web Push: shows "new posts" notifications and opens the site on tap.
 * The worker has no per-deploy version in it, so it never needs to change when the site does;
 * bump SW_VERSION only when this file's behaviour changes. */
const SW_VERSION = "2";
const SHELL = "op-shell-" + SW_VERSION;
const ASSETS = "op-assets";
const DATA = "op-data";
const IMGS = "op-img";
const KEEP = [SHELL, ASSETS, DATA, IMGS];
const IMG_MAX = 160;
const NAV_TIMEOUT = 2500;
const DATA_TIMEOUT = 4000;
const VAPID_PUBLIC = "BMOf8UPKvTwXzg7n3HzBHFcFk33sx3oiyjx__rRkI617tenD9Ut1lRpjevbR4q327M7hP_ijdC31UgiRmIvK8eg";
const SUBSCRIBE_URL = "https://mbubqlrthckqmqmulpfr.supabase.co/functions/v1/push-subscribe";
const PRECACHE = [
  "/offline.html", "/manifest.webmanifest", "/manifest-en.webmanifest",
  "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png", "/icons/favicon-32.png", "/icons/badge-96.png",
];
const HF_HOST = "huggingface.co";
const FONT_HOSTS = ["cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"];
const IMG_HOSTS = ["pbs.twimg.com", "huggingface.co", "cdn-lfs.huggingface.co", "cdn-lfs-us-1.hf.co", "cdn-lfs.hf.co"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    // the home page and the scripts/styles it names, so the first offline launch already works
    try {
      const res = await fetch("/", { cache: "reload" });
      if (res.ok) {
        const html = await res.clone().text();
        await cache.put("/", res);
        const urls = new Set();
        for (const m of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
          let u; try { u = new URL(m[1], self.location.origin); } catch (e) { continue; }
          if (u.origin === self.location.origin && /\.(?:js|css)$/.test(u.pathname)) urls.add(u.pathname + u.search);
          else if (u.origin !== self.location.origin && u.hostname === "cdn.jsdelivr.net" && /\.css$/.test(u.pathname)) urls.add(u.href);
        }
        await Promise.allSettled([...urls].map(async (u) => { const r = await fetch(u, { cache: "reload" }); if (r.ok) await cache.put(u, r); }));
      }
    } catch (e) { /* offline install: the shell fills in on the next online load */ }
    await Promise.allSettled(PRECACHE.map(async (u) => { const r = await fetch(u, { cache: "reload" }); if (r.ok) await cache.put(u, r); }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (!KEEP.includes(k)) await caches.delete(k);
    if (self.registration.navigationPreload) { try { await self.registration.navigationPreload.enable(); } catch (e) { /* ignore */ } }
    await self.clients.claim();
    const all = await self.clients.matchAll({ type: "window" });
    for (const c of all) c.postMessage({ type: "sw-active", version: SW_VERSION });
  })());
});

function withTimeout(p, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

// drop older ?v= copies of the same file once a newer one is stored
async function pruneSiblings(cache, url) {
  try {
    const u = new URL(url);
    if (!u.search) return;
    for (const k of await cache.keys()) {
      const ku = new URL(k.url);
      if (ku.origin === u.origin && ku.pathname === u.pathname && ku.search !== u.search) await cache.delete(k);
    }
  } catch (e) { /* ignore */ }
}

async function trim(cache, max) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function navigate(event) {
  const req = event.request;
  const cache = await caches.open(SHELL);
  const url = new URL(req.url);
  const home = url.pathname === "/" || url.pathname === "/index.html";
  const network = (async () => {
    const pre = event.preloadResponse ? await event.preloadResponse : null;
    const res = pre || (await fetch(req));
    if (res && res.ok && home && !url.searchParams.has("code")) cache.put("/", res.clone());
    return res;
  })();
  try {
    return await withTimeout(network, NAV_TIMEOUT);
  } catch (e) {
    // slow or offline: the cached shell now, and let the network request finish in the background
    event.waitUntil(network.catch(() => {}));
    if (home) { const c = await cache.match("/"); if (c) return c; }
    else { const c = (await caches.match(req)) || null; if (c) return c; }
    try { return await network; } catch (e2) { /* offline */ }
    return (await cache.match("/offline.html")) || Response.error();
  }
}

// ?v= assets: the cached copy answers at once; a conditional request refreshes it in the background, so a deploy
// that forgot to bump ?v= is at worst one load late instead of stuck
async function staticAsset(event) {
  const req = event.request;
  const cache = await caches.open(ASSETS);
  const hit = (await cache.match(req)) || (await (await caches.open(SHELL)).match(req));
  const refresh = fetch(req.url, { cache: "no-cache", credentials: "same-origin" }).then(async (res) => {
    if (res && res.ok) { await cache.put(req, res.clone()); await pruneSiblings(cache, req.url); await pruneSiblings(await caches.open(SHELL), req.url); }
    return res;
  });
  if (hit) { event.waitUntil(refresh.catch(() => {})); return hit; }
  return refresh;
}

async function networkFirst(req, name, ms) {
  const cache = await caches.open(name);
  try {
    const res = await withTimeout(fetch(req), ms);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (e) {
    const c = await cache.match(req, { ignoreVary: true });
    if (c) return c;
    return fetch(req);
  }
}

async function swr(req, name, max) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  const net = fetch(req).then((res) => {
    if (res && (res.ok || res.type === "opaque")) { cache.put(req, res.clone()).then(() => max && trim(cache, max)); }
    return res;
  }).catch(() => null);
  return hit || (await net) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (!/^https?:$/.test(url.protocol)) return;
  if (url.hostname.endsWith(".supabase.co")) return; // auth, sync, push registration: always the network
  if (req.headers.has("range") || req.destination === "video" || req.destination === "audio") return;

  if (url.origin === self.location.origin) {
    if (url.pathname === "/sw.js") return;
    if (req.mode === "navigate") return event.respondWith(navigate(event));
    if (/\.(?:js|css)$/.test(url.pathname) && url.search) return event.respondWith(staticAsset(event));
    if (/^\/(?:icons|og)\//.test(url.pathname) || /\.(?:png|jpe?g|webp|svg|gif|avif)$/.test(url.pathname)) return event.respondWith(swr(req, IMGS, IMG_MAX));
    if (/^\/(?:(?:news|papers)\/)?p\/manifest\.json$/.test(url.pathname)) return event.respondWith(networkFirst(req, DATA, DATA_TIMEOUT));
    if (/\.webmanifest$/.test(url.pathname) || url.pathname === "/offline.html") return event.respondWith(swr(req, SHELL));
    return;
  }
  if (url.hostname === HF_HOST && /\/posts\.jsonl$/.test(url.pathname)) return event.respondWith(networkFirst(req, DATA, DATA_TIMEOUT));
  if (FONT_HOSTS.includes(url.hostname)) return event.respondWith(swr(req, ASSETS));
  if (IMG_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith("." + h)) && req.destination === "image") return event.respondWith(swr(req, IMGS, IMG_MAX));
});

// ---- push ----
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { body: event.data ? event.data.text() : "" }; }
  const title = d.title || "open-pick";
  event.waitUntil(self.registration.showNotification(title, {
    body: d.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    tag: d.tag || "new-posts",
    renotify: true,
    lang: d.lang || undefined,
    data: { url: d.url || "/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if (new URL(c.url).origin !== self.location.origin) continue;
      try { await c.focus(); } catch (e) { /* ignore */ }
      if ("navigate" in c) { try { await c.navigate(target); } catch (e) { c.postMessage({ type: "open-url", url: target }); } } else c.postMessage({ type: "open-url", url: target });
      return;
    }
    await self.clients.openWindow(target);
  })());
});

// the browser rotated or dropped the subscription: get a new one and tell the server
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil((async () => {
    try {
      const old = event.oldSubscription;
      const sub = event.newSubscription || (await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToU8(VAPID_PUBLIC) }));
      await fetch(SUBSCRIBE_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "subscribe", subscription: sub.toJSON(), oldEndpoint: old && old.endpoint, lang: "ko" }) });
    } catch (e) { /* the page re-checks on the next visit */ }
  })());
});

function urlB64ToU8(s) {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
