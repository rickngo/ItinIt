import { useEffect, useState, useSyncExternalStore } from "react";

function watchGestures() {
  const listeners = new Set<() => void>();
  let pressed = false;
  let dragging = false;
  let timer: number | undefined;
  const settle = () => {
    window.clearTimeout(timer);
    // The click that ends the gesture comes first.
    timer = window.setTimeout(() => {
      timer = undefined;
      for (const changed of listeners) changed();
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
    subscribe: (changed: () => void) => {
      listeners.add(changed);
      return () => void listeners.delete(changed);
    },
    listen: () => {
      for (const [name, run] of Object.entries(events)) window.addEventListener(name, run, true);
      return () => {
        window.clearTimeout(timer);
        for (const [name, run] of Object.entries(events)) window.removeEventListener(name, run, true);
      };
    },
  };
}

/**
 * Whether the pointer is idle. Redrawing the agenda under a drag or a resize
 * would move the target. `waiting` limits re-renders to when somebody cares.
 */
export function useQuiet(waiting: boolean) {
  const [gestures] = useState(watchGestures);
  useEffect(() => gestures.listen(), [gestures]);
  return useSyncExternalStore(
    gestures.subscribe,
    () => !waiting || gestures.quiet(),
    () => true,
  );
}
