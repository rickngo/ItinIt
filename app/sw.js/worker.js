const CACHE = "itinit-" + VERSION;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(["/", ...FILES]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => {
        const older = names.filter((name) => name !== CACHE).slice(0, -1);
        return Promise.all(older.map((name) => caches.delete(name)));
      })
      .then(() => self.clients.claim()),
  );
});

const savedPage = () => caches.open(CACHE).then((cache) => cache.match("/"));

async function page(request) {
  try {
    const answer = await fetch(request);
    return answer.status < 500 ? answer : ((await savedPage()) ?? answer);
  } catch (error) {
    const saved = await savedPage();
    if (saved) return saved;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (request.mode === "navigate" && /^\/(trips\/|share\/|$)/.test(url.pathname))
    event.respondWith(page(request));
  else if (url.pathname.startsWith("/_next/static/"))
    event.respondWith(caches.match(request, { ignoreSearch: true }).then((kept) => kept ?? fetch(request)));
});
