import {
  activityVisit,
  attendees,
  fitsSplit,
  type Path,
  pathFor,
  samePeople,
  staysInSplit,
  type Split,
  type TimedVisit,
  timeOverlaps,
  type TimeRange,
  type Trip,
  validateTrip,
  visitPath,
} from "../model";
import { copyVisit } from "./records";

export function setVisitPath(t: Trip, visitId: string, pathId?: string | null) {
  const paths = t.splits.flatMap((split) => split.paths);
  if (pathId && !paths.some((path) => path.id === pathId)) throw Error("This path is no longer available.");
  for (const path of paths) {
    if (path.id === pathId) {
      if (!path.visitIds.includes(visitId)) path.visitIds.push(visitId);
    } else if (path.visitIds.includes(visitId)) {
      path.visitIds = path.visitIds.filter((id) => id !== visitId);
    }
  }
}

export function assignVisit(
  t: Trip,
  visit: TimedVisit,
  split: Split,
  host: Path,
  ids: string[],
  crossing = false,
  pinned: string[] = [],
) {
  if (!ids.length) throw Error("Choose at least one traveler.");
  if (!fitsSplit(split.time, visit.time) && !crossing)
    throw Error("Change the time of the separate plans or choose who goes to this visit.");
  const include = ids.filter((id) => !host.travelerIds.includes(id) || pinned.includes(id));
  const exclude = host.travelerIds.filter((id) => !ids.includes(id));
  setVisitPath(t, visit.id, host.id);
  if (include.length || exclude.length || crossing)
    visit.attendance = { include, exclude, crossing: crossing || undefined };
  else delete visit.attendance;
}

export function shareVisit(t: Trip, visit: TimedVisit) {
  setVisitPath(t, visit.id, null);
  delete visit.attendance;
}

export function shareOutside(t: Trip, visitId: string) {
  const visit = t.visits.find((v) => v.id === visitId);
  const split = t.splits.find((s) => s.paths.some((p) => p.visitIds.includes(visitId)));
  if (visit && split && !staysInSplit(split, visit)) shareVisit(t, visit);
}

export function splitVisits(trip: Trip, split: Split) {
  return trip.visits.filter(
    (v) =>
      split.paths.some((p) => p.visitIds.includes(v.id)) ||
      (!visitPath(trip, v.id) && activityVisit(trip, v) && fitsSplit(split.time, v.time)),
  );
}

export function affectedVisits(trip: Trip, time: TimeRange, forId: string) {
  return trip.visits
    .filter(
      (v) =>
        activityVisit(trip, v) &&
        timeOverlaps(time, v.time) &&
        (!visitPath(trip, v.id) || attendees(trip, v).includes(forId)),
    )
    .sort((a, b) => Date.parse(a.time.start.instant) - Date.parse(b.time.start.instant));
}

export function changeAttendance(
  trip: Trip,
  splitId: string,
  visitId: string,
  ids: string[],
  independent = false,
) {
  const t = structuredClone(trip);
  const v = t.visits.find((v) => v.id === visitId);
  const split = t.splits.find((s) => s.id === splitId);
  if (!split || !v || !activityVisit(t, v) || !timeOverlaps(split.time, v.time) || !ids.length)
    throw Error("Choose attendees for a visit during these separate plans.");
  const host = visitPath(t, visitId);
  const crossing = !fitsSplit(split.time, v.time);
  const bestPlan = (people: string[]) =>
    split.paths.find((p) => samePeople(p.travelerIds, people)) ??
    (host && host.travelerIds.some((id) => people.includes(id)) ? host : pathFor(split, people[0]!)!);
  if (independent) {
    const before = attendees(t, v, host);
    const remaining = before.filter((id) => !ids.includes(id));
    if (!remaining.length || ids.some((id) => !before.includes(id)))
      throw Error("Leave at least one attendee on the original visit.");
    assignVisit(t, v, split, bestPlan(remaining), remaining, crossing, v.attendance?.include);
    assignVisit(t, copyVisit(t, v), split, bestPlan(ids), ids, crossing);
  } else if (
    samePeople(
      ids,
      t.travelers.map((t) => t.id),
    )
  )
    shareVisit(t, v);
  else assignVisit(t, v, split, bestPlan(ids), ids, crossing, v.attendance?.include);
  validateTrip(t);
  return t;
}
