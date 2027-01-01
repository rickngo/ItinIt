import { useEffect, useEffectEvent } from "react";

export function usePreload(load: () => Promise<unknown>) {
  const start = useEffectEvent(() => void load().catch(() => {}));
  useEffect(() => {
    start();
  }, []);
}
