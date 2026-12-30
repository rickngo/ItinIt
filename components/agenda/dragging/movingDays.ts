import { dayOf, duringTrip } from "@/lib/model";
import type { AgendaPlan } from "../useAgendaPlan";
import type { OpenSeparatePlans } from "../separatePlans/useSeparatePlans";
import type { DropTarget } from "./useAgendaDrag";
import type { AgendaResize } from "./useAgendaResize";
import type { usePlacementFeedback } from "./usePlacementFeedback";

/** What changes while something is dragged, resized, held or open. */
export type Moving = {
  dropTarget: DropTarget | null;
  preview: AgendaResize["preview"];
  feedback: ReturnType<typeof usePlacementFeedback>["feedback"];
  openRegion: string | null;
  lifted?: string;
  held?: string;
  opened?: OpenSeparatePlans;
  now?: AgendaPlan["now"];
  nowPlace?: AgendaPlan["nowPlace"];
  today?: number;
};

export const still: Moving = {
  dropTarget: null,
  preview: null,
  feedback: undefined,
  openRegion: null,
  lifted: undefined,
  held: undefined,
  opened: undefined,
  now: undefined,
  nowPlace: undefined,
  today: undefined,
};

/** Says whether a day shows something that moves, is held or is open, or the current time. */
export function useMovingDays({ dayAgenda, items }: AgendaPlan, moving: Moving) {
  const { dropTarget, held, lifted, now, nowPlace, openRegion, opened, preview } = moving;
  const ids = new Set([dropTarget?.sourceId, preview?.id, openRegion, lifted, held, opened?.id]);
  const days = new Set([dropTarget?.day, now?.day, nowPlace?.day]);
  for (const item of items) {
    if (!ids.has(item.id)) continue;
    days.add(dayOf(item));
    if (item.kind === "stay")
      for (const { day } of dayAgenda)
        if (duringTrip({ startDate: item.date, endDate: item.endDate }, day)) days.add(day);
  }
  for (const { day, regions, visible, windows } of dayAgenda) {
    const parents = [...regions.values()];
    if (
      (dropTarget && parents.length) ||
      visible.some((span) => ids.has(span.item.id)) ||
      windows.some((period) => ids.has(period.separatePlans.id)) ||
      parents.some((parent) => parent.visits.some((span) => ids.has(span.item.id)))
    )
      days.add(day);
  }
  return (day: string) => days.has(day);
}
