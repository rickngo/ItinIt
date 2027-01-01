import { type TravelerId, asId } from "@/lib/model";
import { type FocusEvent, type MouseEvent, type PointerEvent, type ReactNode, useRef, useState } from "react";
import { useTooltip } from "../hooks/useTooltip";

export function matchType(name: HTMLElement, panel: HTMLElement) {
  const { fontFamily, fontSize, fontStyle, fontWeight, letterSpacing } = getComputedStyle(name);
  Object.assign(panel.style, { fontFamily, fontSize, fontStyle, fontWeight, letterSpacing });
}

/**
 * Opens over a card whose name is cut off, or that says how many people it is for.
 * Only visual: each card needs an accessible name with the full text.
 */
export function useExpandingCardNames(person: (id: TravelerId) => ReactNode) {
  const element = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [shown, show] = useState({ name: "", people: "" });
  const close = () => show({ name: "", people: "" });
  useTooltip(element, panel, !!shown.name, close, "over", shown.name + shown.people);

  const card = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLElement>("[data-ag-item], [data-people]") : null;
  function expand(target: EventTarget | null) {
    const people = card(target)?.dataset.people ?? "";
    const label = card(target)?.querySelector<HTMLElement>("[data-name]");
    const cut = label && (label.scrollWidth > label.clientWidth || label.scrollHeight > label.clientHeight);
    if (!label || !(cut || people) || !panel.current) return close();
    element.current = label;
    matchType(label, panel.current);
    show({ name: label.textContent, people });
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
      onClick: ({ target }: MouseEvent) => {
        if (target instanceof Element && target.closest("[data-names]")) expand(target);
      },
      onBlur: close,
      onPointerDownCapture: close,
      onDragStartCapture: close,
    },
    window: (
      <div ref={panel} popover="manual" aria-hidden="true" className="interest-tooltip expanding-names">
        <ul>
          <li>{shown.name}</li>
          {shown.people
            .split(" ")
            .filter(Boolean)
            .map((id) => (
              <li key={id} className="expanding-person">
                {person(asId(id))}
              </li>
            ))}
        </ul>
      </div>
    ),
  };
}
