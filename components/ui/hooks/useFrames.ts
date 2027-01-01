import { useEffect, useEffectEvent } from "react";
import { eachFrame } from "../timers";

/** Draws in every frame while it is active. */
export function useFrames(active: boolean, draw: (now: number) => void) {
  const drawn = useEffectEvent(draw);
  useEffect(() => {
    if (!active) return;
    return eachFrame((now) => drawn(now));
  }, [active]);
}
