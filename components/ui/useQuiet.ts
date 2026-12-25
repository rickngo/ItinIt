import { useEffect, useRef, useState } from "react";

/**
 * Whether the pointer is idle. Redrawing the agenda under a drag or a resize
 * would move the target. `waiting` limits re-renders to when somebody cares.
 */
export function useQuiet(waiting: boolean) {
  const gesture = useRef({ pressed: false, dragging: false });
  const [, release] = useState(0);
  useEffect(() => {
    const now = gesture.current;
    let timer: number | undefined;
    const press = () => void (now.pressed = true);
    const drag = () => void (now.dragging = true);
    const lift = () => {
      now.pressed = false;
      if (!waiting) return;
      window.clearTimeout(timer);
      // The click that ends the gesture comes first.
      timer = window.setTimeout(() => release((n) => n + 1), 100);
    };
    const land = () => {
      now.dragging = false;
      lift();
    };
    const events = {
      pointerdown: press,
      pointerup: lift,
      pointercancel: lift,
      dragstart: drag,
      dragend: land,
      drop: land,
    };
    for (const [name, run] of Object.entries(events)) window.addEventListener(name, run, true);
    return () => {
      window.clearTimeout(timer);
      for (const [name, run] of Object.entries(events)) window.removeEventListener(name, run, true);
    };
  }, [waiting]);
  return () => !gesture.current.pressed && !gesture.current.dragging;
}
