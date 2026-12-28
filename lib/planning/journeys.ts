import {
  differentTicketTime,
  type Journey,
  type JourneyLeg,
  type Mode,
  newRow,
  rideTypes,
  type Route,
  sameName,
  type SavedMode,
  type TimeRange,
  type Trip,
  usualModes,
  validateTrip,
} from "../model";
import { finishTravelEdit } from "./clocks";
import { clean } from "./records";

export function saveMode(trip: Trip, mode: SavedMode) {
  const t = structuredClone(trip);
  const name = mode.name.trim();
  if (!name) throw Error("Enter a name for this mode.");
  if ([...usualModes, ...t.modes].some((m) => m.id !== mode.id && sameName(m.name, name)))
    throw Error("Choose a different mode name.");
  const old = t.modes.find((m) => m.id === mode.id);
  if (old) {
    if (old.type !== mode.type) throw Error("Create a new mode to change its type.");
    Object.assign(old, { name, notes: mode.notes, website: mode.website });
  } else t.modes.push({ ...mode, name });
  validateTrip(t);
  return t;
}

export function deleteMode(trip: Trip, id: string) {
  if (trip.journeys.some((j) => j.legs.some((l) => l.modeId === id)))
    throw Error("Choose another mode for its transport before deleting this one.");
  return { ...trip, modes: trip.modes.filter((m) => m.id !== id) };
}

export type LegPlan = {
  travelerIds?: string[];
  id: string;
  mode: Mode;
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

const sameTime = (a: TimeRange, b: TimeRange) =>
  a.start.zone === b.start.zone && a.end.zone === b.end.zone && !differentTicketTime(a, b);

function legOf(plan: LegPlan, previous?: JourneyLeg): JourneyLeg {
  const { mode, date, arrivalDate, departureZone, arrivalZone } = plan;
  const route = { from: plan.route.from.trim(), to: plan.route.to.trim() };
  const kept = plan.time && previous?.time && sameTime(previous.time, plan.time);
  const time = kept ? previous.time : plan.time;
  const reserved = previous?.booking;
  const ticketTime = reserved ? (reserved.ticketTime ?? (kept ? undefined : (previous.time ?? time))) : time;
  return {
    id: plan.id,
    ...(mode.id ? { modeId: mode.id } : { type: rideTypes.find((type) => type === mode.type) }),
    route,
    ...(time ? { time } : { pending: { date, arrivalDate, departureZone, arrivalZone } }),
    travelerIds: plan.travelerIds,
    zoneAssumed: plan.zoneAssumed,
    service: clean(plan.service) || undefined,
    seat: clean(plan.seat) || undefined,
    duration: plan.duration,
    notes: clean(plan.notes) || undefined,
    booking: plan.booked ? { reference: clean(plan.reference) || undefined, ticketTime } : undefined,
    reservedRoute: plan.booked
      ? (previous?.reservedRoute ?? (reserved && previous.route) ?? route)
      : undefined,
  };
}

export function saveJourney(trip: Trip, original: Journey | undefined, plans: LegPlan[]) {
  const t = structuredClone(trip);
  const old = new Map(structuredClone(original?.legs ?? []).map((l) => [l.id, l]));
  t.journeys = t.journeys.filter((j) => j.id !== original?.id);
  const legs = plans.map((plan) => legOf(plan, old.get(plan.id)));
  for (const { mode } of plans) {
    const { id } = mode;
    if (id && !t.modes.some((m) => m.id === id)) t.modes.push({ ...newRow(t), ...mode, id });
  }
  if (legs.length) {
    const row = trip.journeys.find((j) => j.id === original?.id) ?? newRow(t);
    t.journeys.push({ ...row, legs });
  }
  finishTravelEdit(trip, t);
  validateTrip(t);
  return t;
}
