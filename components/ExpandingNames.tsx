import { useEffect, useRef, useState, type FocusEvent, type PointerEvent, type RefObject } from "react";
import { useTooltip } from "./useTooltip";

// Match the name's type, so that it stays still while the window opens around it.
function matchType(name: HTMLElement, panel: HTMLElement) {
  const { fontFamily, fontSize, fontStyle, fontWeight, letterSpacing } = getComputedStyle(name);
  Object.assign(panel.style, { fontFamily, fontSize, fontStyle, fontWeight, letterSpacing });
}

/**
 * Expands a shortened name in place on hover and keyboard focus. The window opens
 * exactly over the name and nothing else moves. Spread `anchor` on the element whose
 * first span holds the name, and render `expansion` beside it. The element needs an
 * accessible name with the full text, because the window is only visual.
 */
export function useExpandingNames(names: string[], blocked = false) {
  const element = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  useTooltip(element, panel, open && !blocked, close, "over", names.join("\n"));

  function expand() {
    const anchor = element.current;
    const name = anchor?.querySelector("span");
    if (!anchor || !panel.current || !name) return;
    matchType(anchor, panel.current);
    // Only expand when something is left out.
    setOpen(names.length > 1 || name.scrollWidth > name.clientWidth);
  }

  return {
    close,
    anchor: {
      ref: (node: HTMLElement | null) => {
        element.current = node;
      },
      onPointerEnter: (event: PointerEvent) => {
        if (event.pointerType !== "touch") expand();
      },
      onPointerLeave: (event: PointerEvent) => {
        if (!event.currentTarget.matches(":focus-visible")) close();
      },
      onFocus: (event: FocusEvent) => {
        if (event.currentTarget.matches(":focus-visible")) expand();
      },
      onBlur: (event: FocusEvent) => {
        if (!event.currentTarget.matches(":hover")) close();
      },
    },
    expansion: (
      <div ref={panel} popover="manual" aria-hidden="true" className="interest-tooltip expanding-names">
        <ul>
          {names.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      </div>
    ),
  };
}

/**
 * The same expansion for every shortened `[data-name]` on the board's cards. One window
 * serves them all. It closes on a press, so it never covers a drag.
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
