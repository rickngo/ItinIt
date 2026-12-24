/** Transport: journeys, their legs and when each can arrive. */
import { addDays } from "./dates";
import { attendees, visitPath } from "./people";
import type { Journey, JourneyLeg, Trip } from "./schema";
import { instantAt, localEndpoint } from "./time";
import { newRow } from "./trip";

// Older transport visits remain valid independent journeys. Materialize the
// group only on edit, so reading an old document never changes its revisions.
export function journeysFor(t: Trip, person?: string): Journey[] {
  const linked = new Set(t.journeys.flatMap((j) => j.legs.map((l) => l.id)));
  const modes = new Set(t.activities.filter((a) => a.kind === "transport").map((a) => a.id));
  const legacy = t.visits.filter(
    (v) =>
      !linked.has(v.id) &&
      v.plan.kind === "activity" &&
      modes.has(v.plan.activityId) &&
      (!person || !visitPath(t, v.id) || attendees(t, v).includes(person)),
  );
  return [
    ...t.journeys
      .map((j) => ({
        ...j,
        legs: j.legs.filter((l) => !person || !l.travelerIds || l.travelerIds.includes(person)),
      }))
      .filter((j) => j.legs.length),
    ...legacy.map((v) => ({
      ...newRow(t, v.id),
      legs: [{ id: v.id, travelerIds: visitPath(t, v.id) ? attendees(t, v) : undefined }],
    })),
  ];
}

export function transportLeg(t: Trip, leg: JourneyLeg) {
  const pending = leg.pending;
  const visit = pending ? undefined : t.visits.find((v) => v.id === leg.id);
  const activityId =
    pending?.activityId ?? (visit?.plan.kind === "activity" ? visit.plan.activityId : undefined);
  const mode = t.activities.find((a) => a.id === activityId)!;
  const start = visit?.time.start;
  const departure = start && {
    ...start,
    zone: start.localZone ?? visit?.flightTime?.start.zone ?? start.zone,
  };
  const arrival = visit?.time.end;
  const route = pending?.route ?? visit?.route;
  return {
    ...leg,
    mode,
    departure,
    arrival,
    route,
    date: pending?.date ?? localEndpoint(departure!).date,
    booking: pending?.booking ?? visit?.bookings[0],
    ticket:
      pending?.booking?.ticketTime ??
      visit?.bookings[0]?.ticketTime ??
      visit?.flightTime ??
      (visit?.bookings.length ? { start: departure!, end: arrival! } : undefined),
    notes: pending?.notes ?? visit?.notes ?? "",
    label: route ? route.from + " → " + route.to : mode.name,
  };
}

/** The journey with this ID, also after a change gave an older transport visit a journey of its own. */
export const journeyWith = (t: Trip, id: string) => {
  const journeys = journeysFor(t);
  return journeys.find((j) => j.id === id) ?? journeys.find((j) => j.legs.some((l) => l.id === id));
};

// A pending leg has a window, never an agenda instant. Propagate the
// earliest feasible arrival only to reject impossible date sequences.
// Use local midnights, since travel days do not all last 24 hours.
export function pendingArrival(
  previous: number,
  leg: Pick<NonNullable<JourneyLeg["pending"]>, "date" | "arrivalDate" | "departureZone" | "arrivalZone">,
) {
  const midnight = (date: string, zone: string) => Date.parse(instantAt(date, "00:00", zone));
  const depart = Math.max(previous, midnight(leg.date, leg.departureZone));
  const arrive = Math.max(depart + 60_000, midnight(leg.arrivalDate, leg.arrivalZone));
  if (
    depart >= midnight(addDays(leg.date, 1), leg.departureZone) ||
    arrive >= midnight(addDays(leg.arrivalDate, 1), leg.arrivalZone)
  )
    throw Error("These dates leave no time for this trip. Check the departure and arrival dates.");
  return arrive;
}
