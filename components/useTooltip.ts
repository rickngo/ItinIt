import { useLayoutEffect, type RefObject } from "react";

/** Places a manual popover beside its anchor and closes it on Escape, scroll or resize. */
export function useTooltip(
  anchorRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
  open: boolean,
  close: () => void,
  align: "left" | "right",
  content: unknown,
) {
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    if (!open || !anchor || !panel) return;

    const edge = 8;
    const { left, right, top, bottom } = anchor.getBoundingClientRect();
    const below = window.innerHeight - bottom - edge;
    const above = top - edge;
    panel.showPopover();
    const placeAbove = panel.offsetHeight > below && above > below;
    panel.style.maxHeight = Math.max(0, placeAbove ? above : below) + "px";
    panel.style.top = (placeAbove ? top - panel.offsetHeight : bottom) + "px";
    panel.style.left = Math.max(edge, Math.min(
      align === "left" ? left : right - panel.offsetWidth,
      document.documentElement.clientWidth - panel.offsetWidth - edge,
    )) + "px";

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }
    function dismissOnScroll(event: Event) {
      if (!(event.target instanceof Node) || !panel?.contains(event.target)) close();
    }
    window.addEventListener("keydown", dismissOnEscape, true);
    window.addEventListener("scroll", dismissOnScroll, true);
    window.addEventListener("resize", close);
    return () => {
      panel.hidePopover();
      panel.style.maxHeight = "";
      window.removeEventListener("keydown", dismissOnEscape, true);
      window.removeEventListener("scroll", dismissOnScroll, true);
      window.removeEventListener("resize", close);
    };
    // Callers pass a new close function on every render, so it stays out of this list.
  }, [open, align, content]);
}
