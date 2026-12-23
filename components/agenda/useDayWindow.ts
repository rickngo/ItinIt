import {
  type FocusEvent,
  type PointerEvent,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { matchType } from "../ui/ExpandingNames";

const edge = 12;
/** From the window's outer edge to the first name. */
const inset = 13;

/**
 * The one window of a day's label. Hover and keyboard focus show every area name when
 * some are left out. A click grows the same window into the day's agenda, or back again.
 */
export function useDayWindow(names: string[]) {
  const id = "day-places-" + useId().replace(/\W/g, "");
  const [view, setView] = useState<"names" | "agenda">();
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLElement>(null);
  const close = () => setView(undefined);

  /** The names, when the label leaves any of them out. */
  function preview() {
    const name = trigger.current?.querySelector("span");
    if (!name) return;
    return names.length > 1 || name.scrollWidth > name.clientWidth ? "names" : undefined;
  }
  function expand() {
    // Another day's agenda stays the only window.
    if (view === "agenda" || document.querySelector('.day-places[data-view="agenda"]')) return;
    setView(preview());
  }

  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    if (panel.current?.contains(document.activeElement)) trigger.current?.focus();
    close();
  });

  const open = !!view;
  useLayoutEffect(() => {
    const box = panel.current;
    const label = trigger.current;
    if (!open || !box || !label) return;
    matchType(label, box.querySelector<HTMLElement>(".day-areas")!);
    box.showPopover();
    const outside = (event: Event) => {
      if (!(event.target instanceof Node && wrapper.current?.contains(event.target))) setView(undefined);
    };
    const escape = (event: KeyboardEvent) => onEscape(event);
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", escape, true);
    return () => {
      box.hidePopover();
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", escape, true);
    };
  }, [open]);

  // The names never move. Near the right edge the agenda reaches back to the left of them.
  useLayoutEffect(() => {
    const box = panel.current;
    const label = trigger.current;
    if (!view || !box || !label) return;
    function place() {
      const left = label!.getBoundingClientRect().left - inset;
      const page = document.documentElement.clientWidth - edge;
      const width = Math.min(340, page - edge);
      box!.style.setProperty("--day-width", width + "px");
      box!.style.setProperty("--day-room", Math.min(width, page - left) + "px");
      box!.style.setProperty(
        "--day-shift",
        (view === "agenda" ? Math.max(0, left + width - page) : 0) + "px",
      );
    }
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [view]);

  return {
    id,
    view,
    close,
    toggle: () => {
      if (view !== "agenda") return setView("agenda");
      const label = trigger.current;
      const used = label?.matches(":focus-visible") || wrapper.current?.matches(":hover");
      setView(used ? preview() : undefined);
    },
    wrapper: {
      ref: wrapper,
      onPointerLeave: () => {
        if (view === "names" && !trigger.current?.matches(":focus-visible")) close();
      },
      onBlur: (event: FocusEvent) => {
        const to = event.relatedTarget;
        if (to instanceof Node && wrapper.current?.contains(to)) return;
        if (view === "names" ? !wrapper.current?.matches(":hover") : to) close();
      },
    },
    trigger: {
      ref: (node: HTMLElement | null) => {
        trigger.current = node;
      },
      onPointerEnter: (event: PointerEvent) => {
        if (event.pointerType !== "touch") expand();
      },
      onFocus: (event: FocusEvent) => {
        if (event.currentTarget.matches(":focus-visible")) expand();
      },
    },
    panel,
  };
}
