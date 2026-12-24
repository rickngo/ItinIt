/** Starting a trip, and simple lookups in one. */
import type { HotelStay, SavedActivity, StayOption, Trip } from "./schema";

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

/** What the lists show: every activity but the quick items, which are only on the itinerary. */
export const savedActivities = (trip: Trip) => trip.activities.filter((a) => !a.itineraryOnly);

export function savedTransportModes(trip: Trip): SavedActivity[] {
  const legacyLegs = new Set<string>();
  const routedModes = new Set<string>();
  for (const visit of trip.visits) {
    if (visit.plan.kind !== "activity") continue;
    (visit.route ? routedModes : legacyLegs).add(visit.plan.activityId);
  }
  return trip.activities.filter(
    (activity) =>
      activity.kind === "transport" && (!legacyLegs.has(activity.id) || routedModes.has(activity.id)),
  );
}

type Metadata = Pick<Trip, "id" | "title" | "destination" | "startDate" | "endDate" | "timeZone">;

export function emptyTrip({ id, title, destination, startDate, endDate, timeZone }: Metadata): Trip {
  return {
    id,
    title,
    destination,
    startDate,
    endDate,
    timeZone,
    schemaVersion: 2,
    activities: [],
    dayIdeas: [],
    visits: [],
    stays: [],
    journeys: [],
    nightOverrides: [],
    regions: [],
    travelers: [],
    splits: [],
  };
}

export function newRow(trip: Trip, key = newId()) {
  return { id: key, tripId: trip.id, revision: 1 };
}

export function reusableActivities(trip: Trip): SavedActivity[] {
  const routines = [
    ["break", "Break", 30],
    ["freshen-up", "Freshen Up", 30],
    ["check-in", "Check In", 15],
    ["check-out", "Check Out", 15],
  ] as const;
  return routines.map(([key, name, minutes]) => {
    const id = `reusable-activity-${key}`;
    const saved = trip.activities.find((activity) => activity.id === id);
    if (saved) return { ...saved, suggestedDuration: saved.suggestedDuration ?? minutes };
    return {
      suggestedDuration: minutes,
      ...newRow(trip, id),
      name,
      kind: "activity",
      regionId: null,
    };
  });
}
