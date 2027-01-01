import { type FocusEvent, type PointerEvent, useLayoutEffect, useRef, useState } from "react";
import { matchType } from "../../ui/marks/ExpandingNames";
import { useAnchor } from "../../ui/hooks/useAnchor";
import { staysOpenBehind } from "../../ui/windows/openWindows";
import { useEscapeFirst, useOutsidePress } from "../../ui/hooks/useListener";
import { sure } from "@/lib/sure";

const edge = 12;
const nameInset = 13;

export function useDayWindow(names: string[]) {
  const id = useAnchor("day-places");
  const [view, setView] = useState<"names" | "agenda">();
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLElement>(null);
  const close = () => setView(undefined);

  function preview() {
    const name = trigger.current?.querySelector("span");
    if (!name) return;
    return names.length > 1 || name.scrollWidth > name.clientWidth ? "names" : undefined;
  }
  function expand() {
    if (view === "agenda" || document.querySelector('.day-places[data-view="agenda"]')) return;
    setView(preview());
  }

  const open = !!view;
  useEscapeFirst(() => {
    if (panel.current?.contains(document.activeElement)) trigger.current?.focus();
    close();
  }, open);
  useOutsidePress((target) => !!wrapper.current?.contains(target), close, { active: open, capture: true });
  useLayoutEffect(() => {
    const box = panel.current;
    const label = trigger.current;
    if (!open || !box || !label) return;
    matchType(label, sure(box.querySelector<HTMLElement>(".day-areas")));
    box.showPopover();
    return () => box.hidePopover();
  }, [open]);

  useLayoutEffect(() => {
    const box = panel.current;
    const label = trigger.current;
    if (!view || !box || !label) return;
    function place() {
      const left = sure(label).getBoundingClientRect().left - nameInset;
      const page = document.documentElement.clientWidth - edge;
      const width = Math.min(340, page - edge);
      sure(box).style.setProperty("--day-width", width + "px");
      sure(box).style.setProperty("--day-room", Math.min(width, page - left) + "px");
      sure(box).style.setProperty(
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
        if (to instanceof Element && (wrapper.current?.contains(to) || staysOpenBehind(to))) return;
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
