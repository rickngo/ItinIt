import { type MouseEvent, type PointerEvent, useEffect, useRef, useState } from "react";

/** A tap this close to the controls is meant for them. */
const reach = 22;

/**
 * A finger can't hover, so its first tap in free time shows the controls there and the next one uses them.
 * A mouse on the same screen keeps hovering.
 */
export function useGapTouch({
  list,
  direct,
  stopped,
}: {
  list: boolean;
  /** A tap opens the choices right away, without other controls. */
  direct: boolean;
  /** This press already did something else. */
  stopped: () => boolean;
}) {
  const [touch, setTouch] = useState(false);
  /** How far down the gap the controls show. */
  const [shown, show] = useState<number>();
  const gap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (shown === undefined) return;
    function outside(event: Event) {
      if (!gap.current?.contains(event.target as Node)) show(undefined);
    }
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [shown]);

  return {
    gap,
    /** A tap leaves the browser's own hover behind, which then doesn't count. */
    touch,
    shown: shown !== undefined,
    noteTouch: (event: PointerEvent) => setTouch(event.pointerType === "touch"),
    onClickCapture(event: MouseEvent<HTMLElement>) {
      // The keyboard and screen readers press a control itself.
      if (!touch || direct || !event.detail || stopped()) return;
      const element = event.currentTarget;
      const at = event.clientY - element.getBoundingClientRect().top;
      const visible = list
        ? shown !== undefined || !(event.target as Element).closest(".ag-gap-tool")
        : shown !== undefined && Math.abs(at - shown) <= reach;
      if (!visible) event.stopPropagation();
      if (visible && shown !== undefined) return;
      element.style.setProperty("--ag-pointer", at + "px");
      show(at);
    },
  };
}
