const SHELL_CACHE = "techtube-shell-v4";
const STATIC_CACHE = "techtube-static-v4";
const ACTIVE_CACHES = [SHELL_CACHE, STATIC_CACHE];
const APP_SHELL = ["/", "/offline.html", "/manifest.json", "/icon.svg", "/techtube-logo.svg"];

function isQuotaError(error) {
  return error instanceof DOMException && error.name === "QuotaExceededError";
}

async function cacheResponse(cache, request, response, allowStaticEviction = false) {
  try {
    await cache.put(request, response.clone());
    return true;
  } catch (error) {
    if (!allowStaticEviction || !isQuotaError(error)) return false;
    const keys = await cache.keys().catch(() => []);
    const assets = keys.filter((key) => new URL(key.url).pathname.startsWith("/_next/static/"));
    const evictCount = Math.max(1, Math.ceil(assets.length / 3));
    await Promise.all(assets.slice(0, evictCount).map((key) => cache.delete(key)));
    try {
      await cache.put(request, response.clone());
      return true;
    } catch {
      return false;
    }
  }
}

function extractStaticAssets(markup) {
  const assets = new Set();
  const expression = /(?:src|href)=["']([^"']*\/_next\/static\/[^"']+)["']/g;
  let match = expression.exec(markup);
  while (match) {
    assets.add(new URL(match[1], self.location.origin).href);
    match = expression.exec(markup);
  }
  return [...assets];
}

function isNextRscRequest(request, url) {
  const accept = request.headers.get("accept") ?? "";
  return url.searchParams.has("_rsc") ||
    request.headers.has("rsc") ||
    request.headers.has("next-router-prefetch") ||
    request.headers.has("next-router-state-tree") ||
    accept.includes("text/x-component");
}

async function staleWhileRevalidate(event, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(event.request);
  const update = fetch(event.request).then(async (response) => {
    if (response.ok) {
      await cacheResponse(cache, event.request, response, cacheName === STATIC_CACHE);
    }
    return response;
  });
  if (cached) {
    event.waitUntil(update.then(() => undefined, () => undefined));
    return cached;
  }
  try {
    return await update;
  } catch {
    return Response.error();
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL_CACHE);
    await Promise.all(APP_SHELL.map(async (path) => {
      try {
        const response = await fetch(path, { cache: "reload" });
        if (response.ok) await cacheResponse(shell, path, response);
      } catch {
        return;
      }
    }));

    const home = await shell.match("/");
    if (home) {
      try {
        const assets = extractStaticAssets(await home.clone().text());
        const staticCache = await caches.open(STATIC_CACHE);
        await Promise.all(assets.map(async (asset) => {
          try {
            const response = await fetch(asset, { cache: "reload" });
            if (response.ok) await cacheResponse(staticCache, asset, response, true);
          } catch {
            return;
          }
        }));
      } catch {
        // The app shell remains usable even if optional static-asset warmup fails.
      }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => !ACTIVE_CACHES.includes(key))
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || isNextRscRequest(request, url)) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(staleWhileRevalidate(event, STATIC_CACHE));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok && url.pathname === "/") {
          const shell = await caches.open(SHELL_CACHE);
          await cacheResponse(shell, "/", response);
        }
        return response;
      } catch {
        const shell = await caches.open(SHELL_CACHE);
        return (await shell.match("/")) ??
          (await shell.match("/offline.html")) ??
          Response.error();
      }
    })());
    return;
  }

  if (APP_SHELL.includes(url.pathname)) {
    event.respondWith(staleWhileRevalidate(event, SHELL_CACHE));
  }
});
