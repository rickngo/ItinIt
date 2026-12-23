/** Which time zone the calendar is in, and when transport changes it. */
import { transportLeg } from "./journeys";
import type { JourneyLeg, TimedVisit, TimeRange, Trip } from "./schema";
import { clockFields, differentTicketTime, instantAt, localEndpoint } from "./time";

/** The moment a leg brings its passengers into another time zone. */
export type ZoneChange = {
  leg: string;
  instant: string;
  zone: string;
  /** Where the leg leaves from. */
  from: string;
  flight: boolean;
  /** An untimed leg counts from the start of its arrival day. */
  timed: boolean;
};

export type TravelClock = { first: string; changes: ZoneChange[] };

/** Where a leg arrives. Without times it only knows the day. */
type Arrival = Pick<ZoneChange, "leg" | "from" | "zone" | "flight"> & {
  /** Whether the traveler is on it. */
  counts: boolean;
} & ({ instant: string } | { arrivalDate: string });

function arrivalOf(trip: Trip, link: JourneyLeg, counts: boolean): Arrival {
  const { id, mode, pending, departure, arrival } = transportLeg(trip, link);
  const flight = mode.subcategory === "Flight";
  if (!pending)
    return { leg: id, counts, flight, from: departure!.zone, zone: arrival!.zone, instant: arrival!.instant };
  const { arrivalDate, departureZone, arrivalZone } = pending;
  return { leg: id, counts, flight, from: departureZone, zone: arrivalZone, arrivalDate };
}

/** The clock that these journeys give, each a list of legs in order. */
function clockOf(journeys: Arrival[][], timeZone: string): TravelClock {
  const changes: ZoneChange[] = [];
  for (const journey of journeys) {
    let earliest = -Infinity;
    for (const arrival of journey) {
      const { leg, from, zone, flight, counts } = arrival;
      const timed = "instant" in arrival;
      const reached = timed ? arrival.instant : instantAt(arrival.arrivalDate, "00:00", zone);
      earliest = Math.max(earliest, Date.parse(reached));
      if (!counts || (!flight && from === zone)) continue;
      changes.push({ leg, instant: new Date(earliest).toISOString(), zone, from, flight, timed });
    }
  }
  changes.sort((a, b) => Date.parse(a.instant) - Date.parse(b.instant));
  return { first: changes[0]?.from ?? timeZone, changes };
}

/** Transport saved before journeys existed. Everyone is on it. */
function standalone(trip: Trip, linked: { id: string }[]) {
  const known = new Set(linked.map((l) => l.id));
  return trip.visits.filter((v) => v.route && v.plan.kind === "activity" && !known.has(v.id));
}

/**
 * The clock of one traveler, or the one that every traveler shares. Only transport
 * changes it. Before the first change it shows the time where that leg leaves from.
 */
export function travelClock(trip: Trip, person?: string, without?: ReadonlySet<string>): TravelClock {
  const counts = ({ id, travelerIds }: JourneyLeg) =>
    !without?.has(id) && (!travelerIds || (!!person && travelerIds.includes(person)));
  const read = (legs: JourneyLeg[]) => legs.map((link) => arrivalOf(trip, link, counts(link)));
  const linked = trip.journeys.flatMap((j) => j.legs);
  return clockOf(
    [...trip.journeys.map((j) => read(j.legs)), ...standalone(trip, linked).map((v) => read([{ id: v.id }]))],
    trip.timeZone,
  );
}

/** What a view link says about transport: whether the owner is on it, and when it has no times. */
export type SharedLeg = {
  id: string;
  counts: boolean;
  pending?: Pick<Arrival, "from" | "zone" | "flight"> & { arrivalDate: string };
};

/** The owner's clock on a view link, which has no travelers. */
export function sharedClock(trip: Trip, journeys: SharedLeg[][]): TravelClock {
  const shown = new Set(trip.visits.map((v) => v.id));
  const read = ({ id, counts, pending }: SharedLeg): Arrival[] => {
    if (pending) return [{ leg: id, counts, ...pending }];
    return shown.has(id) ? [arrivalOf(trip, { id }, counts)] : [];
  };
  return clockOf(
    [
      ...journeys.map((legs) => legs.flatMap(read)),
      ...standalone(trip, journeys.flat()).map((v) => [arrivalOf(trip, { id: v.id }, true)]),
    ],
    trip.timeZone,
  );
}

export function zoneAtInstant({ first, changes }: TravelClock, instant: string) {
  return changes.findLast((c) => Date.parse(c.instant) <= Date.parse(instant))?.zone ?? first;
}

export function zoneForClock({ first, changes }: TravelClock, date: string, time: string) {
  // On a repeated local date, the most recent applicable arrival owns the clock.
  for (let i = changes.length - 1; i >= 0; i--) {
    const { zone, instant } = changes[i]!;
    if (Date.parse(instantAt(date, time, zone)) >= Date.parse(instant)) return zone;
  }
  return first;
}

/** The zone before a change. */
export function zoneBefore(clock: TravelClock, change: ZoneChange) {
  return clock.changes[clock.changes.indexOf(change) - 1]?.zone ?? clock.first;
}

/** The changes worth showing: every landing, and other arrivals where the time is different. */
export function clockChanges(clock: TravelClock) {
  return clock.changes.filter(
    (change) => change.flight || clocksDiffer(change.instant, zoneBefore(clock, change), change.zone),
  );
}

/** The same day and hours on another zone's clock. */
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
    throw Error(
      `A scheduled time on ${date} does not exist in ${zone}. Adjust that item before changing the itinerary clock.`,
    );
  return moved;
}

/** Whether two zones show different times at one moment. */
export function clocksDiffer(instant: string, a: string, b: string) {
  if (a === b) return false;
  const [one, other] = [a, b].map((zone) => localEndpoint({ instant, zone }));
  return one!.date !== other!.date || one!.time !== other!.time;
}

/** Whether a reservation holds on to its own zone. In earlier trips only a different zone tells. */
export function bookingZoneKept(
  visit: TimedVisit,
  { zoneChosen, ticketTime }: TimedVisit["bookings"][number],
) {
  return !!ticketTime && (!!zoneChosen || ticketTime.start.zone !== visit.time.start.zone);
}

/** A visit planned for exactly when it is booked, in a zone of the booking's own. It keeps its moment. */
export function fixedByBooking(visit: TimedVisit) {
  return visit.bookings.some(
    (b) => bookingZoneKept(visit, b) && !differentTicketTime(b.ticketTime!, visit.time),
  );
}
