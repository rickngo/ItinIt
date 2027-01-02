import {
  type TravelerId,
  type VisitId,
  type SeparatePlansId,
  type PathId,
  activityVisit,
  attendees,
  fitsSeparatePlans,
  type Path,
  pathFor,
  samePeople,
  staysInSeparatePlans,
  type SeparatePlans,
  type TimedVisit,
  timeOverlaps,
  type TimeRange,
  type Trip,
  visitPath,
} from "../model";
import { changing } from "./changing";
import { canUnplanVisit, copyVisit } from "./records";
import { firstOf, sure } from "../sure";

export function setVisitPath(t: Trip, visit: TimedVisit, pathId?: PathId | null) {
  if (!pathId) delete visit.pathId;
  else if (visitPath(t, { pathId })) visit.pathId = pathId;
  else throw Error("This path is no longer available.");
}

export function assignVisit(
  t: Trip,
  visit: TimedVisit,
  separatePlans: SeparatePlans,
  host: Path,
  ids: TravelerId[],
  crossing = false,
  pinned: TravelerId[] = [],
) {
  if (!ids.length) throw Error("Choose at least one traveler.");
  if (!fitsSeparatePlans(separatePlans.time, visit.time) && !crossing)
    throw Error("Change the time of the separate plans or choose who goes to this visit.");
  const include = ids.filter((id) => !host.travelerIds.includes(id) || pinned.includes(id));
  const exclude = host.travelerIds.filter((id) => !ids.includes(id));
  setVisitPath(t, visit, host.id);
  setAttendance(visit, { include, exclude, crossing: crossing || undefined });
}

export function setAttendance(visit: TimedVisit, attendance: NonNullable<TimedVisit["attendance"]>) {
  const { include, exclude, crossing } = attendance;
  if (include.length || exclude.length || crossing) visit.attendance = attendance;
  else delete visit.attendance;
}

export function shareVisit(visit: TimedVisit) {
  delete visit.pathId;
  delete visit.attendance;
}

export function shareOutside(t: Trip, visitId: string) {
  const visit = t.visits.find((v) => v.id === visitId);
  const separatePlans = t.separatePlans.find((s) => s.paths.some((p) => p.id === visit?.pathId));
  if (visit && separatePlans && !staysInSeparatePlans(separatePlans, visit)) shareVisit(visit);
}

export const leavesWithPlan = (t: Trip, visit: TimedVisit) =>
  activityVisit(visit) && !visit.attendance?.include.length && canUnplanVisit(t, visit);

export function visitsInSeparatePlans(trip: Trip, separatePlans: SeparatePlans) {
  return trip.visits.filter(
    (v) =>
      separatePlans.paths.some((p) => p.id === v.pathId) ||
      (!v.pathId && activityVisit(v) && fitsSeparatePlans(separatePlans.time, v.time)),
  );
}

export function affectedVisits(trip: Trip, time: TimeRange, forId: TravelerId) {
  return trip.visits
    .filter(
      (v) =>
        activityVisit(v) && timeOverlaps(time, v.time) && (!v.pathId || attendees(trip, v).includes(forId)),
    )
    .sort((a, b) => Date.parse(a.time.start.instant) - Date.parse(b.time.start.instant));
}

export function changeAttendance(
  trip: Trip,
  separatePlansId: SeparatePlansId,
  visitId: VisitId,
  ids: TravelerId[],
  independent = false,
) {
  return changing(trip, (t) => {
    const v = t.visits.find((v) => v.id === visitId);
    const separatePlans = t.separatePlans.find((s) => s.id === separatePlansId);
    if (!separatePlans || !v || !activityVisit(v) || !timeOverlaps(separatePlans.time, v.time) || !ids.length)
      throw Error("Choose attendees for a visit during these separate plans.");
    const host = visitPath(t, v);
    const crossing = !fitsSeparatePlans(separatePlans.time, v.time);
    const bestPlan = (people: TravelerId[]) =>
      separatePlans.paths.find((p) => samePeople(p.travelerIds, people)) ??
      (host && host.travelerIds.some((id) => people.includes(id))
        ? host
        : sure(pathFor(separatePlans, firstOf(people))));
    if (independent) {
      const before = attendees(t, v, host);
      const remaining = before.filter((id) => !ids.includes(id));
      if (!remaining.length || ids.some((id) => !before.includes(id)))
        throw Error("Leave at least one attendee on the original visit.");
      assignVisit(t, v, separatePlans, bestPlan(remaining), remaining, crossing, v.attendance?.include);
      assignVisit(t, copyVisit(t, v), separatePlans, bestPlan(ids), ids, crossing);
    } else if (
      samePeople(
        ids,
        t.travelers.map((t) => t.id),
      )
    )
      shareVisit(v);
    else assignVisit(t, v, separatePlans, bestPlan(ids), ids, crossing, v.attendance?.include);
  });
}
