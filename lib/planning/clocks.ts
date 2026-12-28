import {
  applyTravelClock,
  inZone,
  localEndpoint,
  makeRange,
  shiftRange,
  type TimeRange,
  travelClock,
  type Trip,
  validateTrip,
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

function settleAssumedZones(trip: Trip) {
  for (const { legs } of trip.journeys)
    for (const [i, link] of legs.entries()) {
      if (!link.zoneAssumed) continue;
      const before = legs[i - 1];
      const after = legs.slice(i + 1).find((l) => !l.zoneAssumed);
      const { date, time } = link.time
        ? localEndpoint(link.time.start)
        : { date: link.pending!.date, time: "12:00" };
      const zone =
        before?.time?.end.zone ??
        before?.pending?.arrivalZone ??
        after?.time?.start.zone ??
        after?.pending?.departureZone ??
        zoneForClock(travelClock(trip, link.travelerIds?.[0]), date, time);
      if (link.pending) {
        link.pending.departureZone = link.pending.arrivalZone = zone;
      }
      if (!link.time || link.time.start.zone === zone) continue;
      if (link.booking?.ticketTime) link.booking.ticketTime = inZone(link.booking.ticketTime, zone);
      link.time = inZone(link.time, zone);
    }
}

export function finishTravelEdit(before: Trip, next: Trip) {
  settleAssumedZones(next);
  if (stable(travelClock(before)) !== stable(travelClock(next))) applyTravelClock(next);
}

export function moveRange(range: TimeRange, day: string, time: string, zone: string): TimeRange {
  const target = makeRange(day, time, null, zone);
  const shifted = shiftRange(range, Date.parse(target.start.instant) - Date.parse(range.start.instant));
  shifted.start.zone = zone;
  if (range.start.zone === range.end.zone) shifted.end.zone = zone;
  shifted.displayDay = target.displayDay;
  return shifted;
}
