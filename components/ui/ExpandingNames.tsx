import { type RefObject, useEffect, useRef, useState } from "react";
import { useTooltip } from "./useTooltip";

// Match the name's type, so that it stays still while the window opens around it.
export function matchType(name: HTMLElement, panel: HTMLElement) {
  const { fontFamily, fontSize, fontStyle, fontWeight, letterSpacing } = getComputedStyle(name);
  Object.assign(panel.style, { fontFamily, fontSize, fontStyle, fontWeight, letterSpacing });
}

/**
 * Expands every shortened `[data-name]` on the board's cards in place, on hover and
 * keyboard focus. The window opens exactly over the name and nothing else moves. One
 * window serves them all. It closes on a press, so it never covers a drag. The card
 * needs an accessible name with the full text, because the window is only visual.
 */
export function useExpandingCardNames(board: RefObject<HTMLElement | null>) {
  const element = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [name, setName] = useState("");
  const close = () => setName("");
  useTooltip(element, panel, !!name, close, "over", name);

  useEffect(() => {
    const root = board.current;
    if (!root) return;
    const card = (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLElement>("[data-ag-entry]") : null;
    function expand(target: EventTarget | null) {
      const label = card(target)?.querySelector<HTMLElement>("[data-name]");
      if (!label || !panel.current || label.scrollWidth <= label.clientWidth) return setName("");
      element.current = label;
      matchType(label, panel.current);
      setName(label.textContent ?? "");
    }
    const over = (event: globalThis.PointerEvent) => {
      if (event.pointerType !== "touch" && !event.buttons && card(event.target) !== card(event.relatedTarget))
        expand(event.target);
    };
    const focus = (event: globalThis.FocusEvent) => {
      if (event.target instanceof Element && event.target.matches(":focus-visible")) expand(event.target);
    };
    const hide = () => setName("");
    root.addEventListener("pointerover", over);
    root.addEventListener("pointerleave", hide);
    root.addEventListener("focusin", focus);
    root.addEventListener("focusout", hide);
    root.addEventListener("pointerdown", hide, true);
    root.addEventListener("dragstart", hide, true);
    return () => {
      root.removeEventListener("pointerover", over);
      root.removeEventListener("pointerleave", hide);
      root.removeEventListener("focusin", focus);
      root.removeEventListener("focusout", hide);
      root.removeEventListener("pointerdown", hide, true);
      root.removeEventListener("dragstart", hide, true);
    };
  }, [board]);

  return (
    <div ref={panel} popover="manual" aria-hidden="true" className="interest-tooltip expanding-names">
      <ul>
        <li>{name}</li>
      </ul>
    </div>
  );
}
