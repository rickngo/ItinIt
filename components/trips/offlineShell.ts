const loaded = () =>
  new Promise<void>((resolve) => {
    if (document.readyState === "complete") resolve();
    else window.addEventListener("load", () => resolve(), { once: true });
  });

export async function keepOfflineShell() {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
  await loaded();
  await navigator.serviceWorker.register("/sw.js");
}
