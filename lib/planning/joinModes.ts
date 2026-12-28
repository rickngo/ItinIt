import { sameName, transportModes, type Trip } from "../model";
import type { Edits } from "./oneClock";

/** Two people can add their first bus at the same time. Both then use the one that was saved first. */
export function joinModes({ base, next, latest }: Edits): Trip {
  const saved = transportModes(latest);
  const twins = new Map(
    transportModes(next).flatMap(({ id, name, subcategory }) => {
      const known = [...base.activities, ...latest.activities].some((a) => a.id === id);
      const twin = saved.find((a) => sameName(a.name, name) && a.subcategory === subcategory);
      return !known && twin ? [[id, twin.id] as const] : [];
    }),
  );
  if (!twins.size) return next;
  const joined = structuredClone(next);
  const join = (row?: { activityId: string }) => {
    if (row) row.activityId = twins.get(row.activityId) ?? row.activityId;
  };
  joined.activities = joined.activities.filter((a) => !twins.has(a.id));
  for (const { plan, bookings } of joined.visits) {
    if (plan.kind === "activity") join(plan);
    bookings.forEach(join);
  }
  for (const { pending } of joined.journeys.flatMap((j) => j.legs)) {
    join(pending);
    join(pending?.booking);
  }
  return joined;
}
