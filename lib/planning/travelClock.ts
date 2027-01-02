import {
  bookingZoneKept,
  clockFields,
  crossesZones,
  fixedByBooking,
  inZone,
  type SeparatePlans,
  type TimedVisit,
  type TimeRange,
  type TravelClock,
  travelClock,
  type Trip,
  zoneAtInstant,
  zoneForClock,
} from "../model";

type Clocks = { before: TravelClock; after: TravelClock };
type Booking = TimedVisit["bookings"][number];

function follows(clock: TravelClock, range: TimeRange) {
  const { date, time } = clockFields(range);
  return zoneForClock(clock, date, time) === range.start.zone;
}

function sameHours(range: TimeRange, { before, after }: Clocks) {
  const { date, time } = clockFields(range);
  const chosen = follows(before, range) ? undefined : range.start.zone;
  return inZone(range, zoneForClock(after, date, time, chosen));
}

function sameMoment({ start, end, displayDay }: TimeRange, { after }: Clocks): TimeRange {
  const zone = zoneAtInstant(after, start.instant);
  return {
    start: { ...start, zone },
    end: { ...end, zone },
    ...(zone === start.zone && displayDay && { displayDay }),
  };
}

function bookingOn(visit: TimedVisit, booking: Booking, clocks: Clocks): Booking {
  const { ticketTime, zoneChosen } = booking;
  if (!ticketTime) return booking;
  const kept = bookingZoneKept(visit, booking) && (zoneChosen || !follows(clocks.before, ticketTime));
  return kept ? { ...booking, zoneChosen: true } : { ...booking, ticketTime: sameHours(ticketTime, clocks) };
}

function visitOn(visit: TimedVisit, clocks: Clocks): TimedVisit {
  if (fixedByBooking(visit)) return { ...visit, time: sameMoment(visit.time, clocks) };
  return {
    ...visit,
    time: sameHours(visit.time, clocks),
    bookings: visit.bookings.map((booking) => bookingOn(visit, booking, clocks)),
  };
}

const plansOn = (separatePlans: SeparatePlans, clocks: Clocks): SeparatePlans =>
  crossesZones(separatePlans.time)
    ? separatePlans
    : { ...separatePlans, time: sameHours(separatePlans.time, clocks) };

export function onTravelClock(trip: Trip, after = travelClock(trip), before = after): Trip {
  const clocks = { before, after };
  return {
    ...trip,
    visits: trip.visits.map((visit) => visitOn(visit, clocks)),
    separatePlans: trip.separatePlans.map((separatePlans) => plansOn(separatePlans, clocks)),
  };
}
