import { datesOf } from "../stays";
import {
  type TravelerId,
  type Stay,
  newRow,
  type NightOverride,
  type ActivityDraft,
  type Trip,
  validateTrip,
} from "../model";
import { activityFields } from "./records";

export function preserveReservations(before: Stay, after: Stay) {
  for (const booking of after.bookings) {
    const old = before.bookings.find((b) => b.activityId === booking.activityId);
    booking.reserved = old?.reserved ?? datesOf(old ? before : after);
  }
}

export function saveStay(trip: Trip, stay: Stay, additions: ActivityDraft[] = []) {
  const next = structuredClone(trip);
  const row = structuredClone(stay);
  const original = next.stays.find((s) => s.id === row.id);
  preserveReservations(original ?? row, row);
  if (original) next.stays[next.stays.indexOf(original)] = row;
  else next.stays.push(row);
  for (const placeToStay of additions) {
    if (!placeToStay.title.trim()) throw Error("Enter a place to stay or choose a saved one.");
    next.activities.push({ ...newRow(next, placeToStay.id), ...activityFields(next, placeToStay) });
  }
  validateTrip(next);
  return next;
}

/** Without people, the change is for everyone. */
export const changeNights = (
  trip: Trip,
  day: string,
  people: TravelerId[],
  status?: NightOverride["status"],
  reason?: string,
) =>
  (people.length ? people : [undefined]).reduce(
    (next, person) => changeNight(next, day, person, status, reason),
    trip,
  );

export function changeNight(
  trip: Trip,
  day: string,
  travelerId?: TravelerId,
  status?: NightOverride["status"],
  reason?: string,
) {
  const next = structuredClone(trip);
  const current = next.nightOverrides.find((n) => n.day === day && n.travelerId === travelerId);
  next.nightOverrides = next.nightOverrides.filter((n) => n !== current);
  if (status)
    next.nightOverrides.push({
      ...newRow(trip, current?.id),
      day,
      travelerId,
      status,
      reason: reason?.trim() || undefined,
    });
  validateTrip(next);
  return next;
}
