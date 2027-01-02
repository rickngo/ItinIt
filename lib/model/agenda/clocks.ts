import { sameClock, type TravelClock, travelClock, zoneForClock } from "../clock";
import type { TravelerId } from "../ids";
import type { TimeRange, Trip } from "../schema";
import { clockFields, instantAt } from "../time";

export type Viewer = { person?: TravelerId; follows?: TravelerId; own?: TravelClock };

export type AgendaClocks = {
  viewed: TravelClock;
  personal: Map<TravelerId, TravelClock>;
  of: (person?: TravelerId) => TravelClock;
};

export function agendaClocks(trip: Trip, { person, follows, own }: Viewer): AgendaClocks {
  const shared = own ?? travelClock(trip);
  const people = new Set([...trip.travelers.map(({ id }) => id), ...(person ? [person] : [])]);
  const personal = new Map(
    [...people]
      .map((id) => [id, travelClock(trip, id)] as const)
      .filter(([, clock]) => !sameClock(clock, shared)),
  );
  const of = (id?: TravelerId) => (id && personal.get(id)) || shared;
  return { viewed: own ?? of(person ?? follows), personal, of };
}

export function zoneOn(clock: TravelClock, range: TimeRange) {
  const { date, time } = clockFields(range);
  return zoneForClock(clock, date, time, range.start.zone);
}

export function inHours(range: TimeRange, zone: string): TimeRange {
  if (range.start.zone === zone) return range;
  const { date, time, endTime } = clockFields(range);
  return {
    ...range,
    start: { instant: instantAt(date, time, zone), zone },
    end: { instant: instantAt(date, endTime, zone), zone },
  };
}

export function zoneOfMost(
  { person, follows }: Viewer,
  { personal }: AgendaClocks,
  people: TravelerId[],
  zoneFor: (person?: TravelerId) => string,
) {
  if (person) return zoneFor(person);
  if (!personal.size || !people.length) return zoneFor();
  if (follows && people.includes(follows)) return zoneFor(follows);
  const zones = people.map(zoneFor);
  const count = (zone: string) => zones.filter((other) => other === zone).length;
  return zones.reduce((best, zone) => (count(zone) > count(best) ? zone : best));
}
