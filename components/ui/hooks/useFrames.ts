import { useEffect, useEffectEvent } from "react";
import { eachFrame } from "../timers";

export function useFrames(active: boolean, draw: (now: number) => void) {
  const drawn = useEffectEvent(draw);
  useEffect(() => {
    if (!active) return;
    return eachFrame((now) => drawn(now));
  }, [active]);
}
