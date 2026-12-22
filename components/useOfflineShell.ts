import { useEffect } from "react";

/** Keep the page itself available without a connection. Trips are never cached here. */
export function useOfflineShell() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    async function keep() {
      await navigator.serviceWorker.register("/sw.js");
      const { active } = await navigator.serviceWorker.ready;
      const assets = performance
        .getEntriesByType("resource")
        .map((entry) => entry.name)
        .filter((url) => url.startsWith(location.origin + "/_next/static/"));
      active?.postMessage({ keep: assets });
    }
    // Reading offline is an extra. Planning works without it.
    const start = () => void keep().catch(() => {});
    if (document.readyState === "complete") return start();
    window.addEventListener("load", start, { once: true });
    return () => window.removeEventListener("load", start);
  }, []);
}
