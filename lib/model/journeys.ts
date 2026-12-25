import { addDays } from "./dates";
import type { Journey, JourneyLeg, Trip } from "./schema";
import { instantAt, localEndpoint } from "./time";

export function journeysFor(t: Trip, person?: string): Journey[] {
  return t.journeys
    .map((j) => ({
      ...j,
      legs: j.legs.filter((l) => !person || !l.travelerIds || l.travelerIds.includes(person)),
    }))
    .filter((j) => j.legs.length);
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
  const route = (pending ?? visit)!.route!;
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
    label: route.from + " → " + route.to,
  };
}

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
