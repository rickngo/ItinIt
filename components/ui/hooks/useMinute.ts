import { useSyncExternalStore } from "react";

const minute = () => Math.floor(Date.now() / 60_000);

function subscribe(changed: () => void) {
  // eslint-disable-next-line no-restricted-properties -- The clock moves on by itself.
  const timer = window.setInterval(changed, 15_000);
  document.addEventListener("visibilitychange", changed);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", changed);
  };
}

export const useMinute = () => useSyncExternalStore(subscribe, minute, () => 0);
