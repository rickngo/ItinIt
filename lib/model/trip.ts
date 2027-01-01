import { newId } from "./asId";
import type { AnyId, TravelerId } from "./ids";
import { type Stay, type Trip, TRIP_FORMAT } from "./schema";
import { firstOf } from "../sure";

export const byId = <T extends { id: string }>(rows: T[]) =>
  new Map<string, T>(rows.map((row) => [row.id, row]));

/** The chosen place to stay, or the first one while they are still being compared. */
export const leadPlaceToStay = (s: Stay) => s.primaryActivityId ?? firstOf(s.options).activityId;

export function stayStatus(s: Stay) {
  if (!s.primaryActivityId) return `Comparing · ${s.options.length} options`;
  return s.bookings.some((b) => b.activityId === s.primaryActivityId) ? "Booked" : "Planned";
}

export function differentStayDates(s: Stay, id = s.primaryActivityId) {
  const dates = s.bookings.find((b) => b.activityId === id)?.reserved;
  return dates && (dates.checkIn !== s.checkIn || dates.checkOut !== s.checkOut) ? dates : undefined;
}

export function staysFor(trip: Trip, person?: TravelerId) {
  return trip.stays.filter((s) => !person || !s.travelerIds || s.travelerIds.includes(person));
}

export const savedActivities = (trip: Trip) => trip.activities.filter((a) => !a.itineraryOnly);

type Metadata = Pick<Trip, "id" | "title" | "destination" | "startDate" | "endDate" | "timeZone">;

export function emptyTrip({ id, title, destination, startDate, endDate, timeZone }: Metadata): Trip {
  return {
    id,
    title,
    destination,
    startDate,
    endDate,
    timeZone,
    schemaVersion: TRIP_FORMAT,
    activities: [],
    modes: [],
    dayIdeas: [],
    visits: [],
    stays: [],
    transport: [],
    nightOverrides: [],
    travelers: [],
    separatePlans: [],
  };
}

export function newRow<Id extends string = AnyId>(trip: Trip, id?: Id) {
  return { id: id ?? newId(), tripId: trip.id, revision: 1 };
}
