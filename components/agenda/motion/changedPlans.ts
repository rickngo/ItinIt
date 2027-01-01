import { type AgendaItem, dayOf, type SeparatePlans, type Trip } from "@/lib/model";

export type OwnEdit = { trip: Trip; kind: "edited" | "returned" };
type Plans = { items: AgendaItem[]; separatePlans: SeparatePlans[] };

const day = (item: AgendaItem) => [item.kind, dayOf(item), "parentId" in item && item.parentId];
const times = (item: AgendaItem) => [item.time, item.endTime];
const look = (item: AgendaItem) => [
  item.title,
  item.booked,
  ...(item.kind === "leg" ? [item.route] : [item.location, item.region, item.subRegion]),
];
const people = (separatePlans: SeparatePlans) => separatePlans.paths.map((path) => path.travelerIds);

const differ = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);

function changed<T extends { id: string }>(before: T[], after: T[], isChange: (old: T, row: T) => boolean) {
  const known = new Map(before.map((row) => [row.id, row]));
  return after
    .filter((row) => {
      const old = known.get(row.id);
      return !old || isChange(old, row);
    })
    .map((row) => row.id);
}

// Both ends move together. When only one does, the traveler is dragging or typing that end.
export function movedPlans(before: Plans, after: Plans) {
  return [
    ...changed(
      before.items,
      after.items,
      (old, item) => differ(day(old), day(item)) || (old.time !== item.time && old.endTime !== item.endTime),
    ),
    ...changed(
      before.separatePlans,
      after.separatePlans,
      (old, separatePlans) =>
        differ(old.time.start, separatePlans.time.start) && differ(old.time.end, separatePlans.time.end),
    ),
  ];
}

export function changedPlans(before: Plans, after: Plans) {
  return [
    ...changed(before.items, after.items, (old, item) =>
      [day, times, look].some((read) => differ(read(old), read(item))),
    ),
    ...changed(
      before.separatePlans,
      after.separatePlans,
      (old, separatePlans) =>
        differ(old.time, separatePlans.time) || differ(people(old), people(separatePlans)),
    ),
  ];
}
