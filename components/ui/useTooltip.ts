import { useEffectEvent, useLayoutEffect, type RefObject } from "react";

/**
 * Places a manual popover by its anchor and closes it on Escape, scroll or resize.
 * "below" lines up the right edges. "over" covers the anchor, with the first list
 * item exactly on top of it, so the anchor appears to expand.
 */
export function useTooltip(
  anchorRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
  open: boolean,
  close: () => void,
  placement: "below" | "over",
  content: unknown,
) {
  const onClose = useEffectEvent(close);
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
    const first = placement === "over" ? panel.querySelector("li") : null;
    let x = right - panel.offsetWidth;
    if (first) {
      const inner = first.getBoundingClientRect();
      const outer = panel.getBoundingClientRect();
      const inset = inner.left - outer.left;
      const y = top + (bottom - top - inner.height) / 2 - (inner.top - outer.top);
      x = left - inset;
      panel.style.minWidth = right - left + inset * 2 + "px";
      panel.style.maxHeight = window.innerHeight - y - edge + "px";
      panel.style.top = y + "px";
    } else {
      panel.style.maxHeight = Math.max(0, placeAbove ? above : below) + "px";
      panel.style.top = (placeAbove ? top - panel.offsetHeight : bottom) + "px";
    }
    panel.style.left =
      Math.max(edge, Math.min(x, document.documentElement.clientWidth - panel.offsetWidth - edge)) + "px";

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
    function dismissOnScroll(event: Event) {
      if (!(event.target instanceof Node) || !panel?.contains(event.target)) onClose();
    }
    const resized = () => onClose();
    window.addEventListener("keydown", dismissOnEscape, true);
    window.addEventListener("scroll", dismissOnScroll, true);
    window.addEventListener("resize", resized);
    return () => {
      panel.hidePopover();
      panel.style.maxHeight = "";
      window.removeEventListener("keydown", dismissOnEscape, true);
      window.removeEventListener("scroll", dismissOnScroll, true);
      window.removeEventListener("resize", resized);
    };
  }, [anchorRef, panelRef, open, placement, content]);
}
