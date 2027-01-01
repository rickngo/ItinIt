import { type RefObject, useLayoutEffect } from "react";
import { sure } from "@/lib/sure";

type ElementRef = RefObject<HTMLElement | null>;

export function useLiftScroll(header: ElementRef, edge: ElementRef, lifted: boolean) {
  useLayoutEffect(() => {
    if (!lifted) return;
    const node = sure(header.current);
    const box = sure(node.closest<HTMLElement>(".ag-scroll"));
    const timeline = sure(node.closest<HTMLElement>(".ag-timeline"));
    const original = box.scrollTop;
    const limit = box.getBoundingClientRect().top + parseFloat(box.style.scrollPaddingTop || "0");
    if (sure(edge.current).getBoundingClientRect().top < limit - 1) return;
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
          ".ag-event,.ag-region-header .ag-event-title,.ag-parent-edge,.ag-separate-plans-edge,.ag-resize",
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
