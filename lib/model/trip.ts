import { type HotelStay, type Trip, TRIP_FORMAT } from "./schema";

export function newId(): string {
  return crypto.randomUUID();
}

/** The chosen hotel, or the first one while they are still being compared. */
export const leadHotel = (s: HotelStay) => s.primaryActivityId ?? s.options[0]!.activityId;

export function stayStatus(s: HotelStay) {
  if (!s.primaryActivityId) return `Comparing · ${s.options.length} options`;
  return s.bookings.some((b) => b.activityId === s.primaryActivityId) ? "Booked" : "Planned";
}

export function differentStayDates(s: HotelStay, id = s.primaryActivityId) {
  const dates = s.bookings.find((b) => b.activityId === id)?.reserved;
  return dates && (dates.checkIn !== s.checkIn || dates.checkOut !== s.checkOut) ? dates : undefined;
}

export function staysFor(trip: Trip, person?: string) {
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
    journeys: [],
    nightOverrides: [],
    travelers: [],
    splits: [],
  };
}

export function newRow(trip: Trip, key = newId()) {
  return { id: key, tripId: trip.id, revision: 1 };
}
