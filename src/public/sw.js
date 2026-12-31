// Network-first so a refresh always gets the deployed build; the cache is only
// an offline fallback. Uploads and /version.json never touch the cache.
const CACHE = "hashit-shell-v1";
const SHELL = [
  "/",
  "/privacy",
  "/release-ui.js",
  "/vendor/md5.umd.min.js",
  "/vendor/sha1.umd.min.js",
  "/vendor/sha256.umd.min.js",
  "/vendor/sha512.umd.min.js",
  "/manifest.webmanifest",
  "/favicon.ico",
  "/icons/icon.svg",
  "/icons/icon-192.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("hashit-") && key !== CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    !SHELL.includes(url.pathname)
  )
    return;

  const response = fetch(request);
  event.respondWith(
    response.catch(
      async () => (await caches.match(url.pathname)) || Response.error()
    )
  );
  event.waitUntil(
    response
      .then(async (fresh) => {
        if (!fresh.ok || fresh.redirected) return;
        const copy = fresh.clone();
        await (await caches.open(CACHE)).put(url.pathname, copy);
      })
      .catch(() => {})
  );
});
