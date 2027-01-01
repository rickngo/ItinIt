import {
  type TravelerId,
  type SeparatePlansId,
  type PathId,
  activityVisit,
  attendees,
  clockFields,
  fitsSeparatePlans,
  instantAt,
  newId,
  newRow,
  type Path,
  pathFor,
  type SeparatePlans,
  timeOverlaps,
  type TimeRange,
  travelClock,
  type Traveler,
  type Trip,
  validateTrip,
  visitPath,
  zoneForClock,
} from "../model";
import { affectedVisits, assignVisit, setAttendance, shareVisit, visitsInSeparatePlans } from "./attendance";
import { finishTravelEdit, moveRange, moveAlong } from "./clocks";
import { copyVisit, isQuickItem, rememberConfirmation, removePlacement, stable } from "./records";
import { addTravelers } from "./travelers";
import { firstOf, sure } from "../sure";

export type VisitAction = "fresh" | "shared" | "copy" | "take";

export type SeparatePlan = {
  time: TimeRange;
  forId: TravelerId;
  joining: TravelerId[];
  guests: Traveler[];
  action: VisitAction;
  keepBookings: boolean;
  choices: Record<string, VisitAction>;
  fromVisit?: string;
};

function newPath(separatePlans: SeparatePlans, travelerIds: TravelerId[]): Path {
  const names = separatePlans.paths.map((p) => p.name.toLowerCase());
  let number = separatePlans.paths.length + 1;
  while (names.includes("plan " + number)) number++;
  return { id: newId(), name: "Plan " + number, travelerIds };
}

export function planSeparately(trip: Trip, draft: SeparatePlan): Trip {
  const t = addTravelers(trip, draft.guests);
  const { time, joining, forId, fromVisit } = draft;
  let separatePlans = t.separatePlans.find((s) => timeOverlaps(s.time, time));
  if (
    separatePlans &&
    (separatePlans.time.start.instant !== time.start.instant ||
      separatePlans.time.end.instant !== time.end.instant)
  )
    throw Error("Use the existing period to plan separately again, or choose times that don’t overlap.");
  if (!separatePlans) {
    separatePlans = {
      ...newRow(t),
      title: "Separate plans",
      time,
      paths: [{ id: newId(), name: "Original", travelerIds: t.travelers.map((p) => p.id) }],
    };
    t.separatePlans.push(separatePlans);
  }
  const source = pathFor(separatePlans, forId);
  if (!source || !joining.includes(forId) || joining.some((id) => !source.travelerIds.includes(id)))
    throw Error("Choose travelers from the same plan.");
  const remaining = source.travelerIds.filter((id) => !joining.includes(id));
  if (!remaining.length) throw Error("Leave at least one traveler in the current plan.");
  const affected = affectedVisits(t, time, forId);
  if (fromVisit && !affected.some((v) => v.id === fromVisit && fitsSeparatePlans(time, v.time)))
    throw Error("Keep the starting visit inside the separate plan.");
  const path = newPath(separatePlans, joining);
  const rows = affected.map((visit) => ({
    visit,
    before: attendees(t, visit),
    owner: visitPath(t, visit),
  }));
  source.travelerIds = remaining;
  separatePlans.paths.push(path);
  for (const { visit, before, owner } of rows) {
    const crossing = !fitsSeparatePlans(time, visit.time);
    const action =
      visit.id === fromVisit
        ? "take"
        : (draft.choices[visit.id] ??
          (crossing || (draft.keepBookings && visit.bookings.length) ? "shared" : draft.action));
    const pinned = visit.attendance?.include ?? [];
    if (action === "shared") {
      if (owner)
        assignVisit(t, visit, separatePlans, owner, [...new Set([...before, ...joining])], crossing, [
          ...pinned,
          ...joining,
        ]);
      continue;
    }
    if (action === "take") {
      const otherGroups = before.filter((id) => !remaining.includes(id) && !joining.includes(id));
      assignVisit(t, visit, separatePlans, path, [...joining, ...otherGroups], crossing, pinned);
      continue;
    }
    const others = before.filter(
      (id) => !joining.includes(id) || (action === "fresh" && pinned.includes(id)),
    );
    if (!others.length) {
      assignVisit(t, visit, separatePlans, path, joining, crossing, pinned);
      continue;
    }
    assignVisit(t, visit, separatePlans, owner ?? source, others, crossing, pinned);
    if (action === "copy") assignVisit(t, copyVisit(t, visit), separatePlans, path, joining, crossing);
  }
  validateTrip(t);
  return t;
}

export function arrangePlans(
  trip: Trip,
  separatePlansId: SeparatePlansId,
  groups: TravelerId[][],
  time: TimeRange,
) {
  const t = structuredClone(trip);
  const separatePlans = t.separatePlans.find((s) => s.id === separatePlansId);
  if (!separatePlans) throw Error("These separate plans are no longer available.");
  if (groups.filter((ids) => ids.length).length < 2)
    throw Error("Leave someone in another plan, or end separate plans.");
  const booked = visitsInSeparatePlans(t, separatePlans)
    .filter((visit) => visit.bookings.length && visit.pathId)
    .map((visit) => ({ visit, before: attendees(t, visit) }));
  const added = groups.slice(separatePlans.paths.length).filter((ids) => ids.length);
  separatePlans.paths.forEach((path, i) => (path.travelerIds = groups[i] ?? []));
  for (const ids of added) separatePlans.paths.push(newPath(separatePlans, ids));
  separatePlans.time = time;
  for (const path of separatePlans.paths.filter((p) => !p.travelerIds.length))
    for (const visit of t.visits.filter((v) => v.pathId === path.id)) shareVisit(visit);
  separatePlans.paths = separatePlans.paths.filter((p) => p.travelerIds.length);
  for (const { visit, before } of booked) {
    const host = visitPath(t, visit);
    const linked = added.flat().filter((id) => before.includes(id));
    if (host && linked.length)
      assignVisit(
        t,
        visit,
        separatePlans,
        host,
        [...new Set([...attendees(t, visit), ...linked])],
        visit.attendance?.crossing,
        [...(visit.attendance?.include ?? []), ...linked],
      );
  }
  for (const visit of visitsInSeparatePlans(t, separatePlans)) {
    const host = visitPath(t, visit);
    if (!host || !visit.attendance) continue;
    const exclude = visit.attendance.exclude.filter((id) => host.travelerIds.includes(id));
    setAttendance(visit, { ...visit.attendance, exclude });
    if (!attendees(t, visit, host).length)
      throw Error("This change would leave a visit empty. Customize its attendance first.");
  }
  validateTrip(t);
  return t;
}

/** Moves one person to the chosen plan of each period, by the period's ID. */
export function joinPlans(trip: Trip, travelerId: TravelerId, chosen: Record<string, string>) {
  return trip.separatePlans.reduce((next, { id, paths, time }) => {
    const to = paths.find((path) => path.id === chosen[id]);
    if (!to || to.travelerIds.includes(travelerId)) return next;
    const groups = paths.map((path) => {
      const others = path.travelerIds.filter((person) => person !== travelerId);
      return path === to ? [...others, travelerId] : others;
    });
    return arrangePlans(next, id, groups, time);
  }, trip);
}

export function removePlan(trip: Trip, separatePlansId: SeparatePlansId, pathId: PathId, unschedule = false) {
  const t = structuredClone(trip);
  const separatePlans = sure(t.separatePlans.find((s) => s.id === separatePlansId));
  const path = sure(separatePlans.paths.find((p) => p.id === pathId));
  if (path === separatePlans.paths[0]) throw Error("Choose a separate plan to remove.");
  const last = separatePlans.paths.length === 2;
  for (const visit of visitsInSeparatePlans(t, separatePlans)) {
    const own = visit.pathId === path.id;
    if (
      unschedule &&
      own &&
      !visit.bookings.length &&
      !visit.attendance?.include.length &&
      activityVisit(visit) &&
      visit.plan.kind === "activity" &&
      !isQuickItem(t, visit)
    ) {
      removePlacement(t, visit.id);
    } else if (own || last) shareVisit(visit);
  }
  if (last) t.separatePlans = t.separatePlans.filter((s) => s !== separatePlans);
  else {
    firstOf(separatePlans.paths).travelerIds.push(...path.travelerIds);
    separatePlans.paths = separatePlans.paths.filter((p) => p !== path);
  }
  validateTrip(t);
  return t;
}

export function moveSeparatePlans(
  trip: Trip,
  id: SeparatePlansId,
  day: string,
  time: string,
  chosen?: string,
) {
  const next = structuredClone(trip);
  const separatePlans = next.separatePlans.find((row) => row.id === id);
  if (!separatePlans) throw Error("These separate plans are no longer available.");

  const visitIds = new Set(visitsInSeparatePlans(next, separatePlans).map((v) => v.id));
  const visits = next.visits.filter((visit) => visitIds.has(visit.id));
  const clock = travelClock(next, undefined, visitIds);
  const zone = zoneForClock(clock, day, time, chosen);
  const before = separatePlans.time;
  const shifted = moveRange(before, day, time, zone);
  if (clockFields(shifted).time !== time) throw Error("Choose a start time that exists on this date.");

  if (stable(shifted) === stable(before)) return next;

  separatePlans.time = shifted;
  for (const visit of visits) {
    rememberConfirmation(visit);
    visit.time = moveAlong(visit.time, { before, after: shifted, clock });
  }
  finishTravelEdit(trip, next);
  return next;
}

export function resizeSeparatePlans(
  trip: Trip,
  id: string,
  clock: string,
  edge: "start" | "end" = "end",
): Trip {
  const separatePlans = trip.separatePlans.find((row) => row.id === id);
  if (!separatePlans) throw Error("These separate plans are no longer available.");

  const shown = (range: TimeRange) => clockFields(range)[edge === "start" ? "time" : "endTime"];
  if (clock === shown(separatePlans.time)) return trip;
  const instant = instantAt(clockFields(separatePlans.time).date, clock, separatePlans.time.start.zone);
  const time = { ...separatePlans.time, [edge]: { ...separatePlans.time[edge], instant } };
  if (shown(time) !== clock)
    throw Error(`Choose ${edge === "start" ? "a start" : "an end"} time that exists on this date.`);
  const next = {
    ...trip,
    separatePlans: trip.separatePlans.map((row) => (row.id === id ? { ...row, time } : row)),
  };
  validateTrip(next);
  return next;
}
