const loaded = () =>
  new Promise<void>((resolve) => {
    if (document.readyState === "complete") resolve();
    else window.addEventListener("load", () => resolve(), { once: true });
  });

/** Keeps the page and all its code on the device, so that it opens without a connection. */
export async function keepOfflineShell() {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
  await loaded();
  await navigator.serviceWorker.register("/sw.js");
}
