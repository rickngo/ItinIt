import {
  agendaItems,
  type Collection,
  collections,
  isTimed,
  timeOverlaps,
  travelClock,
  type Trip,
} from "../model";
import { splitVisits } from "./attendance";
import { changedRecords, stable, timedCollections } from "./records";

// Two edits of different records can still disagree. Each of these finds one way in which they do.

type Edits = { base: Trip; next: Trip; latest: Trip };

const differs = (a: Trip, b: Trip, key: keyof Trip) => stable(a[key]) !== stable(b[key]);
const timesDiffer = (a: Trip, b: Trip) => timedCollections.some((key) => differs(a, b, key));

/** Copies and carried records can depend on rows that the edit itself doesn't write. */
export function reviewIsStale({ base, latest }: Edits, reviewed: string[]) {
  const ids = new Set(reviewed);
  const snapshot = (trip: Trip) => {
    const needed = new Set(ids);
    for (const journey of trip.journeys)
      if (journey.legs.some((leg) => ids.has(leg.id)))
        for (const { id } of [journey, ...journey.legs]) needed.add(id);
    for (const split of trip.splits)
      if (ids.has(split.id)) for (const visit of splitVisits(trip, split)) needed.add(visit.id);
    for (const visit of trip.visits) if (visit.parentId && ids.has(visit.parentId)) needed.add(visit.id);
    for (const { id, placement } of trip.dayIdeas)
      if (placement.kind === "parent" && ids.has(placement.parentId)) needed.add(id);
    return collections.map((key) =>
      trip[key].filter((row) => needed.has(row.id)).sort((a, b) => a.id.localeCompare(b.id)),
    );
  };
  return ids.size > 0 && stable(snapshot(base)) !== stable(snapshot(latest));
}

function touched<T extends { id: string }>(before: T[], after: T[]) {
  const rows = new Map(after.map((row) => [row.id, row]));
  const changes = before.flatMap((row) => {
    const edited = rows.get(row.id);
    rows.delete(row.id);
    if (!edited) return [row];
    return stable(row) === stable(edited) ? [] : [row, edited];
  });
  return [...changes, ...rows.values()];
}

function regroups(base: Trip, groups: Trip, edits: Trip) {
  const roster = touched(base.travelers, groups.travelers).length > 0;
  const periods = touched(base.splits, groups.splits);
  if (!roster && !periods.length) return false;
  const namesPeople =
    touched(base.splits, edits.splits).length > 0 ||
    touched(base.journeys, edits.journeys).length > 0 ||
    touched(base.stays, edits.stays).some((stay) => !stay.travelerIds && stay.bookings.length);
  if (roster && namesPeople) return true;
  return touched(base.visits, edits.visits).some(
    (visit) =>
      (roster && visit.bookings.length > 0) || periods.some((split) => timeOverlaps(visit.time, split.time)),
  );
}

/** One edit changes who goes where, and the other changes something that depends on it. */
export function peopleConflict({ base, next, latest }: Edits) {
  const grouped = [base, next, latest].some((t) => t.journeys.length || t.splits.length || t.stays.length);
  return grouped && (regroups(base, next, latest) || regroups(base, latest, next));
}

/** Both edits touch one journey, where a change at either end makes the other's connection stale. */
export function journeyConflict({ base, next, latest }: Edits) {
  return base.journeys.some((journey) => {
    const snapshot = (trip: Trip) =>
      stable([
        trip.journeys.find((j) => j.id === journey.id),
        journey.legs.map((leg) => trip.visits.find((visit) => visit.id === leg.id)),
      ]);
    const original = snapshot(base);
    return original !== snapshot(next) && original !== snapshot(latest);
  });
}

/** One edit changes which time zone a day is in, and the other changes times. */
export function clockConflict({ base, next, latest }: Edits) {
  const original = stable(travelClock(base));
  const added = (key: Collection) =>
    latest[key].some((row) => !base[key].some((previous) => previous.id === row.id));
  return (
    base.timeZone !== latest.timeZone ||
    (original !== stable(travelClock(next)) && timesDiffer(base, latest)) ||
    (original !== stable(travelClock(latest)) && timesDiffer(base, next)) ||
    (base.timeZone !== next.timeZone && timedCollections.some(added))
  );
}

/** A parent activity moves or goes while somebody else changes what is inside it. */
export function parentConflict({ base, next, latest }: Edits) {
  return base.visits.some((parent) => {
    if (!parent.holds) return false;
    const now = next.visits.find((visit) => visit.id === parent.id);
    if (now?.holds && now.time.start.instant === parent.time.start.instant) return false;
    const inside = (trip: Trip) =>
      trip.visits
        .filter((visit) => visit.parentId === parent.id)
        .map((visit) => [visit.id, visit.revision])
        .sort();
    return stable(inside(base)) !== stable(inside(latest));
  });
}

/** Together the edits overlap where neither did alone, so somebody has to decide about it. */
export function newOverlap({ base, next, latest }: Edits, merged: Trip) {
  if (!timesDiffer(base, latest) || !timesDiffer(base, next)) return false;
  const moved = changedRecords(base.visits, next.visits);
  const known = new Map(
    agendaItems(next)
      .filter(isTimed)
      .map((item) => [item.id, item.conflictIds]),
  );
  return agendaItems(merged)
    .filter(isTimed)
    .some((item) => moved.has(item.id) && item.conflictIds.some((id) => !known.get(item.id)?.includes(id)));
}
