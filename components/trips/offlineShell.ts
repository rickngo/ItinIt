const loaded = () =>
  new Promise<void>((resolve) => {
    if (document.readyState === "complete") resolve();
    else window.addEventListener("load", () => resolve(), { once: true });
  });

/** Keeps the code of the page as it is now, so that the page opens without a connection. */
export async function keepOfflineShell() {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
  await loaded();
  await navigator.serviceWorker.register("/sw.js");
  const { active } = await navigator.serviceWorker.ready;
  const assets = performance
    .getEntriesByType("resource")
    .map((resource) => resource.name)
    .filter((url) => url.startsWith(location.origin + "/_next/static/"));
  active?.postMessage({ keep: assets, release: process.env.RELEASE ?? "" });
}
