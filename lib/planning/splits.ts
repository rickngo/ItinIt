/** Separate plans: splitting the group, moving the period and ending it. */
import {
  activityVisit,
  addDays,
  attendees,
  clockFields,
  daysBetween,
  fitsSplit,
  flightLandings,
  instantAt,
  newId,
  newRow,
  type Path,
  pathFor,
  shiftRange,
  timeOverlaps,
  type TimeRange,
  type Traveler,
  type Trip,
  validateTrip,
  visitPath,
  zoneForClock,
} from "../model";
import { affectedVisits, assignVisit, shareVisit, splitVisits } from "./attendance";
import { finishTravelEdit, moveRange } from "./clocks";
import { copyVisit, removePlacement } from "./records";
import { addTravelers } from "./travelers";

export type VisitAction = "fresh" | "shared" | "copy" | "take";

export type SeparatePlan = {
  time: TimeRange;
  forId: string;
  joining: string[];
  guests: Traveler[];
  action: VisitAction;
  keepBookings: boolean;
  choices: Record<string, VisitAction>;
  fromVisit?: string;
};

export function planSeparately(trip: Trip, draft: SeparatePlan): Trip {
  const t = addTravelers(trip, draft.guests);
  const { time, joining, forId, fromVisit } = draft;
  let split = t.splits.find((s) => timeOverlaps(s.time, time));
  if (
    split &&
    (split.time.start.instant !== time.start.instant || split.time.end.instant !== time.end.instant)
  )
    throw Error("Use the existing period to split again, or choose times that don’t overlap.");
  if (!split) {
    split = {
      ...newRow(t),
      title: "Separate plans",
      time,
      paths: [{ id: newId(), name: "Original", travelerIds: t.travelers.map((p) => p.id), visitIds: [] }],
    };
    t.splits.push(split);
  }
  const source = pathFor(split, forId);
  if (!source || !joining.includes(forId) || joining.some((id) => !source.travelerIds.includes(id)))
    throw Error("Choose travelers from the same plan.");
  const remaining = source.travelerIds.filter((id) => !joining.includes(id));
  if (!remaining.length) throw Error("Leave at least one traveler in the current plan.");
  const affected = affectedVisits(t, time, forId);
  if (fromVisit && !affected.some((v) => v.id === fromVisit && fitsSplit(time, v.time)))
    throw Error("Keep the starting visit inside the separate plan.");
  const path: Path = { id: newId(), name: "", travelerIds: joining, visitIds: [] };
  let number = split.paths.length + 1;
  do {
    path.name = "Plan " + number++;
  } while (split.paths.some((p) => p.name.toLowerCase() === path.name.toLowerCase()));
  // Take the old attendance snapshot before the two plans change membership.
  const rows = affected.map((visit) => ({
    visit,
    before: attendees(t, visit),
    owner: visitPath(t, visit.id),
  }));
  source.travelerIds = remaining;
  split.paths.push(path);
  for (const { visit, before, owner } of rows) {
    const crossing = !fitsSplit(time, visit.time);
    const action =
      visit.id === fromVisit
        ? "take"
        : (draft.choices[visit.id] ??
          (crossing || (draft.keepBookings && visit.bookings.length) ? "shared" : draft.action));
    const pinned = visit.attendance?.include ?? [];
    if (action === "shared") {
      if (owner)
        assignVisit(t, visit, split, owner, [...new Set([...before, ...joining])], crossing, [
          ...pinned,
          ...joining,
        ]);
      continue;
    }
    if (action === "take") {
      const otherGroups = before.filter((id) => !remaining.includes(id) && !joining.includes(id));
      assignVisit(t, visit, split, path, [...joining, ...otherGroups], crossing, pinned);
      continue;
    }
    const others = before.filter(
      (id) => !joining.includes(id) || (action === "fresh" && pinned.includes(id)),
    );
    if (!others.length) {
      // Keep a sole attendee's original occurrence, including its booking.
      assignVisit(t, visit, split, path, joining, crossing, pinned);
      continue;
    }
    assignVisit(t, visit, split, owner ?? source, others, crossing, pinned);
    if (action === "copy") assignVisit(t, copyVisit(t, visit), split, path, joining, crossing);
  }
  validateTrip(t);
  return t;
}

export function changeMembers(trip: Trip, splitId: string, pathId: string, ids: string[], time: TimeRange) {
  const t = structuredClone(trip);
  const split = t.splits.find((s) => s.id === splitId)!;
  const path = split.paths.find((p) => p.id === pathId)!;
  if (path === split.paths[0] || !ids.length)
    throw Error("Remove the separate plan to return everyone to the original plan.");
  const leaving = path.travelerIds.filter((id) => !ids.includes(id));
  split.paths[0]!.travelerIds.push(...leaving);
  for (const other of split.paths) {
    if (other === path) continue;
    const previous = other.travelerIds;
    other.travelerIds = previous.filter((id) => !ids.includes(id));
    if (previous.length && !other.travelerIds.length)
      throw Error("Leave someone in each plan or remove the empty plan first.");
  }
  path.travelerIds = ids;
  split.time = time;
  for (const v of splitVisits(t, split)) {
    const host = visitPath(t, v.id);
    if (!host || !v.attendance) continue;
    v.attendance.exclude = v.attendance.exclude.filter((id) => host.travelerIds.includes(id));
    if (!attendees(t, v, host).length)
      throw Error("This change would leave a visit empty. Customize its attendance first.");
  }
  validateTrip(t);
  return t;
}

export function removePlan(trip: Trip, splitId: string, pathId: string, unschedule = false) {
  const t = structuredClone(trip);
  const split = t.splits.find((s) => s.id === splitId)!;
  const path = split.paths.find((p) => p.id === pathId)!;
  if (path === split.paths[0]) throw Error("Choose a separate plan to remove.");
  const last = split.paths.length === 2;
  for (const visit of splitVisits(t, split)) {
    const own = path.visitIds.includes(visit.id);
    if (
      last &&
      unschedule &&
      own &&
      !visit.bookings.length &&
      !visit.attendance?.include.length &&
      activityVisit(t, visit) &&
      visit.plan.kind === "activity"
    ) {
      removePlacement(t, visit.id);
    } else if (own || last) shareVisit(t, visit);
  }
  if (last) t.splits = t.splits.filter((s) => s !== split);
  else {
    split.paths[0]!.travelerIds.push(...path.travelerIds);
    split.paths = split.paths.filter((p) => p !== path);
  }
  validateTrip(t);
  return t;
}

export function moveSplit(trip: Trip, id: string, day: string, time: string) {
  const next = structuredClone(trip);
  const split = next.splits.find((entry) => entry.id === id);
  if (!split) throw Error("This split is no longer available.");

  const visitIds = new Set(splitVisits(next, split).map((v) => v.id));
  const visits = next.visits.filter((visit) => visitIds.has(visit.id));
  const movedEnds = new Set(visits.map((visit) => visit.time.end));
  const landings = flightLandings(next).filter((end) => !movedEnds.has(end));
  const zone = zoneForClock(next, day, time, landings);
  const dayDelta = daysBetween(clockFields(split.time).date, day);
  const shifted = moveRange(split.time, day, time, zone);
  if (clockFields(shifted).time !== time) throw Error("Choose a start time that exists on this date.");

  const delta = Date.parse(shifted.start.instant) - Date.parse(split.time.start.instant);
  if (!delta && zone === split.time.start.zone && shifted.displayDay === split.time.displayDay) return next;

  split.time = shifted;
  for (const visit of visits) {
    for (const booking of visit.bookings) {
      if (!visit.flightTime) booking.ticketTime ??= structuredClone(visit.time);
    }
    const time = shiftRange(visit.time, delta);
    time.start.zone = zone;
    if (!visit.route) time.end.zone = zone;
    delete time.displayDay;
    if (visit.time.displayDay) time.displayDay = addDays(visit.time.displayDay, dayDelta);
    visit.time = time;
  }
  return finishTravelEdit(trip, next);
}

export function resizeSplit(trip: Trip, id: string, endTime: string): Trip {
  const split = trip.splits.find((entry) => entry.id === id);
  if (!split) throw Error("This split is no longer available.");

  const { date, endTime: previousEnd } = clockFields(split.time);
  if (endTime === previousEnd) return trip;
  const end = {
    ...split.time.end,
    instant: instantAt(date, endTime, split.time.start.zone),
  };
  const time = { ...split.time, end };
  if (clockFields(time).endTime !== endTime) throw Error("Choose an end time that exists on this date.");
  const next = {
    ...trip,
    splits: trip.splits.map((entry) => (entry.id === id ? { ...entry, time } : entry)),
  };
  validateTrip(next);
  return next;
}
