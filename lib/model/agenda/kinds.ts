import type { AgendaItem, Item, PlacedActivity, TimedItem, TimedVisit } from "../schema";

export const activityVisit = (visit: TimedVisit) => !visit.holds && !visit.parentId;

export const dayOf = (item: { date: string; day?: string }) => item.day ?? item.date;

export const isTimed = (item: AgendaItem): item is TimedItem => item.kind === "visit" || item.kind === "leg";

export const parentOf = (item: AgendaItem) => ("parentId" in item ? item.parentId : undefined);

export const isPlacedActivity = (item: AgendaItem): item is PlacedActivity =>
  item.kind === "visit" || item.kind === "idea";

export function itemTitle(item: Item): string {
  if (item.kind !== "visit") return item.title;
  const primary = item.options?.find((option) => option.id === item.primaryOptionId);
  return primary?.title.trim() || item.title;
}
