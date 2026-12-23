/** Keeping plans at the right local time when the trip's zone or transport changes. */
import {
  bookingZoneKept,
  clockFields,
  fixedByBooking,
  inZone,
  localEndpoint,
  makeRange,
  shiftRange,
  type TimeRange,
  transportLeg,
  travelClock,
  type Trip,
  validateTrip,
  zoneAtInstant,
  zoneForClock,
} from "../model";
import { stable } from "./records";

export const tripDetailKeys = ["title", "destination", "startDate", "endDate", "timeZone"] as const;

type TripDetails = Pick<Trip, (typeof tripDetailKeys)[number]>;

export function updateTripDetails(trip: Trip, details: TripDetails): Trip {
  const next = structuredClone(trip);
  for (const key of tripDetailKeys) next[key] = details[key];
  if (trip.timeZone !== next.timeZone) {
    settleAssumedZones(next);
    applyTravelClock(next);
  }
  validateTrip(next);
  return next;
}

/** Plans keep their day and hours. Transport and bookings with a zone of their own keep their moment. */
function applyTravelClock(trip: Trip) {
  const clock = travelClock(trip);
  for (const record of [...trip.visits, ...trip.blocks, ...trip.splits]) {
    const previous = record.time;
    const visit = "bookings" in record ? record : undefined;
    const transport = !!visit && Boolean(visit.route || visit.flightTime);
    if (transport || (visit && fixedByBooking(visit))) {
      const zone = previous.start.localZone ?? zoneAtInstant(clock, previous.start.instant);
      record.time = {
        ...previous,
        start: { ...previous.start, zone },
        end: transport ? previous.end : { ...previous.end, zone },
        displayDay: zone === previous.start.zone ? previous.displayDay : undefined,
      };
      continue;
    }
    const { date, time } = clockFields(previous);
    const zone = zoneForClock(clock, date, time);
    if (visit)
      for (const booking of visit.bookings) {
        if (!booking.ticketTime) continue;
        if (bookingZoneKept(visit, booking)) booking.zoneChosen = true;
        else booking.ticketTime = inZone(booking.ticketTime, zone);
      }
    record.time = inZone(previous, zone);
  }
}

/** Transport entered without a place or a zone follows the parts beside it, or its passengers' clock. */
function settleAssumedZones(trip: Trip) {
  for (const { legs } of trip.journeys)
    for (const [i, link] of legs.entries()) {
      if (!link.zoneAssumed) continue;
      const leg = transportLeg(trip, link);
      const before = i ? transportLeg(trip, legs[i - 1]!) : undefined;
      const next = legs.slice(i + 1).find((l) => !l.zoneAssumed);
      const after = next && transportLeg(trip, next);
      const { date, time } = leg.departure ? localEndpoint(leg.departure) : { date: leg.date, time: "12:00" };
      const zone =
        before?.arrival?.zone ??
        before?.pending?.arrivalZone ??
        after?.departure?.zone ??
        after?.pending?.departureZone ??
        zoneForClock(travelClock(trip, link.travelerIds?.[0]), date, time);
      if (link.pending) {
        link.pending.departureZone = link.pending.arrivalZone = zone;
        continue;
      }
      const visit = trip.visits.find((v) => v.id === link.id)!;
      if (zone === leg.departure!.zone) continue;
      for (const booking of visit.bookings)
        if (booking.ticketTime) booking.ticketTime = inZone(booking.ticketTime, zone);
      const moved = inZone(visit.time, zone);
      visit.time = { ...moved, start: { ...moved.start, localZone: zone } };
    }
}

export function finishTravelEdit(before: Trip, next: Trip) {
  settleAssumedZones(next);
  if (stable(travelClock(before)) !== stable(travelClock(next))) applyTravelClock(next);
  return next;
}

export function moveRange(range: TimeRange, day: string, time: string, zone: string): TimeRange {
  const target = makeRange(day, time, null, zone);
  const shifted = shiftRange(range, Date.parse(target.start.instant) - Date.parse(range.start.instant));
  shifted.start.zone = zone;
  if (!range.start.localZone && range.start.zone === range.end.zone) shifted.end.zone = zone;
  shifted.displayDay = target.displayDay;
  return shifted;
}
