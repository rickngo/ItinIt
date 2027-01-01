import { type MouseEvent, type RefObject, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { onPhone, readableDays, timeGutter } from "../../planner/layout/workspaceLayout";
import { dayHeaders, dayVisible, nearestDay, panelCover } from "./agendaViewport";
import { watchSize } from "../../ui/hooks/useResize";
import type { AgendaView } from "../agendaProps";
import type { AgendaPlan } from "../useAgendaPlan";
import { firstOf, sure } from "@/lib/sure";

const rowsShare = 0.4;

export function useAgendaScroll(
  plan: AgendaPlan,
  { editingDay, focusDay, onVisibleDay, panelOpen, reveal }: AgendaView,
  scrollRef: RefObject<HTMLDivElement | null>,
  pinned: RefObject<HTMLDivElement | null>,
  setAvailable: (height: number) => void,
) {
  const {
    days,
    firstHour,
    hasFlexible,
    hourHeight,
    list,
    onEdit,
    opening,
    overview,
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
  const alignDay = useEffectEvent((box: HTMLElement, asked?: string) => {
    const day = asked ?? firstDay.current ?? focusDay;
    if (!day || !box.clientWidth) return;
    const first = box.querySelector<HTMLElement>("[data-ag-header]");
    const header = box.querySelector<HTMLElement>(`[data-ag-header="${CSS.escape(day)}"]`);
    if (!first || !header) return;
    setHorizontal(box, header.offsetLeft - first.offsetLeft);
    firstDay.current = day;
    return header;
  });

  const clickedDay = useRef<string>(undefined);
  function rememberClickedDay(event: MouseEvent<HTMLElement>) {
    const { left, width } = (event.target as Element).getBoundingClientRect();
    clickedDay.current = dayHeaders(event.currentTarget).find((header) => {
      const column = header.getBoundingClientRect();
      return column.left <= left + width / 2 && left + width / 2 < column.right;
    })?.dataset.agHeader;
  }
  const openClicked = onEdit && ((id: string) => onEdit(id, clickedDay.current));

  const shifted = useRef<{ from: number; to: number }>(undefined);
  const clearPanel = useEffectEvent((box: HTMLElement) => {
    if (!box.clientWidth || onPhone()) return;
    const limit = (left: number) => Math.min(left, box.scrollWidth - box.clientWidth);
    const last = shifted.current;
    const from = last && Math.abs(box.scrollLeft - limit(last.to)) < 2 ? last.from : undefined;
    if (!panelOpen) {
      shifted.current = undefined;
      if (from !== undefined) setHorizontal(box, from);
      return;
    }
    const headers = dayHeaders(box);
    const header = headers.find((h) => h.dataset.agHeader === editingDay);
    if (!header || dayVisible(box, header)) return;
    const before = box.scrollLeft;
    const start = (h: HTMLElement) => h.offsetLeft - firstOf(headers).offsetLeft;
    const room = box.clientWidth - timeGutter - panelCover(box);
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
        box.style.setProperty("--ag-header-height", header + "px");
        const rows = sure(box.querySelector<HTMLElement>(".ag-upper-rows"));
        const room = ((box.clientHeight - header) * rowsShare) / Math.max(1, rows.childElementCount);
        box.style.setProperty("--ag-row-room", room + "px");
        const above = header + rows.offsetHeight;
        setAvailable(Math.max(120, box.clientHeight - above));
        box.style.setProperty("--ag-pinned-height", above + "px");
        box.style.scrollPaddingTop = above + "px";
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
    const parts = [box, pinned.current, box.firstElementChild, box.querySelector(".ag-upper-rows")];
    const stop = watchSize(
      parts.filter((part) => part !== null),
      measure,
    );
    box.addEventListener("scroll", update, { passive: true });
    return () => {
      stop();
      box.removeEventListener("scroll", update);
    };
  }, [
    days.length,
    settings.anytime,
    hasFlexible,
    workspaceAgenda,
    overview,
    list,
    scrollRef,
    pinned,
    setAvailable,
  ]);

  const hasDay = Boolean(focusDay);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (box && hasDay) alignDay(box);
  }, [hasDay, settings.days, list, travelerId, overview, scrollRef]);

  const place = useRef({ hour: opening, listTop: 0 });
  useLayoutEffect(() => {
    place.current.hour = opening;
  }, [opening]);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (box)
      box.scrollTop = list
        ? place.current.listTop
        : Math.max(0, (place.current.hour - firstHour) * hourHeight);
  }, [firstHour, hourHeight, list, opening, scrollRef]);

  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    clearPanel(box);
    updateLimits(box);
  }, [panelOpen, editingDay, scrollRef]);

  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box || !reveal) return;
    const selector = reveal.item
      ? `[data-ag-entry="${CSS.escape(reveal.region || reveal.item)}"]`
      : undefined;
    const match = selector
      ? (box.querySelector<HTMLElement>(`[data-ag-day="${reveal.day}"] ${selector}`) ??
        box.querySelector<HTMLElement>(selector))
      : null;
    const targetDay = match?.closest<HTMLElement>("[data-ag-day]")?.dataset.agDay ?? reveal.day;
    const shown = box.querySelector<HTMLElement>(`[data-ag-header="${CSS.escape(targetDay)}"]`);
    const header = shown && box.clientWidth && dayVisible(box, shown) ? shown : alignDay(box, targetDay);
    if (!header) return;
    const inset = parseFloat(box.style.scrollPaddingTop) || header.offsetHeight;
    if (match) {
      const top = match.getBoundingClientRect().top - box.getBoundingClientRect().top;
      const limit = match.closest(".ag-anytime") ? (pinned.current?.offsetHeight ?? 0) : inset;
      if (top < limit || top + match.offsetHeight > box.clientHeight) box.scrollTop += top - limit - 12;
      box.scrollIntoView({ block: "nearest" });
      match.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    }
  }, [reveal, scrollRef, pinned]);

  const paging = useRef<number>(undefined);
  function page(direction: number) {
    const box = scrollRef.current;
    if (!box) return;
    const headers = dayHeaders(box);
    const starts = headers.map((header) => header.offsetLeft - firstOf(headers).offsetLeft);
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

  function stopPaging() {
    paging.current = undefined;
  }

  function followScroll(box: HTMLElement) {
    if (list) place.current.listTop = box.scrollTop;
    else place.current.hour = firstHour + box.scrollTop / hourHeight;
    if (!onVisibleDay || Math.abs(box.scrollLeft - horizontalPosition.current) < 1) return;
    horizontalPosition.current = box.scrollLeft;
    firstDay.current = nearestDay(box);
    if (firstDay.current) onVisibleDay(firstDay.current);
  }

  return { scrollLimits, page, stopPaging, followScroll, rememberClickedDay, onEdit: openClicked };
}
