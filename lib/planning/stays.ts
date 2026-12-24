/** Hotel stays and nights without one. */
import { datesOf } from "../accommodation";
import {
  type HotelStay,
  newRow,
  type NightOverride,
  type ItemDraft,
  type Trip,
  validateTrip,
} from "../model";
import { activityFields } from "./records";

// Keep an existing confirmation anchored to the original dates across all moves.
export function preserveReservations(before: HotelStay, after: HotelStay) {
  for (const booking of after.bookings) {
    const old = before.bookings.find((b) => b.activityId === booking.activityId);
    booking.reserved = old?.reserved ?? datesOf(old ? before : after);
  }
}

/** Saves a stay, with the hotels it names that weren’t saved yet. */
export function saveStay(trip: Trip, stay: HotelStay, additions: ItemDraft[] = []) {
  const next = structuredClone(trip);
  const row = structuredClone(stay);
  const original = next.stays.find((s) => s.id === row.id);
  preserveReservations(original ?? row, row);
  if (original) next.stays[next.stays.indexOf(original)] = row;
  else next.stays.push(row);
  for (const hotel of additions) {
    if (!hotel.title.trim()) throw Error("Enter the hotel’s name or choose a saved one.");
    next.activities.push({ ...newRow(next, hotel.id), ...activityFields(next, hotel) });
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
