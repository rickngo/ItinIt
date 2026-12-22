/** Who takes part in what, and how they are named. */
import {
  type Split,
  type TimedVisit,
  type TravelerAccess,
  type Trip,
  type WorkspaceIdentity,
  travelerAccess,
} from "./schema";

// Keep presentation out of the trip snapshot. Reserve guest names before
// adding initials, then distinguish identical initials and single names.
export function itineraryNames(trip: Trip, labels: WorkspaceIdentity["labels"] = []) {
  const names = new Map<string, string>();
  const used = new Set(
    trip.travelers.filter((t) => !labels.some((l) => l.id === t.id)).map((t) => t.name.toLowerCase()),
  );
  for (const t of trip.travelers) {
    const person = labels.find((l) => l.id === t.id);
    if (!person) continue;
    const key = person.name.toLowerCase();
    const duplicate = used.has(key) || labels.some((l) => l.id !== t.id && l.name.toLowerCase() === key);
    const base = duplicate && person.initial ? person.name + " " + person.initial + "." : person.name;
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = base + " " + n;
    names.set(t.id, name);
    used.add(name.toLowerCase());
  }
  return names;
}

export function validTravelerAccess(trip: Trip, value: unknown): value is TravelerAccess {
  const access = travelerAccess.safeParse(value).data;
  return (
    !!access &&
    new Set(access.linkedIds).size === access.linkedIds.length &&
    access.linkedIds.every((key) => trip.travelers.some((person) => person.id === key)) &&
    (!access.selfId || (access.linkedIds.includes(access.selfId) && !access.prompt))
  );
}

export function pathFor(split: Split, travelerId: string) {
  return split.paths.find((p) => p.travelerIds.includes(travelerId) || p.id === travelerId);
}

export function visitPath(trip: Trip, id: string) {
  return trip.splits.flatMap((s) => s.paths).find((p) => p.visitIds.includes(id));
}

export function passengers(trip: Trip, visitId: string) {
  for (const j of trip.journeys) {
    const leg = j.legs.find((l) => l.id === visitId);
    if (leg) return leg.travelerIds;
  }
}

export function attendees(trip: Trip, visit: TimedVisit, path = visitPath(trip, visit.id)) {
  if (!path) return passengers(trip, visit.id) ?? trip.travelers.map((t) => t.id);
  const { include = [], exclude = [] } = visit.attendance ?? {};
  return [...new Set([...path.travelerIds.filter((id) => !exclude.includes(id)), ...include])];
}

export function samePeople(a: string[], b: string[]) {
  return a.length === b.length && a.every((id) => b.includes(id));
}

export function travelerNames(trip: Trip, ids: string[], self?: string, labels?: Map<string, string>) {
  return ids
    .map((id) => (id === self ? "You" : (labels?.get(id) ?? trip.travelers.find((t) => t.id === id)?.name)))
    .filter(Boolean)
    .join(", ");
}
