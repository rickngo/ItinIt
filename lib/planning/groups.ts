/** Changing several activities or plans at once. */
import {
  activityVisit,
  addDays,
  clockFields,
  daysBetween,
  fitsSplit,
  flightLandings,
  instantAt,
  localEndpoint,
  MAX_SUGGESTED_DURATION,
  newId,
  newRow,
  shiftRange,
  type Trip,
  validateTrip,
  visitPath,
  zoneAtInstant,
  zoneForClock,
} from "../model";
import { shareVisit, splitVisits } from "./attendance";
import { finishTravelEdit } from "./clocks";
import { EditConflict } from "./merging";
import { clean, named, rememberConfirmation } from "./records";
import { preserveReservations } from "./stays";

// A missing property means leave that field alone. Empty text or null clears it.
export type ActivityChanges = {
  category?: "activity" | "food";
  customCategory?: string;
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
    if (a.kind === "hotel" || a.kind === "transport" || a.id.startsWith("reusable-activity-"))
      throw Error("Choose saved activities or meals.");
    if (changes.category && changes.category !== a.kind) {
      a.kind = changes.category;
      delete a.subcategory;
    }
    if (changes.customCategory) {
      const id = changes.customCategory;
      if (!next.categories.some((c) => c.id === id)) throw Error("Choose a saved category.");
      if (!a.categoryIds.includes(id)) a.categoryIds.push(id);
    }
    if (changes.subcategory !== undefined) a.subcategory = clean(changes.subcategory) || undefined;
    if (changes.region !== undefined)
      a.regionId = clean(changes.region) ? named(next, "regions", changes.region) : null;
    if (changes.subRegion !== undefined) a.subRegion = clean(changes.subRegion) || undefined;
    if (changes.duration !== undefined) {
      const value = changes.duration;
      if (value !== null && (!Number.isInteger(value) || value < 1 || value > MAX_SUGGESTED_DURATION))
        throw Error("Use 1 to 1,439 whole minutes.");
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

// Resolve parents before computing offsets or allocating any copies. A shared
// occurrence, a multi-day leg and a stay each have just one identity.
export function selectionScope(trip: Trip, selection: string[]) {
  const ids = new Set(selection);
  for (const split of trip.splits)
    if (ids.has(split.id)) for (const visit of splitVisits(trip, split)) ids.add(visit.id);
  for (const v of trip.visits) if (v.regionBlockId && ids.has(v.regionBlockId)) ids.add(v.id);
  for (const idea of trip.dayIdeas)
    if (idea.placement.kind === "region" && ids.has(idea.placement.blockId)) ids.add(idea.id);
  return scopeForIds(trip, ids);
}

// Never expand copies a second time. Until moved, a copied split occupies
// the original interval and would pick up the original shared visits too.
function scopeForIds(trip: Trip, ids: Set<string>) {
  const selected = (row: { id: string }) => ids.has(row.id);
  const splits = trip.splits.filter(selected);
  const blocks = trip.blocks.filter(selected);
  const visits = trip.visits.filter(selected);
  const ideas = trip.dayIdeas.filter(selected);
  const stays = trip.stays.filter(selected);
  const timed = [...splits, ...blocks, ...visits].sort(
    (a, b) => Date.parse(a.time.start.instant) - Date.parse(b.time.start.instant),
  );
  if (!ids.size || timed.length + ideas.length + stays.length !== ids.size) throw new EditConflict();
  const dates = [
    ...timed.map((r) =>
      r.time.start.localZone
        ? localEndpoint({ ...r.time.start, zone: r.time.start.localZone }).date
        : clockFields(r.time).date,
    ),
    ...stays.map((s) => s.checkIn),
    ...ideas.map(({ placement }) =>
      placement.kind === "day"
        ? placement.date
        : clockFields(trip.blocks.find((b) => b.id === placement.blockId)!.time).date,
    ),
  ];
  return { ids, splits, blocks, visits, ideas, stays, timed, firstDay: dates.sort()[0]! };
}

function removeSelection(t: Trip, scope: ReturnType<typeof selectionScope>, unschedule = false) {
  const { ids, splits } = scope;
  // Ending separate plans keeps visits shared by default, just as in the split editor.
  for (const split of splits) {
    for (const v of splitVisits(t, split)) {
      const host = visitPath(t, v.id);
      if (
        !unschedule ||
        !host ||
        host.id === split.paths[0]!.id ||
        v.bookings.length ||
        v.attendance?.include.length ||
        v.plan.kind !== "activity" ||
        !activityVisit(t, v)
      ) {
        ids.delete(v.id);
        shareVisit(t, v);
      }
    }
  }
  t.splits = t.splits.filter((s) => !ids.has(s.id));
  for (const split of t.splits)
    for (const path of split.paths) path.visitIds = path.visitIds.filter((id) => !ids.has(id));
  for (const journey of t.journeys) journey.legs = journey.legs.filter((l) => !ids.has(l.id));
  t.journeys = t.journeys.filter((j) => j.legs.length);
  t.blocks = t.blocks.filter((b) => !ids.has(b.id));
  t.visits = t.visits.filter((v) => !ids.has(v.id));
  t.dayIdeas = t.dayIdeas.filter((i) => !ids.has(i.id));
  t.stays = t.stays.filter((s) => !ids.has(s.id));
}

function duplicateSelection(t: Trip, scope: ReturnType<typeof selectionScope>) {
  const copies = new Map([...scope.ids].map((id) => [id, newId()]));
  const copy = <T extends { id: string }>(record: T) => ({
    ...structuredClone(record),
    ...newRow(t, copies.get(record.id)),
  });
  for (const b of scope.blocks) t.blocks.push(copy(b));
  for (const s of scope.stays) {
    const row = copy(s);
    row.bookings = [];
    row.options = s.options?.map(({ activityId }) => ({ activityId }));
    t.stays.push(row);
  }
  for (const idea of scope.ideas) {
    const row = copy(idea);
    const p = row.placement;
    if (p.kind === "region") p.blockId = copies.get(p.blockId) ?? p.blockId;
    row.order = t.dayIdeas.length;
    t.dayIdeas.push(row);
  }
  for (const v of scope.visits) {
    const row = copy(v);
    row.bookings = [];
    delete row.flightTime;
    if (row.regionBlockId) row.regionBlockId = copies.get(row.regionBlockId) ?? row.regionBlockId;
    t.visits.push(row);
    const host = visitPath(t, v.id);
    if (host && !scope.splits.some((s) => s.paths.includes(host))) host.visitIds.push(row.id);
  }
  for (const s of scope.splits) {
    const row = copy(s);
    for (const p of row.paths) {
      p.id = newId();
      p.visitIds = p.visitIds.map((id) => copies.get(id)!);
    }
    t.splits.push(row);
  }
  for (const j of [...t.journeys]) {
    const legs = j.legs
      .filter((l) => copies.has(l.id))
      .map((l) => ({
        id: copies.get(l.id)!,
        travelerIds: l.travelerIds,
        duration: l.duration,
        service: l.service,
      }));
    if (legs.length) t.journeys.push({ ...newRow(t), legs });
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
      scope.ideas.some((i) => i.placement.kind === "day" || !scope.ids.has(i.placement.blockId));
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
    const landings = flightLandings(next).filter((end) => !moving.visits.some((v) => v.time.end === end));
    // Anchor to the first local start, then use a single elapsed offset across
    // all paths, clocks and nights. Never snap each child independently.
    let offset = action.kind === "shift" ? action.minutes * 60000 : 0;
    if (days && moving.timed.length) {
      const { start } = moving.timed[0]!.time;
      const local = localEndpoint({ ...start, zone: start.localZone ?? start.zone });
      const day = addDays(local.date, days);
      const zone = start.localZone ?? zoneForClock(next, day, local.time, landings);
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
      else if (days && !moving.ids.has(i.placement.blockId))
        throw Error("Select the outing to move its possible stops to another day.");
    }
    for (const v of moving.visits) rememberConfirmation(v);
    for (const row of moving.timed) {
      const original = row.time;
      row.time = shiftRange(original, offset);
      if (original.displayDay && action.kind === "shift") {
        const date = localEndpoint(row.time.start).date;
        // A shift back across midnight returns the visit to the same evening.
        if (date <= original.displayDay) delete row.time.displayDay;
      }
      if ("route" in row && row.route) {
        if (
          copies &&
          trip.activities.some(
            (a) => row.plan.kind === "activity" && row.plan.activityId === a.id && a.subcategory === "Flight",
          )
        )
          row.flightTime = structuredClone(row.time);
        continue;
      }
      const zone = zoneAtInstant(next.timeZone, landings, row.time.start.instant);
      if (zone !== row.time.start.zone) delete row.time.displayDay;
      row.time.start.zone = row.time.end.zone = zone;
    }
    for (const v of moving.visits) {
      if (!v.regionBlockId) continue;
      const parent = next.blocks.find((b) => b.id === v.regionBlockId)!;
      if (!moving.ids.has(parent.id) && !fitsSplit(parent.time, v.time))
        throw Error("Keep this visit inside its outing or select the whole outing.");
    }
  }
  finishTravelEdit(trip, next);
  validateTrip(next);
  return next;
}
