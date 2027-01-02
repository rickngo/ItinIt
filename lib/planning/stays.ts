import { datesOf } from "../stays";
import {
  type TravelerId,
  type Stay,
  newRow,
  type NightOverride,
  type ActivityDraft,
  type Trip,
} from "../model";
import { changing } from "./changing";
import { activityFields } from "./records";

export function preserveReservations(before: Stay, after: Stay) {
  for (const booking of after.bookings) {
    const old = before.bookings.find((b) => b.activityId === booking.activityId);
    booking.reserved = old?.reserved ?? datesOf(old ? before : after);
  }
}

export function putStay(next: Trip, stay: Stay, additions: ActivityDraft[] = []) {
  const row = structuredClone(stay);
  const index = next.stays.findIndex((s) => s.id === row.id);
  preserveReservations(next.stays[index] ?? row, row);
  if (index < 0) next.stays.push(row);
  else next.stays[index] = row;
  for (const placeToStay of additions) {
    if (!placeToStay.title.trim()) throw Error("Enter a place to stay or choose a saved one.");
    next.activities.push({ ...newRow(next, placeToStay.id), ...activityFields(next, placeToStay) });
  }
}

export const saveStay = (trip: Trip, stay: Stay, additions: ActivityDraft[] = []) =>
  changing(trip, (next) => putStay(next, stay, additions));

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
  return changing(trip, (next) => {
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
  });
}
