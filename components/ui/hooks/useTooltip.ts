import { useLayoutEffect, type RefObject } from "react";
import { useEscapeFirst, useListener } from "./useListener";

export function useTooltip(
  anchorRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
  open: boolean,
  close: () => void,
  placement: "below" | "over",
  content: unknown,
) {
  useEscapeFirst(close, open, { inDialogs: true });
  useListener("window", "resize", close, { active: open });
  useListener(
    "window",
    "scroll",
    ({ target }) => {
      if (!(target instanceof Node) || !panelRef.current?.contains(target)) close();
    },
    { active: open, capture: true },
  );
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

    return () => {
      panel.hidePopover();
      panel.style.maxHeight = "";
    };
  }, [anchorRef, panelRef, open, placement, content]);
}
