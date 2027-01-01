import { useSyncExternalStore } from "react";
import { every } from "../timers";

const minute = () => Math.floor(Date.now() / 60_000);

function subscribe(changed: () => void) {
  const stop = every(15_000, changed);
  document.addEventListener("visibilitychange", changed);
  return () => {
    stop();
    document.removeEventListener("visibilitychange", changed);
  };
}

export const useMinute = () => useSyncExternalStore(subscribe, minute, () => 0);
