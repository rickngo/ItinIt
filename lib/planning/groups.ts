import {
  activityVisit,
  addDays,
  clockFields,
  daysBetween,
  fitsSeparatePlans,
  instantAt,
  leavesSubRegion,
  localEndpoint,
  isSuggestedDuration,
  suggestedDurations,
  newId,
  newRow,
  shiftRange,
  timedLegs,
  travelClock,
  type Trip,
  validateTrip,
  visitPath,
  zoneAtInstant,
  zoneForClock,
} from "../model";
import { shareVisit, visitsInSeparatePlans } from "./attendance";
import { finishTravelEdit } from "./clocks";
import { followTransport } from "./separateTransport";
import { EditConflict } from "./merging";
import {
  activityForCopy,
  clean,
  dropQuickItems,
  isQuickItem,
  knownRegion,
  planForCopy,
  rememberConfirmation,
} from "./records";
import { preserveReservations } from "./stays";
import { firstOf, sure } from "../sure";

export type ActivityChanges = {
  category?: "activity" | "food";
  subcategory?: string;
  region?: string;
  subRegion?: string;
  duration?: number | null;
};

export function editActivities(trip: Trip, ids: string[], changes: ActivityChanges) {
  const next = structuredClone(trip);
  const selected = new Set(ids);
  if (!selected.size) throw Error("Choose activities to edit.");
  for (const a of next.activities) {
    if (!selected.delete(a.id)) continue;
    if (a.kind === "stay" || a.itineraryOnly) throw Error("Choose saved activities or meals.");
    if (changes.category && changes.category !== a.kind) {
      a.kind = changes.category;
      delete a.subcategory;
    }
    if (changes.subcategory !== undefined) a.subcategory = clean(changes.subcategory) || undefined;
    if (changes.region !== undefined) {
      if (leavesSubRegion(trip, a.subRegion ?? "", a.region ?? "", changes.region)) delete a.subRegion;
      a.region = knownRegion(trip, changes.region);
    }
    if (changes.subRegion !== undefined) a.subRegion = clean(changes.subRegion) || undefined;
    if (changes.duration !== undefined) {
      const value = changes.duration;
      if (value !== null && !isSuggestedDuration(value)) throw Error("Use " + suggestedDurations + ".");
      a.suggestedDuration = value ?? undefined;
    }
  }
  if (selected.size) throw new EditConflict();
  validateTrip(next);
  return next;
}

export type GroupAction =
  | { kind: "move" | "duplicate"; date: string }
  | { kind: "shift"; minutes: number }
  | { kind: "remove"; unschedule?: boolean };

export function selectionScope(trip: Trip, selection: string[]) {
  const ids = new Set(selection);
  for (const separatePlans of trip.separatePlans)
    if (ids.has(separatePlans.id))
      for (const visit of visitsInSeparatePlans(trip, separatePlans)) ids.add(visit.id);
  for (const v of trip.visits) if (v.parentId && ids.has(v.parentId)) ids.add(v.id);
  for (const idea of trip.dayIdeas)
    if (idea.placement.kind === "parent" && ids.has(idea.placement.parentId)) ids.add(idea.id);
  return scopeForIds(trip, ids);
}

function scopeForIds(trip: Trip, ids: Set<string>) {
  const selected = (row: { id: string }) => ids.has(row.id);
  const separatePlans = trip.separatePlans.filter(selected);
  const visits = trip.visits.filter(selected);
  const legs = timedLegs(trip).filter(selected);
  const ideas = trip.dayIdeas.filter(selected);
  const stays = trip.stays.filter(selected);
  const timed = [...separatePlans, ...visits, ...legs].sort(
    (a, b) => Date.parse(a.time.start.instant) - Date.parse(b.time.start.instant),
  );
  if (!ids.size || timed.length + ideas.length + stays.length !== ids.size) throw new EditConflict();
  const dates = [
    ...[...separatePlans, ...visits].map((r) => clockFields(r.time).date),
    ...legs.map((l) => localEndpoint(l.time.start).date),
    ...stays.map((s) => s.checkIn),
    ...ideas.map(({ placement }) =>
      placement.kind === "day"
        ? placement.date
        : clockFields(sure(trip.visits.find((v) => v.id === placement.parentId)).time).date,
    ),
  ];
  return { ids, separatePlans, visits, legs, ideas, stays, timed, firstDay: firstOf(dates.sort()) };
}

function removeSelection(t: Trip, scope: ReturnType<typeof selectionScope>, unschedule = false) {
  const { ids } = scope;
  for (const separatePlans of scope.separatePlans) {
    for (const v of visitsInSeparatePlans(t, separatePlans)) {
      const host = visitPath(t, v);
      if (
        !unschedule ||
        !host ||
        host.id === firstOf(separatePlans.paths).id ||
        v.bookings.length ||
        v.attendance?.include.length ||
        v.plan.kind !== "activity" ||
        isQuickItem(t, v) ||
        !activityVisit(v)
      ) {
        ids.delete(v.id);
        shareVisit(v);
      }
    }
  }
  t.separatePlans = t.separatePlans.filter((s) => !ids.has(s.id));
  for (const transport of t.transport) transport.legs = transport.legs.filter((l) => !ids.has(l.id));
  t.transport = t.transport.filter((j) => j.legs.length);
  t.visits = t.visits.filter((v) => !ids.has(v.id));
  t.dayIdeas = t.dayIdeas.filter((i) => !ids.has(i.id));
  t.stays = t.stays.filter((s) => !ids.has(s.id));
  dropQuickItems(t);
}

function duplicateSelection(t: Trip, scope: ReturnType<typeof selectionScope>) {
  const copies = new Map([...scope.ids].map((id) => [id, newId()]));
  const paths = new Map(scope.separatePlans.flatMap((s) => s.paths.map((p) => [p.id, newId()])));
  const copy = <T extends { id: string }>(record: T) => ({
    ...structuredClone(record),
    ...newRow(t, copies.get(record.id)),
  });
  for (const s of scope.stays) {
    const row = copy(s);
    row.bookings = [];
    row.options = s.options.map(({ activityId }) => ({ activityId }));
    t.stays.push(row);
  }
  for (const idea of scope.ideas) {
    const row = copy(idea);
    row.activityId = activityForCopy(t, idea.activityId);
    const p = row.placement;
    if (p.kind === "parent") p.parentId = copies.get(p.parentId) ?? p.parentId;
    row.order = t.dayIdeas.length;
    t.dayIdeas.push(row);
  }
  for (const v of scope.visits) {
    const row = copy(v);
    row.plan = planForCopy(t, v.plan);
    row.bookings = [];
    if (row.parentId) row.parentId = copies.get(row.parentId) ?? row.parentId;
    row.pathId = (v.pathId && paths.get(v.pathId)) ?? v.pathId;
    t.visits.push(row);
  }
  for (const s of scope.separatePlans) {
    const row = copy(s);
    for (const p of row.paths) p.id = sure(paths.get(p.id));
    t.separatePlans.push(row);
  }
  for (const j of [...t.transport]) {
    const legs = j.legs
      .filter((l) => copies.has(l.id))
      .map((l) => ({
        ...structuredClone(l),
        id: sure(copies.get(l.id)),
        seat: undefined,
        booking: undefined,
        reservedRoute: undefined,
      }));
    if (legs.length) t.transport.push({ ...newRow(t), legs });
  }
  return copies;
}

export function changeSelection(trip: Trip, selection: string[], action: GroupAction) {
  const next = structuredClone(trip);
  const scope = selectionScope(next, selection);
  if (action.kind === "remove") {
    removeSelection(next, scope, action.unschedule);
  } else {
    const dateOnly =
      scope.stays.length ||
      scope.ideas.some((i) => i.placement.kind === "day" || !scope.ids.has(i.placement.parentId));
    if (action.kind === "shift" && dateOnly)
      throw Error("Choose Move to day for stays and untimed ideas, or select only timed plans.");
    if (action.kind === "shift" && (!Number.isSafeInteger(action.minutes) || !action.minutes))
      throw Error("Choose how many whole minutes to shift.");
    if (
      action.kind !== "shift" &&
      (!action.date || action.date < trip.startDate || action.date > trip.endDate)
    )
      throw Error("Choose a day within the trip.");
    const days = action.kind === "shift" ? 0 : daysBetween(scope.firstDay, action.date);
    if (action.kind === "move" && !days) throw Error("Choose a different day.");
    const copies = action.kind === "duplicate" ? duplicateSelection(next, scope) : undefined;
    const moving = copies ? scopeForIds(next, new Set(copies.values())) : scope;
    const clock = travelClock(next, undefined, new Set(moving.legs.map((l) => l.id)));
    let offset = action.kind === "shift" ? action.minutes * 60000 : 0;
    if (days && moving.timed.length) {
      const first = firstOf(moving.timed);
      const { start } = first.time;
      const local = localEndpoint(start);
      const day = addDays(local.date, days);
      const zone = "route" in first ? start.zone : zoneForClock(clock, day, local.time, start.zone);
      const instant = instantAt(day, local.time, zone);
      if (localEndpoint({ instant, zone }).time !== local.time)
        throw Error("The first start time doesn’t exist on this date. Choose another day.");
      offset = Date.parse(instant) - Date.parse(start.instant);
    }
    for (const s of moving.stays) {
      preserveReservations(s, s);
      s.checkIn = addDays(s.checkIn, days);
      s.checkOut = addDays(s.checkOut, days);
    }
    for (const i of moving.ideas) {
      if (i.placement.kind === "day") i.placement.date = addDays(i.placement.date, days);
      else if (days && !moving.ids.has(i.placement.parentId))
        throw Error("Select the parent activity to move its possible stops to another day.");
    }
    for (const row of [...moving.visits, ...moving.legs]) rememberConfirmation(row);
    for (const row of moving.timed) {
      const original = row.time;
      row.time = shiftRange(original, offset);
      if (original.displayDay && action.kind === "shift") {
        const date = localEndpoint(row.time.start).date;
        if (date <= original.displayDay) delete row.time.displayDay;
      }
      if ("route" in row) continue;
      const zone = zoneAtInstant(clock, row.time.start.instant);
      if (zone !== row.time.start.zone) delete row.time.displayDay;
      row.time.start.zone = row.time.end.zone = zone;
    }
    for (const v of moving.visits) {
      if (!v.parentId) continue;
      const parent = sure(next.visits.find((p) => p.id === v.parentId));
      if (!moving.ids.has(parent.id) && !fitsSeparatePlans(parent.time, v.time))
        throw Error("Keep this visit inside its parent activity or select the whole parent activity.");
    }
  }
  finishTravelEdit(trip, next);
  const followed = followTransport(trip, next);
  validateTrip(followed);
  return followed;
}
