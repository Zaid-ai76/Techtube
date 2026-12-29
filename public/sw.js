const CACHE_NAME = "techtube-shell-v2";
const NEWS_CACHE = "techtube-news-v1";
const APP_SHELL = ["/", "/offline.html", "/manifest.json", "/icon.svg", "/techtube-logo.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => ![CACHE_NAME, NEWS_CACHE].includes(key))
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (url.pathname === "/api/news") {
    event.respondWith(
      caches.open(NEWS_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const network = fetch(request)
          .then((response) => {
            if (response.ok) void cache.put(request, response.clone());
            return response;
          })
          .catch(() => cached ?? new Response(
            JSON.stringify({ error: "You are offline and no cached news is available." }),
            { status: 503, headers: { "Content-Type": "application/json" } },
          ));
        event.waitUntil(network.then(() => undefined));
        return cached ?? network;
      }),
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match("/")) ?? (await cache.match("/offline.html")) ?? Response.error();
      }),
    );
  }
});
