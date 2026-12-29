const CACHE = "itinit-shell-1";
const RELEASE = "/release";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  const { keep, release } = event.data ?? {};
  if (!Array.isArray(keep)) return;
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      const known = new Set((await cache.keys()).map((request) => request.url));
      const stored = await cache.match("/");
      const page = stored ?? (await fetch("/"));
      const needed = [...new Set([...keep, ...filesOf(await page.clone().text())])];
      await Promise.all(needed.filter((url) => !known.has(url)).map((url) => cache.add(url).catch(() => {})));
      if (!stored) await store(cache, "/", page);
      if ((await (await cache.match(RELEASE))?.text()) === release) return;
      const old = [...known].filter(
        (url) => new URL(url).pathname.startsWith("/_next/static/") && !needed.includes(url),
      );
      await Promise.all(old.map((url) => cache.delete(url)));
      await cache.put(RELEASE, new Response(release));
    }),
  );
});

// The server can send another page than the open one, such as after signing in, with other files.
const filesOf = (html) =>
  [...html.matchAll(/\/_next\/static\/[^"'\\\s]+\.(?:js|css)/g)].map(([path]) => location.origin + path);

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
  if (request.mode === "navigate" && /^\/(trips\/|$)/.test(url.pathname)) event.respondWith(page(request));
  else if (url.pathname.startsWith("/_next/static/")) event.respondWith(asset(request));
});
