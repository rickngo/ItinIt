import { type FocusEvent, type PointerEvent, useRef, useState } from "react";
import { useTooltip } from "../hooks/useTooltip";

export function matchType(name: HTMLElement, panel: HTMLElement) {
  const { fontFamily, fontSize, fontStyle, fontWeight, letterSpacing } = getComputedStyle(name);
  Object.assign(panel.style, { fontFamily, fontSize, fontStyle, fontWeight, letterSpacing });
}

/** Only visual: each card needs an accessible name with the full text. */
export function useExpandingCardNames() {
  const element = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [name, setName] = useState("");
  const close = () => setName("");
  useTooltip(element, panel, !!name, close, "over", name);

  const card = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLElement>("[data-ag-entry]") : null;
  function expand(target: EventTarget | null) {
    const label = card(target)?.querySelector<HTMLElement>("[data-name]");
    const cut = label && (label.scrollWidth > label.clientWidth || label.scrollHeight > label.clientHeight);
    if (!cut || !panel.current) return close();
    element.current = label;
    matchType(label, panel.current);
    setName(label.textContent);
  }

  return {
    board: {
      onPointerOver: (event: PointerEvent) => {
        if (
          event.pointerType !== "touch" &&
          !event.buttons &&
          card(event.target) !== card(event.relatedTarget)
        )
          expand(event.target);
      },
      onPointerLeave: close,
      onFocus: (event: FocusEvent) => {
        if (event.target.matches(":focus-visible")) expand(event.target);
      },
      onBlur: close,
      onPointerDownCapture: close,
      onDragStartCapture: close,
    },
    window: (
      <div ref={panel} popover="manual" aria-hidden="true" className="interest-tooltip expanding-names">
        <ul>
          <li>{name}</li>
        </ul>
      </div>
    ),
  };
}
