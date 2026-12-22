import { useRef, useState, type FocusEvent, type PointerEvent } from "react";
import { useTooltip } from "./useTooltip";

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
    // Match the name's type, so that it stays still while the window opens around it.
    const { fontFamily, fontSize, fontStyle, fontWeight } = getComputedStyle(anchor);
    Object.assign(panel.current.style, { fontFamily, fontSize, fontStyle, fontWeight });
    // Only expand when something is left out.
    setOpen(names.length > 1 || name.scrollWidth > name.clientWidth);
  }

  return {
    close,
    anchor: {
      ref: (node: HTMLElement | null) => { element.current = node; },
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
        <ul>{names.map((name) => <li key={name}>{name}</li>)}</ul>
      </div>
    ),
  };
}
