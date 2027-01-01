import {
  agendaItems,
  type Collection,
  collections,
  ideaPeople,
  isTimed,
  type RecordRow,
  timedPlans,
  timeOverlaps,
  travelClock,
  type Trip,
} from "../model";
import { visitsInSeparatePlans } from "./attendance";
import type { Edits } from "./oneClock";
import { sortById, stable, timedLists } from "./records";

const differs = (a: Trip, b: Trip, key: keyof Trip) => stable(a[key]) !== stable(b[key]);
const onCalendar = [...timedLists, "transport"] as const;
const timesDiffer = (a: Trip, b: Trip) => onCalendar.some((key) => differs(a, b, key));

export function reviewIsStale({ base, latest }: Edits, reviewed: string[]) {
  const ids = new Set(reviewed);
  const snapshot = (trip: Trip) => {
    const needed = new Set(ids);
    for (const transport of trip.transport)
      if (transport.legs.some((leg) => ids.has(leg.id))) needed.add(transport.id);
    for (const separatePlans of trip.separatePlans)
      if (ids.has(separatePlans.id))
        for (const visit of visitsInSeparatePlans(trip, separatePlans)) needed.add(visit.id);
    for (const visit of trip.visits) if (visit.parentId && ids.has(visit.parentId)) needed.add(visit.id);
    for (const { id, placement } of trip.dayIdeas)
      if (placement.kind === "parent" && ids.has(placement.parentId)) needed.add(id);
    return collections.map((key) => sortById((trip[key] as RecordRow[]).filter((row) => needed.has(row.id))));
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
  const periods = touched(base.separatePlans, groups.separatePlans);
  if (!roster && !periods.length) return false;
  const namesPeople =
    touched(base.separatePlans, edits.separatePlans).length > 0 ||
    touched(base.transport, edits.transport).length > 0 ||
    touched(base.dayIdeas, edits.dayIdeas).some(ideaPeople) ||
    touched(base.stays, edits.stays).some((stay) => !stay.travelerIds && stay.bookings.length);
  if (roster && namesPeople) return true;
  return touched(timedPlans(base), timedPlans(edits)).some(
    (visit) =>
      (roster && visit.bookings.length > 0) ||
      periods.some((separatePlans) => timeOverlaps(visit.time, separatePlans.time)),
  );
}

export function peopleConflict({ base, next, latest }: Edits) {
  const grouped = [base, next, latest].some(
    (t) => t.transport.length || t.separatePlans.length || t.stays.length || t.dayIdeas.some(ideaPeople),
  );
  return grouped && (regroups(base, next, latest) || regroups(base, latest, next));
}

export function clockConflict({ base, next, latest }: Edits) {
  const added = (key: Collection) =>
    latest[key].some((row) => !base[key].some((previous) => previous.id === row.id));
  return (
    base.timeZone !== latest.timeZone ||
    (base.timeZone !== next.timeZone &&
      (onCalendar.some(added) ||
        (stable(travelClock(base)) !== stable(travelClock(next)) && timesDiffer(base, latest))))
  );
}

/** Moving a parent activity moves the visits inside it, and removing it also concerns its possible stops. */
function insideParent(trip: Trip, id: string, stops: boolean) {
  const visits: RecordRow[] = trip.visits.filter((visit) => visit.parentId === id);
  const ideas = trip.dayIdeas.filter(
    ({ placement }) => placement.kind === "parent" && placement.parentId === id,
  );
  return stable(sortById([...visits, ...(stops ? ideas : [])]).map((row) => [row.id, row.revision]));
}

export function parentConflict({ base, next, latest }: Edits) {
  return base.visits.some((parent) => {
    if (!parent.holds) return false;
    const now = next.visits.find((visit) => visit.id === parent.id);
    if (now?.holds && now.time.start.instant === parent.time.start.instant) return false;
    const gone = !now?.holds;
    return insideParent(base, parent.id, gone) !== insideParent(latest, parent.id, gone);
  });
}

export function newOverlap({ base, next, latest }: Edits, merged: Trip) {
  if (!timesDiffer(base, latest) || !timesDiffer(base, next)) return false;
  const moved = new Set(touched(timedPlans(base), timedPlans(next)).map((plan) => plan.id));
  const known = new Map(
    agendaItems(next)
      .filter(isTimed)
      .map((item) => [item.id, item.conflictIds]),
  );
  return agendaItems(merged)
    .filter(isTimed)
    .some((item) => moved.has(item.id) && item.conflictIds.some((id) => !known.get(item.id)?.includes(id)));
}
