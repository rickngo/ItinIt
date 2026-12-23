// Keeps the planner page and its scripts for opening without a connection.
// Trips stay in browser storage, where sign-out erases them. Nothing here is personal.
const CACHE = "itinit-shell-1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

// An open page lists the files it runs on, which covers the first visit too.
self.addEventListener("message", (event) => {
  const keep = event.data?.keep;
  if (!Array.isArray(keep)) return;
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      const known = new Set((await cache.keys()).map((request) => request.url));
      await Promise.all(keep.filter((url) => !known.has(url)).map((url) => cache.add(url).catch(() => {})));
      if (!(await cache.match("/"))) await store(cache, "/", await fetch("/"));
    }),
  );
});

// A sign-in page or an error must never replace the planner.
async function store(cache, key, response) {
  if (response.ok && !response.redirected && response.type === "basic")
    await cache.put(key, response.clone());
  return response;
}

async function page(request) {
  const cache = await caches.open(CACHE);
  try {
    return await store(cache, "/", await fetch(request));
  } catch (error) {
    const saved = await cache.match("/");
    if (saved) return saved;
    throw error;
  }
}

async function asset(request) {
  const cache = await caches.open(CACHE);
  return (await cache.match(request)) ?? store(cache, request, await fetch(request));
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  // Every trip address is the same page.
  if (request.mode === "navigate" && /^\/(trips\/|$)/.test(url.pathname)) event.respondWith(page(request));
  else if (url.pathname.startsWith("/_next/static/")) event.respondWith(asset(request));
});
