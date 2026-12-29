import { useEffect, useEffectEvent } from "react";

/** Loads what is likely to be needed next. A failure shows once it is needed. */
export function usePreload(load: () => Promise<unknown>) {
  const start = useEffectEvent(() => void load().catch(() => {}));
  useEffect(() => {
    start();
  }, []);
}
