// Keeps Slideline working with no connection: every file the page loads is kept as it arrives,
// so a format that opened once opens offline too. Built files carry a hash in their name and
// never change, so they come from the cache first; everything else (the page, the icons, the
// manifest) comes from the network while there is one, so a new deploy shows on the next visit.
// The remote still needs the internet.
const CACHE = "slideline";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // other sites, and Vercel's page view counter, go straight to the network
  if (
    request.method !== "GET" ||
    url.origin !== location.origin ||
    url.pathname.startsWith("/_vercel/")
  )
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (url.pathname.includes("/assets/")) {
        const hit = await cache.match(request);
        if (hit) return hit;
      }
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch (error) {
        const kept = await cache.match(request, { ignoreSearch: true });
        if (kept) return kept;
        throw error;
      }
    })(),
  );
});
