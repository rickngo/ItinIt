/** Keeping plans at the right local time when the trip's zone or a flight changes. */
import {
  type TimeRange,
  type Trip,
  clockFields,
  flightLandings,
  makeRange,
  shiftRange,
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
  if (trip.timeZone !== next.timeZone) applyTravelClocks(next);
  validateTrip(next);
  return next;
}

function applyTravelClocks(trip: Trip, changedFlights = false) {
  const landings = flightLandings(trip);
  for (const record of [...trip.visits, ...trip.blocks, ...trip.splits]) {
    const previous = record.time;
    const flight = landings.includes(previous.end) || ("flightTime" in record && !!record.flightTime);
    const localTransport = Boolean(previous.start.localZone);
    const fixed =
      flight ||
      localTransport ||
      ("bookings" in record &&
        record.bookings.length > 0 &&
        (changedFlights || landings.length > 0 || record.bookings.some((b) => b.ticketTime)));
    if (fixed) {
      const zone = localTransport
        ? previous.start.localZone!
        : zoneAtInstant(trip.timeZone, landings, previous.start.instant);
      if (!flight && "bookings" in record) {
        for (const booking of record.bookings) booking.ticketTime ??= structuredClone(previous);
      }
      record.time = {
        ...previous,
        start: { ...previous.start, zone },
        end: flight || localTransport ? previous.end : { ...previous.end, zone },
        displayDay: zone === previous.start.zone ? previous.displayDay : undefined,
      };
      continue;
    }
    const { date, time, endTime } = clockFields(previous);
    const zone = zoneForClock(trip, date, time, landings);
    if (zone === previous.start.zone) continue;
    const range = makeRange(date, time, endTime, zone);
    const local = clockFields(range);
    if (local.date !== date || local.time !== time || local.endTime !== endTime)
      throw Error(
        `A scheduled time on ${date} does not exist in ${zone}. Adjust that item before changing the itinerary clock.`,
      );
    record.time = range;
  }
}

export function finishTravelEdit(before: Trip, next: Trip) {
  if (stable(flightLandings(before)) !== stable(flightLandings(next))) applyTravelClocks(next, true);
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
