import { useEffect } from "react";

export function useOfflineShell() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    async function keep() {
      await navigator.serviceWorker.register("/sw.js");
      const { active } = await navigator.serviceWorker.ready;
      const assets = performance
        .getEntriesByType("resource")
        .map((resource) => resource.name)
        .filter((url) => url.startsWith(location.origin + "/_next/static/"));
      active?.postMessage({ keep: assets, release: process.env.RELEASE ?? "" });
    }
    const start = () => void keep().catch(() => {});
    if (document.readyState === "complete") return start();
    window.addEventListener("load", start, { once: true });
    return () => window.removeEventListener("load", start);
  }, []);
}
