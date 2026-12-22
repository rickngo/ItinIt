import { useEffect, useRef, useState } from "react";

/**
 * Whether the pointer is idle. Redrawing the agenda under a drag or a resize
 * would move the target. `waiting` limits re-renders to when somebody cares.
 */
export function useQuiet(waiting: boolean) {
  const gesture = useRef({ pressed: false, dragging: false });
  const [, release] = useState(0);
  useEffect(() => {
    const set = (change: Partial<typeof gesture.current>) => () => {
      Object.assign(gesture.current, change);
    };
    const events = {
      pointerdown: set({ pressed: true }),
      pointerup: set({ pressed: false }),
      pointercancel: set({ pressed: false }),
      dragstart: set({ dragging: true }),
      dragend: set({ dragging: false, pressed: false }),
      drop: set({ dragging: false, pressed: false }),
    };
    for (const [name, run] of Object.entries(events)) window.addEventListener(name, run, true);
    return () => {
      for (const [name, run] of Object.entries(events)) window.removeEventListener(name, run, true);
    };
  }, []);
  useEffect(() => {
    if (!waiting) return;
    // Poll instead of rendering inside the gesture's own event.
    const timer = window.setInterval(() => release((n) => n + 1), 200);
    return () => window.clearInterval(timer);
  }, [waiting]);
  return () => !gesture.current.pressed && !gesture.current.dragging;
}

export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}
