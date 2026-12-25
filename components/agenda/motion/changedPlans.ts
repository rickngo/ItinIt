import type { AgendaItem, Split, Trip } from "@/lib/model";

export type OwnEdit = { trip: Trip; kind: "edited" | "returned" };
type Plans = { items: AgendaItem[]; splits: Split[] };

const day = (item: AgendaItem) => [item.kind, item.date, "parentId" in item && item.parentId];
const times = (item: AgendaItem) => [item.time, item.endTime];
const look = ({ title, location, region, subRegion, booked }: AgendaItem) => [
  title,
  location,
  region,
  subRegion,
  booked,
];
const people = (split: Split) => split.paths.map((path) => path.travelerIds);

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
      before.splits,
      after.splits,
      (old, split) => differ(old.time.start, split.time.start) && differ(old.time.end, split.time.end),
    ),
  ];
}

export function changedPlans(before: Plans, after: Plans) {
  return [
    ...changed(before.items, after.items, (old, item) =>
      [day, times, look].some((read) => differ(read(old), read(item))),
    ),
    ...changed(
      before.splits,
      after.splits,
      (old, split) => differ(old.time, split.time) || differ(people(old), people(split)),
    ),
  ];
}
