import {
  addDays,
  clockFields,
  daysBetween,
  inZone,
  localEndpoint,
  makeRange,
  shiftRange,
  sameClock,
  type TimeRange,
  travelClock,
  type TravelClock,
  type Trip,
  validateTrip,
  zoneAtInstant,
  zoneForClock,
} from "../model";
import { onTravelClock } from "./travelClock";

export const tripDetailKeys = ["title", "destination", "startDate", "endDate", "timeZone"] as const;

type TripDetails = Pick<Trip, (typeof tripDetailKeys)[number]>;

export function updateTripDetails(trip: Trip, details: TripDetails): Trip {
  const next = { ...trip };
  for (const key of tripDetailKeys) next[key] = details[key];
  const settled = trip.timeZone === next.timeZone ? next : finishTravelEdit(trip, next);
  validateTrip(settled);
  return settled;
}

function settleAssumedZones(trip: Trip) {
  for (const { legs } of trip.transport)
    for (const [i, link] of legs.entries()) {
      if (!link.zoneAssumed) continue;
      const before = legs[i - 1];
      const after = legs.slice(i + 1).find((l) => !l.zoneAssumed);
      const { date, time } = link.time
        ? localEndpoint(link.time.start)
        : { date: link.pending.date, time: "12:00" };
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

export function finishTravelEdit(before: Trip, edited: Trip): Trip {
  const next = structuredClone(edited);
  settleAssumedZones(next);
  const [old, clock] = [travelClock(before), travelClock(next)];
  return sameClock(old, clock) ? next : onTravelClock(next, clock, old);
}

export function moveAlong(
  range: TimeRange,
  { before, after, clock }: { before: TimeRange; after: TimeRange; clock: TravelClock },
): TimeRange {
  const delta = Date.parse(after.start.instant) - Date.parse(before.start.instant);
  const { start, end } = shiftRange(range, delta);
  const zone = zoneAtInstant(clock, start.instant);
  const moved = { start: { ...start, zone }, end: { ...end, zone } };
  const days = daysBetween(clockFields(before).date, clockFields(after).date);
  const displayDay = range.displayDay && addDays(range.displayDay, days);
  const nightBefore = displayDay === addDays(localEndpoint(moved.start).date, -1);
  return nightBefore ? { ...moved, displayDay } : moved;
}

export function moveRange(range: TimeRange, day: string, time: string, zone: string): TimeRange {
  const target = makeRange(day, time, null, zone);
  const shifted = shiftRange(range, Date.parse(target.start.instant) - Date.parse(range.start.instant));
  shifted.start.zone = zone;
  if (range.start.zone === range.end.zone) shifted.end.zone = zone;
  shifted.displayDay = target.displayDay;
  return shifted;
}
