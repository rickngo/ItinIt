/** Hotel stays and nights without one. */
import { datesOf } from "../accommodation";
import {
  type HotelStay,
  newRow,
  type NightOverride,
  type SavedActivity,
  type Trip,
  validateTrip,
} from "../model";

// Keep an existing confirmation anchored to the original dates across all moves.
export function preserveReservations(before: HotelStay, after: HotelStay) {
  for (const booking of after.bookings) {
    const old = before.bookings.find((b) => b.activityId === booking.activityId);
    booking.reserved = old?.reserved ?? datesOf(old ? before : after);
  }
}

export function saveStay(trip: Trip, stay: HotelStay, additions: SavedActivity[] = []) {
  const next = structuredClone(trip);
  const row = structuredClone(stay);
  const original = next.stays.find((s) => s.id === row.id);
  preserveReservations(original ?? row, row);
  if (original) next.stays[next.stays.indexOf(original)] = row;
  else next.stays.push(row);
  for (const property of additions) {
    if (!property.name.trim()) throw Error("Enter the property name or select a saved place.");
    next.activities.push({ ...property, name: property.name.trim() });
  }
  validateTrip(next);
  return next;
}

export function changeNight(
  trip: Trip,
  day: string,
  travelerId?: string,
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
