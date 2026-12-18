/*
 * BBM CRM service worker — only what an installable app (and the Android APK
 * made with PWABuilder) needs. Nothing is cached: every page and API call
 * goes to the network, so the app always shows live data. When the phone is
 * offline, opening a page shows offline.html instead of the browser's error.
 */
const OFFLINE_URL = "/offline.html";
const CACHE = "bbm-crm-offline-v2";
const OFFLINE_ASSETS = [OFFLINE_URL, "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(OFFLINE_ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  // Page loads get the offline page; the offline page's own logo comes from
  // the cache when there's no network. Everything else is untouched.
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE_URL)));
    return;
  }
  const url = new URL(event.request.url);
  if (url.origin === self.location.origin && OFFLINE_ASSETS.includes(url.pathname)) {
    event.respondWith(fetch(event.request).catch(() => caches.match(url.pathname)));
  }
});
