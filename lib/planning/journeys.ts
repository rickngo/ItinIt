/** Transport journeys and saved ways of getting around. */
import {
  type Route,
  type Journey,
  type JourneyLeg,
  newRow,
  type SavedActivity,
  type TimeRange,
  transportLeg,
  type Trip,
  validateTrip,
} from "../model";
import { setVisitPath } from "./attendance";
import { finishTravelEdit } from "./clocks";
import { clean } from "./records";

export function saveMode(trip: Trip, mode: SavedActivity) {
  const t = structuredClone(trip);
  const name = mode.name.trim();
  if (!name) throw Error("Enter a name for this mode.");
  if (
    mode.kind !== "transport" ||
    t.activities.some(
      (a) => a.id !== mode.id && a.kind === "transport" && a.name.toLowerCase() === name.toLowerCase(),
    )
  )
    throw Error("Choose a different mode name.");
  const old = t.activities.find((a) => a.id === mode.id);
  if (old) {
    if (old.kind !== "transport" || old.subcategory !== mode.subcategory)
      throw Error("Create a new mode to change its type.");
    Object.assign(old, { name, notes: mode.notes, website: mode.website });
  } else t.activities.push({ ...mode, name });
  validateTrip(t);
  return t;
}

export type LegPlan = {
  travelerIds?: string[];
  id: string;
  mode: SavedActivity;
  route: Route;
  date: string;
  arrivalDate: string;
  departureZone: string;
  arrivalZone: string;
  zoneAssumed?: true;
  time?: TimeRange;
  booked: boolean;
  reference?: string;
  notes?: string;
  service?: string;
  seat?: string;
  duration?: number;
};

// A journey and all its agenda placements are edited in one transaction.
// Unscheduled legs never need an invented instant, including during migration.
export function saveJourney(trip: Trip, original: Journey | undefined, plans: LegPlan[]) {
  const t = structuredClone(trip);
  const old = new Map(original?.legs.map((l) => [l.id, transportLeg(trip, l)]));
  t.journeys = t.journeys.filter((j) => j.id !== original?.id);
  t.visits = t.visits.filter((v) => !old.has(v.id));
  for (const id of old.keys()) setVisitPath(t, id, null);
  const legs = plans.map((plan): JourneyLeg => {
    const previous = old.get(plan.id);
    const existing = trip.visits.find((v) => v.id === plan.id);
    const mode = t.activities.find((a) => a.id === plan.mode.id) ?? plan.mode;
    if (mode.kind !== "transport") throw Error("Choose a transport mode.");
    if (!t.activities.some((a) => a.id === mode.id)) t.activities.push(mode);
    const activityId = mode.id;
    const route = { from: plan.route.from.trim(), to: plan.route.to.trim() };
    const notes = clean(plan.notes) || undefined;
    const ticketTime = previous?.booking ? (previous.ticket ?? plan.time) : plan.time;
    const booking = plan.booked
      ? { activityId, reference: clean(plan.reference) || undefined, ticketTime }
      : undefined;
    const leg: JourneyLeg = {
      id: plan.id,
      travelerIds: plan.travelerIds,
      zoneAssumed: plan.zoneAssumed,
      service: clean(plan.service) || undefined,
      seat: clean(plan.seat) || undefined,
      duration: plan.duration,
      reservedRoute: booking
        ? (previous?.reservedRoute ?? (previous?.booking && previous.route) ?? route)
        : undefined,
    };
    if (!plan.time) {
      leg.pending = {
        activityId,
        route,
        date: plan.date,
        arrivalDate: plan.arrivalDate,
        departureZone: plan.departureZone,
        arrivalZone: plan.arrivalZone,
        notes,
        booking,
      };
      return leg;
    }
    const { start, end } = plan.time;
    const flight = mode.subcategory === "Flight";
    const unchangedTime =
      previous?.departure?.zone === start.zone &&
      previous.arrival?.zone === end.zone &&
      Date.parse(previous.departure.instant) === Date.parse(start.instant) &&
      Date.parse(previous.arrival.instant) === Date.parse(end.instant);
    // A neighboring leg or passenger edit must not rewrite the actual
    // placement, confirmation or revision of a leg left as entered.
    if (
      existing &&
      unchangedTime &&
      previous.mode.id === activityId &&
      previous.route?.from === route.from &&
      previous.route.to === route.to &&
      clean(previous.notes) === clean(notes) &&
      !!previous.booking === !!booking &&
      clean(previous.booking?.reference) === clean(booking?.reference)
    ) {
      t.visits.push(structuredClone(existing));
      return leg;
    }
    t.visits.push({
      ...newRow(t, plan.id),
      revision: existing?.revision ?? 1,
      plan: { kind: "activity", activityId },
      route,
      notes,
      bookings: booking ? [booking] : [],
      time: { start: { ...start, localZone: start.zone }, end },
      flightTime: flight ? (unchangedTime && existing?.flightTime) || ticketTime : undefined,
      regionBlockId: null,
    });
    return leg;
  });
  if (legs.length) {
    const row = trip.journeys.find((j) => j.id === original?.id) ?? newRow(t);
    t.journeys.push({ ...row, legs });
  }
  finishTravelEdit(trip, t);
  validateTrip(t);
  return t;
}
