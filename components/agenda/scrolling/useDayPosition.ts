import { type MouseEvent, useRef } from "react";
import { dayHeaders, nearestDay } from "./agendaViewport";

/** Which day is first on screen, kept when the calendar changes width or shows other days. */
export function useDayPosition(focusDay: string | undefined, onVisibleDay?: (day: string) => void) {
  const left = useRef(0);
  const firstDay = useRef<string>(undefined);
  const clickedDay = useRef<string>(undefined);

  function moveTo(box: HTMLElement, target: number) {
    box.scrollLeft = target;
    left.current = box.scrollLeft;
    firstDay.current = nearestDay(box);
  }
  function alignDay(box: HTMLElement, asked?: string) {
    const day = asked ?? firstDay.current ?? focusDay;
    if (!day || !box.clientWidth) return;
    const first = box.querySelector<HTMLElement>("[data-ag-header]");
    const header = box.querySelector<HTMLElement>(`[data-ag-header="${CSS.escape(day)}"]`);
    if (!first || !header) return;
    moveTo(box, header.offsetLeft - first.offsetLeft);
    firstDay.current = day;
    return header;
  }
  function follow(box: HTMLElement) {
    if (!onVisibleDay || Math.abs(box.scrollLeft - left.current) < 1) return;
    left.current = box.scrollLeft;
    firstDay.current = nearestDay(box);
    if (firstDay.current) onVisibleDay(firstDay.current);
  }
  function rememberClickedDay(event: MouseEvent<HTMLElement>) {
    const { left, width } = (event.target as Element).getBoundingClientRect();
    clickedDay.current = dayHeaders(event.currentTarget).find((header) => {
      const column = header.getBoundingClientRect();
      return column.left <= left + width / 2 && left + width / 2 < column.right;
    })?.dataset.agHeader;
  }
  return { moveTo, alignDay, follow, rememberClickedDay, clickedDay: () => clickedDay.current };
}
export type DayPosition = ReturnType<typeof useDayPosition>;
