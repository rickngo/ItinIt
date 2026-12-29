import { fitsSeparatePlans, pathFor, timeOverlaps, type TimedVisit } from "@/lib/model";
import { affectedVisits, type VisitAction } from "@/lib/planning";
import type { SeparatePlansFormState } from "./useSeparatePlansForm";

/** Who can still leave the current plan at that time. */
export function companions({
  draft: { guests, joining },
  people,
  time,
  trip,
  viewer,
}: SeparatePlansFormState) {
  const existing = time && trip.separatePlans.find((s) => timeOverlaps(s.time, time));
  const source =
    existing &&
    (pathFor(existing, viewer.id) ??
      (guests.some((p) => p.id === viewer.id) ? existing.paths[0] : undefined));
  const first = !source || source === existing.paths[0];
  const available = source
    ? people.filter((p) => source.travelerIds.includes(p.id) || (first && guests.includes(p)))
    : people;
  const chosen = joining.filter((id) => available.some((p) => p.id === id));
  return {
    existing,
    mismatch:
      existing &&
      (time.start.instant !== existing.time.start.instant || time.end.instant !== existing.time.end.instant),
    first,
    available,
    chosen,
    rest: available.filter((p) => !chosen.includes(p.id)).map((p) => p.id),
  };
}
export type Companions = ReturnType<typeof companions>;

/** What is already planned at that time, and what happens to it. */
export function visitsInside({ draft, time, trip, viewer, visit }: SeparatePlansFormState) {
  const { action, choices, keepBookings } = draft;
  const affected = time ? affectedVisits(trip, time, viewer.id).filter((v) => v !== visit) : [];
  const crosses = (v: TimedVisit) => !!time && !fitsSeparatePlans(time, v.time);
  const inside = affected.filter((v) => !crosses(v));
  return {
    affected,
    inside,
    crosses,
    booked: inside.filter((v) => v.bookings.length && !choices[v.id]),
    custom: affected.filter((v) => choices[v.id]),
    boundaries: affected.filter((v) => crosses(v) && !choices[v.id]),
    actionFor: (v: TimedVisit): VisitAction =>
      choices[v.id] ?? (crosses(v) || (keepBookings && v.bookings.length) ? "shared" : action),
  };
}
export type VisitsInside = ReturnType<typeof visitsInside>;
