import { dayOf, duringTrip, type SelectedId } from "@/lib/model";
import type { AgendaPlan } from "../useAgendaPlan";
import type { OpenSeparatePlans } from "../separatePlans/useSeparatePlans";
import type { DropTarget } from "./landing";
import type { AgendaResize } from "./useAgendaResize";
import type { usePlacementFeedback } from "./usePlacementFeedback";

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

function daysShowing({ dayAgenda, items }: AgendaPlan, ids: ReadonlySet<string | null | undefined>) {
  const days = new Set<string>();
  for (const item of items) {
    if (!ids.has(item.id)) continue;
    days.add(dayOf(item));
    if (item.kind === "stay")
      for (const { day } of dayAgenda)
        if (duringTrip({ startDate: item.date, endDate: item.endDate }, day)) days.add(day);
  }
  for (const { day, regions, visible, windows } of dayAgenda)
    if (
      visible.some((span) => ids.has(span.item.id)) ||
      windows.some((period) => ids.has(period.separatePlans.id)) ||
      [...regions.values()].some((parent) => parent.visits.some((span) => ids.has(span.item.id)))
    )
      days.add(day);
  return days;
}

export function movingDays(plan: AgendaPlan, moving: Moving) {
  const { dropTarget, held, lifted, now, nowPlace, openRegion, opened, preview } = moving;
  const days = daysShowing(
    plan,
    new Set([dropTarget?.sourceId, preview?.id, openRegion, lifted, held, opened?.id]),
  );
  const shown = new Set([dropTarget?.day, now?.day, nowPlace?.day]);
  const receiving = new Set(
    dropTarget ? plan.dayAgenda.filter(({ regions }) => regions.size).map(({ day }) => day) : [],
  );
  return (day: string) => days.has(day) || shown.has(day) || receiving.has(day);
}

const none: SelectedId[] = [];

export function pickedOn(plan: AgendaPlan, ids: SelectedId[] | undefined) {
  const picked = new Map<string, SelectedId[]>();
  for (const id of ids ?? none)
    for (const day of daysShowing(plan, new Set([id]))) picked.set(day, [...(picked.get(day) ?? none), id]);
  return (day: string) => ids && (picked.get(day) ?? none);
}
