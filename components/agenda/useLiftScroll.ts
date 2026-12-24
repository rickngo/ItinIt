import { type RefObject, useLayoutEffect } from "react";

type ElementRef = RefObject<HTMLElement | null>;

/** Makes room for a card that grew upward under the dates, and puts the calendar back when it closes. */
export function useLiftScroll(header: ElementRef, edge: ElementRef, lifted: boolean) {
  useLayoutEffect(() => {
    if (!lifted) return;
    const node = header.current!;
    const box = node.closest<HTMLElement>(".ag-scroll")!;
    const timeline = node.closest<HTMLElement>(".ag-timeline")!;
    const original = box.scrollTop;
    const limit = box.getBoundingClientRect().top + parseFloat(box.style.scrollPaddingTop || "0");
    const delta = Math.min(0, node.getBoundingClientRect().top - limit - 3);
    const extra = Math.max(0, -original - delta);
    if (extra) timeline.style.marginTop = extra + "px";
    box.scrollTop = original + delta + extra;
    const destination = box.scrollTop;
    let restore = true;
    const scroll = () => {
      if (Math.abs(box.scrollTop - destination) > 1) restore = false;
    };
    const select = (event: Event) => {
      if (
        (event.target as Element).closest(
          ".ag-event,.ag-region-header .ag-event-title,.ag-parent-edge,.ag-split-edge,.ag-resize",
        ) &&
        !edge.current?.contains(event.target as Node)
      )
        restore = false;
    };
    box.addEventListener("scroll", scroll);
    box.addEventListener("pointerdown", select, true);
    box.addEventListener("dragstart", select, true);
    return () => {
      box.removeEventListener("scroll", scroll);
      box.removeEventListener("pointerdown", select, true);
      box.removeEventListener("dragstart", select, true);
      if (extra) {
        timeline.style.marginTop = "";
        if (!restore) box.scrollTop -= extra;
      }
      if (restore) box.scrollTop = original;
    };
  }, [lifted, header, edge]);
}
