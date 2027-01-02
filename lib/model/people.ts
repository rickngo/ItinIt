import { type TravelerAccess, travelerAccess, type WorkspaceIdentity } from "./access";
import { nameKey } from "./names";
import { type TravelerId } from "./ids";
import { type Leg, type DayIdea, type SeparatePlans, type Stay, type TimedVisit, type Trip } from "./schema";

export function itineraryNames(trip: Trip, labels: WorkspaceIdentity["labels"] = []) {
  const names = new Map<string, string>();
  const used = new Set(
    trip.travelers.filter((t) => !labels.some((l) => l.id === t.id)).map((t) => nameKey(t.name)),
  );
  for (const t of trip.travelers) {
    const person = labels.find((l) => l.id === t.id);
    if (!person) continue;
    const key = nameKey(person.name);
    const duplicate = used.has(key) || labels.some((l) => l.id !== t.id && nameKey(l.name) === key);
    const base = duplicate && person.initial ? person.name + " " + person.initial + "." : person.name;
    let name = base;
    for (let n = 2; used.has(nameKey(name)); n++) name = base + " " + n;
    names.set(t.id, name);
    used.add(nameKey(name));
  }
  return names;
}

export function groupAt(trip: Trip, person: TravelerId | undefined, instant: string) {
  const at = Date.parse(instant);
  const plans = trip.separatePlans.find(
    ({ time }) => Date.parse(time.start.instant) <= at && at < Date.parse(time.end.instant),
  );
  return person && plans && pathFor(plans, person)?.travelerIds;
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

export function pathFor(separatePlans: SeparatePlans, travelerId?: TravelerId) {
  return separatePlans.paths.find((p) => !!travelerId && p.travelerIds.includes(travelerId));
}

export function visitPath(trip: Trip, { pathId }: Pick<TimedVisit, "pathId">) {
  return pathId ? trip.separatePlans.flatMap((s) => s.paths).find((p) => p.id === pathId) : undefined;
}

const everyone = (trip: Trip) => trip.travelers.map((t) => t.id);

export const someOf = (trip: Trip, ids: TravelerId[] = []) =>
  ids.length && ids.length < trip.travelers.length ? ids : undefined;

export const guests = (trip: Trip, stay: Stay) => stay.travelerIds ?? everyone(trip);

export const ideaPeople = ({ placement }: DayIdea) =>
  placement.kind === "day" ? placement.travelerIds : undefined;

export const passengers = (trip: Trip, leg: Leg) => leg.travelerIds ?? everyone(trip);

export function attendees(trip: Trip, visit: TimedVisit, path = visitPath(trip, visit)) {
  if (!path) return everyone(trip);
  const { include = [], exclude = [] } = visit.attendance ?? {};
  return [...new Set([...path.travelerIds.filter((id) => !exclude.includes(id)), ...include])];
}

export function samePeople(a: string[], b: string[]) {
  return a.length === b.length && a.every((id) => b.includes(id));
}

export function travelerNames(trip: Trip, ids: string[], self?: TravelerId, labels?: Map<string, string>) {
  return ids
    .map((id) => (id === self ? "You" : (labels?.get(id) ?? trip.travelers.find((t) => t.id === id)?.name)))
    .filter(Boolean)
    .join(", ");
}
