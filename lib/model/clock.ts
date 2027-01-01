import { byId } from "./trip";
import { addDays } from "./dates";
import { modeOf, timedLegs } from "./transport";
import type { TravelerId } from "./ids";
import type { Leg, TimedVisit, TimeRange, Trip } from "./schema";
import {
  arrivesEarlier,
  clockFields,
  differentTicketTime,
  instantAt,
  instantOf,
  localEndpoint,
} from "./time";
import { sure } from "../sure";

export type ZoneChange = {
  leg: string;
  instant: string;
  zone: string;
  from: string;
  flight: boolean;
  timed: boolean;
  departs?: true;
  leaves?: string;
};

export type TravelClock = { first: string; changes: ZoneChange[] };

type Ride = Pick<ZoneChange, "leg" | "from" | "zone" | "flight"> & {
  counts: boolean;
  assumed: boolean;
} & ({ departure: string; arrival: string } | { date?: string; arrivalDate: string });

type Departure = { leg: string; zone: string; date: string; timed: boolean; instant: string };

function rideOf(trip: Trip, link: Leg, counts: boolean): Ride {
  const { id } = link;
  const flight = modeOf(trip, link).type === "Flight";
  const ride = { leg: id, counts, assumed: !!link.zoneAssumed, flight };
  if (link.time) {
    const { start, end } = link.time;
    return { ...ride, from: start.zone, zone: end.zone, departure: start.instant, arrival: end.instant };
  }
  const { date, arrivalDate, departureZone, arrivalZone } = link.pending;
  return { ...ride, from: departureZone, zone: arrivalZone, date, arrivalDate };
}

const dayStart = (date: string, zone: string) => instantAt(date, "00:00", zone);

function departureOf(ride: Ride): Departure[] {
  const { leg, from: zone, counts, assumed } = ride;
  if (!counts || assumed) return [];
  if ("departure" in ride) {
    const instant = ride.departure;
    return [{ leg, zone, timed: true, instant, date: localEndpoint({ instant, zone }).date }];
  }
  const { date } = ride;
  return date ? [{ leg, zone, timed: false, instant: dayStart(date, zone), date }] : [];
}

const byInstant = (a: { instant: string }, b: { instant: string }) =>
  Date.parse(a.instant) - Date.parse(b.instant);

function clockOf(rides: Ride[][], timeZone: string): TravelClock {
  const changes: ZoneChange[] = [];
  for (const legs of rides) {
    let earliest = -Infinity;
    for (const ride of legs) {
      const { leg, from, zone, flight, counts } = ride;
      const timed = "arrival" in ride;
      const reached = timed ? ride.arrival : dayStart(ride.arrivalDate, zone);
      earliest = Math.max(earliest, Date.parse(reached));
      if (!counts || (!flight && from === zone)) continue;
      const leaves = timed ? { leaves: ride.departure } : {};
      changes.push({ leg, instant: instantOf(earliest), zone, from, flight, timed, ...leaves });
    }
  }
  changes.sort(byInstant);
  const clock = { first: changes[0]?.from ?? timeZone, changes };
  const departures = rides.flat().flatMap(departureOf).sort(byInstant);
  for (const departure of departures) placeDeparture(clock, departure);
  return clock;
}

/** Transport that leaves from another zone than the itinerary is in shows that transport to that zone is missing. */
function placeDeparture(clock: TravelClock, { leg, zone, date, timed, instant }: Departure) {
  const from = zoneAtInstant(clock, instant);
  if (from === zone) return;
  const today = clock.changes.filter((c) => localEndpoint(c).date === date);
  // Without a time, either one could come first.
  const unordered = timed ? today.filter((c) => !c.timed && !c.departs) : today;
  if (unordered.some((c) => c.zone === zone || zoneBefore(clock, c) === zone)) return;
  const movedToday = today.some((c) => Date.parse(c.instant) <= Date.parse(instant));
  const since = instantOf(Date.parse(movedToday ? instant : dayStart(date, zone)));
  clock.changes.push({ leg, instant: since, zone, from, flight: false, timed: false, departs: true });
  clock.changes.sort(byInstant);
}

export function travelClock(trip: Trip, person?: TravelerId, without?: ReadonlySet<string>): TravelClock {
  const counts = ({ id, travelerIds }: Leg) =>
    !without?.has(id) && (!travelerIds || (!!person && travelerIds.includes(person)));
  const read = (legs: Leg[]) => legs.map((link) => rideOf(trip, link, counts(link)));
  return clockOf(
    trip.transport.map((j) => read(j.legs)),
    trip.timeZone,
  );
}

export type SharedLeg = {
  id: string;
  counts: boolean;
  assumed?: boolean;
  pending?: Pick<Ride, "from" | "zone" | "flight"> & { date?: string; arrivalDate: string };
};

export function sharedClock(trip: Trip, transport: SharedLeg[][]): TravelClock {
  const shown = byId(timedLegs(trip));
  const read = ({ id, counts, assumed, pending }: SharedLeg): Ride[] => {
    if (pending) return [{ leg: id, counts, assumed: !!assumed, ...pending }];
    const leg = shown.get(id);
    return leg ? [rideOf(trip, { ...leg, zoneAssumed: assumed || undefined }, counts)] : [];
  };
  return clockOf(
    transport.map((legs) => legs.flatMap(read)),
    trip.timeZone,
  );
}

export function zoneAtInstant({ first, changes }: TravelClock, instant: string) {
  return changes.findLast((c) => Date.parse(c.instant) <= Date.parse(instant))?.zone ?? first;
}

export const landsEarlier = (change: ZoneChange): change is ZoneChange & { leaves: string } =>
  !!change.leaves && arrivesEarlier({ instant: change.leaves, zone: change.from }, change);

/** A time that comes twice, before a flight and again after it lands, is the first one unless `chosen` says so. */
export function zoneForClock(
  { first, changes }: TravelClock,
  date: string,
  time: string,
  chosen?: string,
): string {
  for (let i = changes.length - 1; i >= 0; i--) {
    const change = sure(changes[i]);
    const { zone, instant } = change;
    if (Date.parse(instantAt(date, time, zone)) < Date.parse(instant)) continue;
    if (chosen === zone || !landsEarlier(change)) return zone;
    const before = zoneForClock({ first, changes: changes.slice(0, i) }, date, time, chosen);
    return Date.parse(instantAt(date, time, before)) < Date.parse(change.leaves) ? before : zone;
  }
  return first;
}

/** The zone a plan was put in, when its time comes twice and the later one was chosen. */
const chosenZone = (clock: TravelClock, { date, time }: { date: string; time: string }, zone: string) =>
  zoneForClock(clock, date, time) === zone ? undefined : zone;

export function zoneBefore(clock: TravelClock, change: ZoneChange) {
  return clock.changes[clock.changes.indexOf(change) - 1]?.zone ?? clock.first;
}

export function clockChanges(clock: TravelClock) {
  return clock.changes.filter(
    (change) => change.flight || clocksDiffer(change.instant, zoneBefore(clock, change), change.zone),
  );
}

export class SkippedHourError extends Error {}

export function inZone(range: TimeRange, zone: string): TimeRange {
  if (range.start.zone === zone && range.end.zone === zone) return range;
  const { date, time, endTime } = clockFields(range);
  const { displayDay } = range;
  const moved = {
    start: { instant: instantAt(date, time, zone), zone },
    end: { instant: instantAt(date, endTime, zone), zone },
    ...(displayDay ? { displayDay } : {}),
  };
  const local = clockFields(moved);
  if (local.date !== date || local.time !== time || local.endTime !== endTime)
    throw new SkippedHourError(
      `A scheduled time on ${date} does not exist in ${zone}. Adjust that item before changing the itinerary clock.`,
    );
  return moved;
}

export function clocksDiffer(instant: string, a: string, b: string) {
  if (a === b) return false;
  const one = localEndpoint({ instant, zone: a });
  const other = localEndpoint({ instant, zone: b });
  return one.date !== other.date || one.time !== other.time;
}

export function bookingZoneKept(
  visit: TimedVisit,
  { zoneChosen, ticketTime }: TimedVisit["bookings"][number],
) {
  return !!ticketTime && (!!zoneChosen || ticketTime.start.zone !== visit.time.start.zone);
}

export function fixedByBooking(visit: TimedVisit) {
  return visit.bookings.some(
    (b) => bookingZoneKept(visit, b) && !differentTicketTime(sure(b.ticketTime), visit.time),
  );
}

/** Where transport stands on the calendar, which stays in the zone it leaves from until it arrives. */
export function calendarTime(clock: TravelClock, time: TimeRange): TimeRange {
  const zone = zoneAtInstant(clock, time.start.instant);
  const { displayDay, end } = time;
  const start = { instant: time.start.instant, zone };
  const nightBefore = displayDay && displayDay === addDays(localEndpoint(start).date, -1);
  return { start, end, ...(nightBefore ? { displayDay } : {}) };
}

export function applyTravelClock(trip: Trip, clock = travelClock(trip), before = clock) {
  for (const record of [...trip.visits, ...trip.separatePlans]) {
    const previous = record.time;
    const visit = "bookings" in record ? record : undefined;
    if (visit && fixedByBooking(visit)) {
      const zone = zoneAtInstant(clock, previous.start.instant);
      record.time = {
        ...previous,
        start: { ...previous.start, zone },
        end: { ...previous.end, zone },
        displayDay: zone === previous.start.zone ? previous.displayDay : undefined,
      };
      continue;
    }
    const { date, time } = clockFields(previous);
    const zone = zoneForClock(clock, date, time, chosenZone(before, { date, time }, previous.start.zone));
    if (visit)
      for (const booking of visit.bookings) {
        if (!booking.ticketTime) continue;
        if (bookingZoneKept(visit, booking)) booking.zoneChosen = true;
        else booking.ticketTime = inZone(booking.ticketTime, zone);
      }
    record.time = inZone(previous, zone);
  }
}
