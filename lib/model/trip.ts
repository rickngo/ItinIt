import { type HotelStay, type StayOption, type Trip, TRIP_FORMAT } from "./schema";

export function newId(): string {
  return crypto.randomUUID();
}

export function stayOptions(s: HotelStay): StayOption[] {
  return s.options ?? [{ activityId: s.activityId }];
}

export function stayStatus(s: HotelStay) {
  if (s.comparing) return `Comparing · ${stayOptions(s).length} options`;
  return s.bookings.some((b) => b.activityId === s.activityId) ? "Booked" : "Planned";
}

export function differentStayDates(s: HotelStay, id = s.activityId) {
  const dates = s.bookings.find((b) => b.activityId === id)?.reserved;
  return dates && (dates.checkIn !== s.checkIn || dates.checkOut !== s.checkOut) ? dates : undefined;
}

export function staysFor(trip: Trip, person?: string) {
  return trip.stays.filter((s) => !person || !s.travelerIds || s.travelerIds.includes(person));
}

export const savedActivities = (trip: Trip) => trip.activities.filter((a) => !a.itineraryOnly);

export const transportModes = (trip: Trip) => trip.activities.filter((a) => a.kind === "transport");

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
    dayIdeas: [],
    visits: [],
    stays: [],
    journeys: [],
    nightOverrides: [],
    travelers: [],
    splits: [],
  };
}

export function newRow(trip: Trip, key = newId()) {
  return { id: key, tripId: trip.id, revision: 1 };
}
