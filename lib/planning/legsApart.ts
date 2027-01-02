import {
  hasSeat,
  type Leg,
  type LegId,
  legDays,
  modeOf,
  passengers,
  sameName,
  samePeople,
  type TimeRange,
  timeOverlaps,
  type TravelerId,
  type Trip,
} from "../model";
import { firstOf, lastOf } from "../sure";

const DAY = 24 * 60 * 60_000;

type Stretch = { legs: Leg[]; people: TravelerId[] };
export type LegsApart = { ids: Set<LegId>; groups: TravelerId[][]; time?: TimeRange };

const sharesTime = (trip: Trip, a: Leg, b: Leg) =>
  [a, b].every((leg) => hasSeat(modeOf(trip, leg).type)) &&
  !!a.time &&
  !!b.time &&
  timeOverlaps(a.time, b.time);

function sameLanding(trip: Trip, a: Leg, b: Leg) {
  if ([a, b].some((leg) => modeOf(trip, leg).type !== "Flight")) return false;
  const [one, other] = [legDays(a), legDays(b)];
  if (one.arrivalDate !== other.arrivalDate) return false;
  if (sameName(a.route.to, b.route.to)) return true;
  const zone = one.arrivalZone;
  return zone === other.arrivalZone && zone !== one.departureZone && zone !== other.departureZone;
}

export const differs = (trip: Trip, a: Leg[], b: Leg[]) =>
  a.some((leg) => b.some((other) => sharesTime(trip, leg, other))) || sameLanding(trip, lastOf(a), lastOf(b));

export function connects(a: Leg, b: Leg) {
  if (!a.time || !b.time || !sameName(a.route.to, b.route.from)) return false;
  const wait = Date.parse(b.time.start.instant) - Date.parse(a.time.end.instant);
  return wait >= 0 && wait < DAY;
}

function stretchesOf(trip: Trip): Stretch[] {
  return trip.transport.flatMap(({ legs }) => {
    const stretches: Stretch[] = [];
    for (const leg of legs) {
      const people = passengers(trip, leg);
      const last = stretches.at(-1);
      if (last && samePeople(last.people, people)) last.legs.push(leg);
      else stretches.push({ legs: [leg], people });
    }
    return stretches;
  });
}

function reached<T>(start: T, all: T[], linked: (a: T, b: T) => boolean) {
  const found = new Set([start]);
  for (const one of found) for (const other of all) if (linked(one, other)) found.add(other);
  return found;
}

function hoursOf(stretches: Stretch[]): TimeRange | undefined {
  const times = stretches.flatMap(({ legs }) => legs.flatMap(({ time }) => time ?? []));
  if (stretches.some(({ legs }) => legs.some(({ time }) => !time))) return;
  const at = ({ instant }: TimeRange["start"]) => Date.parse(instant);
  return {
    start: times.map(({ start }) => start).reduce((a, b) => (at(b) < at(a) ? b : a)),
    end: times.map(({ end }) => end).reduce((a, b) => (at(b) > at(a) ? b : a)),
  };
}

function groupsOf(stretches: Stretch[]) {
  const groups: TravelerId[][] = [];
  for (const { people } of stretches) {
    const known = groups.findIndex((group) => group.some((id) => people.includes(id)));
    const group = groups[known];
    if (group) groups[known] = [...new Set([...group, ...people])];
    else groups.push(people);
  }
  return groups.sort((a, b) => b.length - a.length);
}

export function legsApart(trip: Trip): LegsApart[] {
  const stretches = stretchesOf(trip).filter(({ people }) => people.length < trip.travelers.length);
  const apart = (a: Stretch, b: Stretch) =>
    !a.people.some((id) => b.people.includes(id)) && differs(trip, a.legs, b.legs);
  const connected = (a: Stretch, b: Stretch) =>
    samePeople(a.people, b.people) &&
    (connects(lastOf(a.legs), firstOf(b.legs)) || connects(lastOf(b.legs), firstOf(a.legs)));
  const left = new Set(stretches);
  return stretches.flatMap((start) => {
    if (!left.has(start) || !stretches.some((other) => apart(start, other))) return [];
    const found = [...reached(start, stretches, (a, b) => apart(a, b) || connected(a, b))];
    for (const one of found) left.delete(one);
    return {
      ids: new Set(found.flatMap(({ legs }) => legs.map(({ id }) => id))),
      groups: groupsOf(found),
      time: hoursOf(found),
    };
  });
}
