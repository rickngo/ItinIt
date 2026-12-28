import {
  activityVisit,
  addDays,
  attendees,
  clockFields,
  daysBetween,
  fitsSplit,
  instantAt,
  newId,
  newRow,
  type Path,
  pathFor,
  shiftRange,
  type Split,
  timeOverlaps,
  type TimeRange,
  travelClock,
  type Traveler,
  type Trip,
  validateTrip,
  visitPath,
  zoneForClock,
} from "../model";
import { affectedVisits, assignVisit, shareVisit, splitVisits } from "./attendance";
import { finishTravelEdit, moveRange } from "./clocks";
import { copyVisit, isQuickItem, removePlacement } from "./records";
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

function newPath(split: Split, travelerIds: string[]): Path {
  const names = split.paths.map((p) => p.name.toLowerCase());
  let number = split.paths.length + 1;
  while (names.includes("plan " + number)) number++;
  return { id: newId(), name: "Plan " + number, travelerIds, visitIds: [] };
}

export function planSeparately(trip: Trip, draft: SeparatePlan): Trip {
  const t = addTravelers(trip, draft.guests);
  const { time, joining, forId, fromVisit } = draft;
  let split = t.splits.find((s) => timeOverlaps(s.time, time));
  if (
    split &&
    (split.time.start.instant !== time.start.instant || split.time.end.instant !== time.end.instant)
  )
    throw Error("Use the existing period to plan separately again, or choose times that don’t overlap.");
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
  const path = newPath(split, joining);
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
      assignVisit(t, visit, split, path, joining, crossing, pinned);
      continue;
    }
    assignVisit(t, visit, split, owner ?? source, others, crossing, pinned);
    if (action === "copy") assignVisit(t, copyVisit(t, visit), split, path, joining, crossing);
  }
  validateTrip(t);
  return t;
}

export function arrangePlans(trip: Trip, splitId: string, groups: string[][], time: TimeRange) {
  const t = structuredClone(trip);
  const split = t.splits.find((s) => s.id === splitId);
  if (!split) throw Error("These separate plans are no longer available.");
  if (groups.filter((ids) => ids.length).length < 2)
    throw Error("Leave someone in another plan, or end separate plans.");
  const booked = splitVisits(t, split)
    .filter((visit) => visit.bookings.length && visitPath(t, visit.id))
    .map((visit) => ({ visit, before: attendees(t, visit) }));
  const added = groups.slice(split.paths.length).filter((ids) => ids.length);
  split.paths.forEach((path, i) => (path.travelerIds = groups[i] ?? []));
  for (const ids of added) split.paths.push(newPath(split, ids));
  split.time = time;
  for (const path of split.paths.filter((p) => !p.travelerIds.length))
    for (const visit of t.visits.filter((v) => path.visitIds.includes(v.id))) shareVisit(t, visit);
  split.paths = split.paths.filter((p) => p.travelerIds.length);
  for (const { visit, before } of booked) {
    const host = visitPath(t, visit.id);
    const linked = added.flat().filter((id) => before.includes(id));
    if (host && linked.length)
      assignVisit(
        t,
        visit,
        split,
        host,
        [...new Set([...attendees(t, visit), ...linked])],
        visit.attendance?.crossing,
        [...(visit.attendance?.include ?? []), ...linked],
      );
  }
  for (const visit of splitVisits(t, split)) {
    const host = visitPath(t, visit.id);
    if (!host || !visit.attendance) continue;
    visit.attendance.exclude = visit.attendance.exclude.filter((id) => host.travelerIds.includes(id));
    if (!attendees(t, visit, host).length)
      throw Error("This change would leave a visit empty. Customize its attendance first.");
  }
  validateTrip(t);
  return t;
}

/** Moves one person to the chosen plan of each period, by the period's ID. */
export function joinPlans(trip: Trip, travelerId: string, chosen: Record<string, string>) {
  return trip.splits.reduce((next, { id, paths, time }) => {
    const to = paths.find((path) => path.id === chosen[id]);
    if (!to || to.travelerIds.includes(travelerId)) return next;
    const groups = paths.map((path) => {
      const others = path.travelerIds.filter((person) => person !== travelerId);
      return path === to ? [...others, travelerId] : others;
    });
    return arrangePlans(next, id, groups, time);
  }, trip);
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
      unschedule &&
      own &&
      !visit.bookings.length &&
      !visit.attendance?.include.length &&
      activityVisit(t, visit) &&
      visit.plan.kind === "activity" &&
      !isQuickItem(t, visit)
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
  if (!split) throw Error("These separate plans are no longer available.");

  const visitIds = new Set(splitVisits(next, split).map((v) => v.id));
  const visits = next.visits.filter((visit) => visitIds.has(visit.id));
  const zone = zoneForClock(travelClock(next, undefined, visitIds), day, time);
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
  finishTravelEdit(trip, next);
  return next;
}

export function resizeSplit(trip: Trip, id: string, clock: string, edge: "start" | "end" = "end"): Trip {
  const split = trip.splits.find((entry) => entry.id === id);
  if (!split) throw Error("These separate plans are no longer available.");

  const shown = (range: TimeRange) => clockFields(range)[edge === "start" ? "time" : "endTime"];
  if (clock === shown(split.time)) return trip;
  const instant = instantAt(clockFields(split.time).date, clock, split.time.start.zone);
  const time = { ...split.time, [edge]: { ...split.time[edge], instant } };
  if (shown(time) !== clock)
    throw Error(`Choose ${edge === "start" ? "a start" : "an end"} time that exists on this date.`);
  const next = {
    ...trip,
    splits: trip.splits.map((entry) => (entry.id === id ? { ...entry, time } : entry)),
  };
  validateTrip(next);
  return next;
}
