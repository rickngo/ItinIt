import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { RefObject, MouseEvent } from "react";
import { dayHeaders, dayVisible, nearestDay, panelCover } from "./agendaViewport";
import type { AgendaPlan } from "./useAgendaPlan";
import { readableDays, timeGutter } from "./workspaceLayout";

/** Where the calendar is scrolled to, and everything that moves it. */
export function useAgendaScroll(
  plan: AgendaPlan,
  scrollRef: RefObject<HTMLDivElement | null>,
  pinned: RefObject<HTMLDivElement | null>,
  setAvailable: (height: number) => void,
  setOpenRegion: (id: string) => void,
) {
  const {
    days,
    editingDay,
    focusDay,
    hasFlexible,
    hourHeight,
    landings,
    list,
    onVisibleDay,
    overview,
    panelOpen,
    reveal,
    settings,
    travelerId,
    workspaceAgenda,
  } = plan;
  const [scrollLimits, setScrollLimits] = useState({
    left: false,
    right: false,
  });
  const horizontalPosition = useRef(0);
  const firstDay = useRef<string>(undefined);
  const setHorizontal = (box: HTMLElement, left: number) => {
    box.scrollLeft = left;
    horizontalPosition.current = box.scrollLeft;
    firstDay.current = nearestDay(box);
  };
  const alignDay = useEffectEvent((box: HTMLElement, day = firstDay.current ?? focusDay) => {
    if (!day || !box.clientWidth) return;
    const first = box.querySelector<HTMLElement>("[data-ag-header]");
    const header = box.querySelector<HTMLElement>(`[data-ag-header="${CSS.escape(day)}"]`);
    if (!first || !header) return;
    setHorizontal(box, header.offsetLeft - first.offsetLeft);
    return header;
  });

  // The day the traveler clicked. A stay or journey can also start on another one.
  const clickedDay = useRef<string>(undefined);
  function rememberClickedDay(event: MouseEvent<HTMLElement>) {
    const { left, width } = (event.target as Element).getBoundingClientRect();
    clickedDay.current = dayHeaders(event.currentTarget).find((header) => {
      const column = header.getBoundingClientRect();
      return column.left <= left + width / 2 && left + width / 2 < column.right;
    })?.dataset.agHeader;
    // Only a panel opened by this same click uses it.
    setTimeout(() => {
      clickedDay.current = undefined;
    });
  }

  // A side panel covers the last days. Scroll by the fewest whole days that bring
  // the item out from under it, and go back when the panel closes.
  const shifted = useRef<{ from: number; to: number }>(undefined);
  const clearPanel = useEffectEvent((box: HTMLElement) => {
    if (!box.clientWidth || window.innerWidth <= 730) return;
    const limit = (left: number) => Math.min(left, box.scrollWidth - box.clientWidth);
    const last = shifted.current;
    // Scrolling by hand gives up the earlier position.
    const from = last && Math.abs(box.scrollLeft - limit(last.to)) < 2 ? last.from : undefined;
    if (!panelOpen) {
      shifted.current = undefined;
      if (from !== undefined) setHorizontal(box, from);
      return;
    }
    const day = clickedDay.current ?? editingDay;
    const headers = dayHeaders(box);
    const header = headers.find((h) => h.dataset.agHeader === day);
    if (!header || dayVisible(box, header)) return;
    const before = box.scrollLeft;
    const start = (h: HTMLElement) => h.offsetLeft - headers[0].offsetLeft;
    const room = box.clientWidth - timeGutter - panelCover(box);
    // The earliest first column that still shows the whole day.
    const target =
      start(header) < before
        ? header
        : (headers.find((h) => start(h) >= start(header) + header.offsetWidth - room - 1) ?? header);
    setHorizontal(box, Math.min(start(target), start(header)));
    shifted.current = { from: from ?? before, to: box.scrollLeft };
  });
  const updateLimits = useEffectEvent((box: HTMLElement) => {
    const left = box.scrollLeft > 3;
    const right = box.scrollLeft + box.clientWidth < box.scrollWidth - 3;
    setScrollLimits((previous) =>
      previous.left === left && previous.right === right ? previous : { left, right },
    );
  });

  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const update = () => updateLimits(box);
    // Day columns change width when the Library opens or the viewport changes.
    // Ignore a hidden tab so returning at the same width preserves free scrolling.
    let width = box.clientWidth;
    const sizeDays = () => {
      if (workspaceAgenda && width) box.style.setProperty("--auto-days", String(readableDays(width)));
    };
    if (workspaceAgenda && !box.style.getPropertyValue("--auto-days")) {
      sizeDays();
      alignDay(box);
    }
    const measure = () => {
      if (box.clientHeight && pinned.current) {
        const header = pinned.current.offsetHeight;
        const anytime = box.querySelector<HTMLElement>(".ag-anytime");
        const height = anytime?.offsetHeight ?? 0;
        // Keep a short Anytime strip in sight without covering the working hours.
        const pin =
          workspaceAgenda && window.innerWidth > 730 && height <= Math.min(90, box.clientHeight / 5);
        anytime?.style.setProperty("top", pin ? header + "px" : "auto");
        const reserved = header + height + (box.querySelector(".ag-clocks")?.clientHeight ?? 0);
        setAvailable(Math.max(120, box.clientHeight - reserved - 3));
        box.style.setProperty("--ag-pinned-height", header + (pin ? height : 0) + "px");
        box.style.scrollPaddingTop = header + (pin ? height : 0) + "px";
      }
      if (box.clientWidth && box.clientWidth !== width) {
        width = box.clientWidth;
        sizeDays();
        shifted.current = undefined;
        alignDay(box);
        clearPanel(box);
      }
      update();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    if (pinned.current) observer.observe(pinned.current);
    box.querySelectorAll(".ag-anytime,.ag-clocks").forEach((row) => observer.observe(row));
    const surface = box.firstElementChild;
    if (surface) observer.observe(surface);
    box.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      box.removeEventListener("scroll", update);
    };
  }, [
    days.length,
    settings.anytime,
    hasFlexible,
    landings.length,
    workspaceAgenda,
    overview,
    list,
    scrollRef,
    pinned,
    setAvailable,
  ]);

  // Only align on initial preference load or an explicit jump. Observing a
  // different day during a pan must never snap the user back to a column.
  const hasDay = Boolean(focusDay);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (box && hasDay) alignDay(box);
  }, [hasDay, settings.days, list, travelerId, overview, scrollRef]);

  // Preserve the top working time across zoom levels and separate scroll
  // positions for the proportional and chronological views.
  const previous = useRef({ list, hourHeight, gridTop: 0, listTop: 0 });
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const last = previous.current;
    if (list !== last.list) {
      box.scrollTop = list ? last.listTop : last.gridTop;
    } else if (!list && last.hourHeight !== hourHeight) {
      box.scrollTop = (last.gridTop * hourHeight) / last.hourHeight;
    }
    last.list = list;
    last.hourHeight = hourHeight;
  }, [hourHeight, list, scrollRef]);

  // Runs before a reveal, so that saving returns to the earlier position first.
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    clearPanel(box);
    updateLimits(box);
  }, [panelOpen, editingDay, scrollRef]);

  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box || !reveal) return;
    const shown = box.querySelector<HTMLElement>(`[data-ag-header="${CSS.escape(reveal.day)}"]`);
    // A day already in view stays where it is.
    const header = shown && box.clientWidth && dayVisible(box, shown) ? shown : alignDay(box, reveal.day);
    if (!header) return;
    const inset = parseFloat(box.style.scrollPaddingTop) || header.offsetHeight;
    if (reveal.now) {
      const line = box.querySelector<HTMLElement>(".ag-now");
      if (line)
        box.scrollTop +=
          line.getBoundingClientRect().top - box.getBoundingClientRect().top - (inset + box.clientHeight) / 2;
    }
    if (reveal.entry) {
      if (reveal.region) setOpenRegion(reveal.region);
      const selector = `[data-ag-entry="${CSS.escape(reveal.region || reveal.entry)}"]`;
      const match =
        box.querySelector<HTMLElement>(`[data-ag-day="${reveal.day}"] ${selector}`) ??
        box.querySelector<HTMLElement>(selector);
      if (match) {
        const top = match.getBoundingClientRect().top - box.getBoundingClientRect().top;
        const limit = match.closest(".ag-anytime") ? (pinned.current?.offsetHeight ?? 0) : inset;
        if (top < limit || top + match.offsetHeight > box.clientHeight) box.scrollTop += top - limit - 12;
        box.scrollIntoView({ block: "nearest" });
        match.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
      }
    }
  }, [reveal, scrollRef, pinned, setOpenRegion]);

  const paging = useRef<number>(undefined);
  function page(direction: number) {
    const box = scrollRef.current;
    if (!box) return;
    const headers = dayHeaders(box);
    const starts = headers.map((header) => header.offsetLeft - headers[0].offsetLeft);
    // Quick clicks count from the day the calendar is still moving to.
    const from = paging.current ?? box.scrollLeft;
    const next =
      direction > 0 ? starts.find((start) => start > from + 3) : starts.findLast((start) => start < from - 3);
    const left = Math.min(next ?? (direction > 0 ? box.scrollWidth : 0), box.scrollWidth - box.clientWidth);
    paging.current = left;
    box.scrollTo({
      left,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  // Any other way of scrolling starts the next click from where the calendar is.
  function stopPaging() {
    paging.current = undefined;
  }

  /** Remembers the position of each view, and tells the planner which day comes first. */
  function followScroll(box: HTMLElement) {
    if (list) previous.current.listTop = box.scrollTop;
    else previous.current.gridTop = box.scrollTop;
    if (!onVisibleDay || Math.abs(box.scrollLeft - horizontalPosition.current) < 1) return;
    horizontalPosition.current = box.scrollLeft;
    firstDay.current = nearestDay(box);
    if (firstDay.current) onVisibleDay(firstDay.current);
  }

  return { scrollLimits, page, stopPaging, followScroll, rememberClickedDay };
}
