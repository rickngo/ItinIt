import { type MouseEvent, useRef, useState } from "react";
import { useAnchor } from "./useAnchor";

const byTouch = (event: MouseEvent) =>
  ["touch", "pen"].includes((event.nativeEvent as Partial<PointerEvent>).pointerType ?? "");

/** Holding a finger on a card lifts it, so only a mouse or the keyboard opens the menu. */
export function useContextMenu<Target>() {
  const anchor = useAnchor("--menu");
  const [shown, show] = useState<{ target: Target; at: { left: number; top: number }; serial: number }>();
  const opened = useRef(0);
  return {
    anchor,
    shown,
    close: () => show(undefined),
    /** Without an area, the point stays where it is on the screen. */
    open(event: MouseEvent, target: Target, area?: Element) {
      if (event.defaultPrevented || byTouch(event)) return;
      event.preventDefault();
      event.stopPropagation();
      const { left, top } = area?.getBoundingClientRect() ?? { left: 0, top: 0 };
      const at = { left: event.clientX - left, top: event.clientY - top };
      show({ target, at, serial: ++opened.current });
    },
  };
}
