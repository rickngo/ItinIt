import { useState, useSyncExternalStore } from "react";
import { createPause } from "../timers";

/** Milliseconds. The click that ends a gesture comes first, and no event tells when none will come. */
const clickGap = 100;

function watchGestures() {
  let changed = () => {};
  let pressed = false;
  let dragging = false;
  const pause = createPause();
  const settle = () => pause.start(() => changed(), clickGap);
  const events = {
    pointerdown: () => {
      pressed = true;
    },
    pointerup: () => {
      pressed = false;
      settle();
    },
    pointercancel: () => {
      pressed = false;
      settle();
    },
    dragstart: () => {
      dragging = true;
    },
    dragend: () => {
      pressed = dragging = false;
      settle();
    },
    drop: () => {
      pressed = dragging = false;
      settle();
    },
  };
  return {
    quiet: () => !pressed && !dragging && !pause.running(),
    listen: (tell: () => void) => {
      changed = tell;
      for (const [name, run] of Object.entries(events)) window.addEventListener(name, run, true);
      return () => {
        pause.stop();
        for (const [name, run] of Object.entries(events)) window.removeEventListener(name, run, true);
      };
    },
  };
}

export function useQuiet(waiting: boolean) {
  const [gestures] = useState(watchGestures);
  return useSyncExternalStore(
    gestures.listen,
    () => !waiting || gestures.quiet(),
    () => true,
  );
}
