import type { PointerEvent } from "react";
import { useEffect, useRef, useState } from "react";

/** Which outing has its possible stops open. A click elsewhere or Escape closes them. */
export function usePossibleStops() {
  const [openRegion, setOpenRegion] = useState<string | null>(null);
  // A click on free time that closes the stops shouldn't also add an activity there.
  const closing = useRef(false);
  function notePress(event: PointerEvent<HTMLElement>) {
    closing.current = Boolean(
      openRegion &&
      (event.target === event.currentTarget ||
        (event.target instanceof Element && event.target.closest(".ag-gap"))),
    );
  }
  const pressClosesStops = () => closing.current;
  function endPress() {
    closing.current = false;
  }
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  function closeStops() {
    setOpenRegion(null);
    trigger.current?.focus();
  }
  useEffect(() => {
    if (!openRegion) return;
    function outside(event: Event) {
      if (
        event.target instanceof Node &&
        !panel.current?.contains(event.target) &&
        !trigger.current?.contains(event.target)
      )
        setOpenRegion(null);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeStops();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [openRegion]);
  return { openRegion, setOpenRegion, closeStops, notePress, pressClosesStops, endPress, panel, trigger };
}
