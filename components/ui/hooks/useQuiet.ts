import { useState, useSyncExternalStore } from "react";

function watchGestures() {
  let changed = () => {};
  let pressed = false;
  let dragging = false;
  let timer: number | undefined;
  const settle = () => {
    window.clearTimeout(timer);
    // eslint-disable-next-line no-restricted-properties -- The click that ends the gesture comes first, and no event tells when none will come.
    timer = window.setTimeout(() => {
      timer = undefined;
      changed();
    }, 100);
  };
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
    quiet: () => !pressed && !dragging && timer === undefined,
    listen: (tell: () => void) => {
      changed = tell;
      for (const [name, run] of Object.entries(events)) window.addEventListener(name, run, true);
      return () => {
        window.clearTimeout(timer);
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
