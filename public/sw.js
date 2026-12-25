/*
 * Service Worker KaryaKita Hub — Strict Network-First.
 * Hanya halaman /offline (dan satu ikon) yang disimpan. Halaman HTML dinamis, /api/*, dan bundle
 * /_next/* tidak pernah di-cache, sehingga aplikasi selalu memakai versi terbaru dari server.
 */
const OFFLINE_CACHE = "karyakita-hub-offline-v1";
const OFFLINE_URL = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => cache.addAll([new Request(OFFLINE_URL, { cache: "reload" }), "/icons/icon-192.png"]))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== OFFLINE_CACHE).map((key) => caches.delete(key)));
      if (self.registration.navigationPreload) {
        try {
          await self.registration.navigationPreload.enable();
        } catch (_) {
          /* tidak didukung: tetap fetch biasa */
        }
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_next/")) return;

  // Selain navigasi halaman, biarkan browser menangani seperti biasa (tanpa cache SW).
  if (request.mode !== "navigate") return;

  event.respondWith(
    (async () => {
      try {
        const preloaded = await event.preloadResponse;
        if (preloaded) return preloaded;
        return await fetch(request);
      } catch (_) {
        const cache = await caches.open(OFFLINE_CACHE);
        const offline = await cache.match(OFFLINE_URL);
        return offline || new Response("Kamu sedang offline.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      }
    })()
  );
});
