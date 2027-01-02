import { useEffect, useEffectEvent } from "react";
import { every } from "../timers";
import { useListener } from "./useListener";

export function useReconnect(retry: () => void, active: boolean) {
  const attempt = useEffectEvent(() => {
    if (navigator.onLine) retry();
  });
  // Outside: A browser doesn't notice that a server came back.
  useEffect(() => {
    if (!active) return;
    return every(30_000, () => attempt());
  }, [active]);
  useListener("window", "online", retry, { active });
}
