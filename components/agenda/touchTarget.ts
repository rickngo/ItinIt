import type { AgendaItem } from "@/lib/model";
import type { DropTarget } from "./useAgendaDrag";

type Place = { list: boolean; planningStart: number; timeAtY: (column: Element, y: number) => number };

/** The free time closest to the finger. In a list, time isn't a distance. */
function nearestGap(day: Element, y: number) {
  let nearest: { minute: number; away: number } | undefined;
  for (const gap of day.querySelectorAll<HTMLElement>(".ag-gap")) {
    const { top, bottom } = gap.getBoundingClientRect();
    const away = Math.max(top - y, y - bottom, 0);
    if (!nearest || away < nearest.away) nearest = { minute: Number(gap.dataset.minute), away };
  }
  return nearest?.minute;
}

/** Where a plan held at this point would land. `offset` is how far below its top it was picked up. */
export function touchTarget(
  item: AgendaItem,
  { x, y, offset }: { x: number; y: number; offset: number },
  { list, planningStart, timeAtY }: Place,
): DropTarget | undefined {
  const under = document.elementFromPoint(x, y);
  const strip = under?.closest<HTMLElement>("[data-ag-strip]");
  const column = under?.closest<HTMLElement>("[data-ag-day]");
  const day = strip?.dataset.agStripDay ?? column?.dataset.agDay;
  if (!day) return;
  const sourceId = item.id;
  if (item.kind === "stay") return { day, strip: "stay", sourceId };
  if (strip) return { day, strip: strip.dataset.agStrip as DropTarget["strip"], sourceId };
  const minute = list ? (nearestGap(column!, y) ?? planningStart) : timeAtY(column!, y - offset);
  const parentId =
    item.kind === "visit" && item.holds
      ? undefined
      : under?.closest<HTMLElement>(".ag-region")?.dataset.agEntry;
  // A parent activity's list of possible stops takes plans without a time.
  if (parentId && under?.closest(".ag-suggestions")) return { day, parentId, sourceId };
  return { day, minute, parentId, sourceId };
}
