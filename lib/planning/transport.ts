import {
  type ModeId,
  type LegId,
  type TravelerId,
  byId,
  differentTicketTime,
  type Transport,
  type Leg,
  type LegMode,
  type Mode,
  newRow,
  rideTypes,
  type Route,
  sameName,
  type SavedMode,
  type TimeRange,
  type Trip,
  usualModes,
} from "../model";
import { changing } from "./changing";
import { changingTravel } from "./changingTravel";
import { clean } from "./records";
import { separateOwn } from "./separateTransport";

export function saveMode(trip: Trip, mode: SavedMode) {
  const name = mode.name.trim();
  if (!name) throw Error("Enter a name for this mode.");
  if ([...usualModes, ...trip.modes].some((m) => m.id !== mode.id && sameName(m.name, name)))
    throw Error("Choose a different mode name.");
  return changing(trip, (t) => {
    const old = t.modes.find((m) => m.id === mode.id);
    if (!old) t.modes.push({ ...mode, name });
    else if (old.type !== mode.type) throw Error("Create a new mode to change its type.");
    else Object.assign(old, { name, notes: mode.notes, website: mode.website });
  });
}

export function deleteMode(trip: Trip, id: ModeId) {
  if (trip.transport.some((j) => j.legs.some((l) => l.modeId === id)))
    throw Error("Choose another mode for its transport before deleting this one.");
  return changing(trip, (t) => {
    t.modes = t.modes.filter((m) => m.id !== id);
  });
}

export type LegPlan = {
  addedFor?: TravelerId;
  travelerIds?: TravelerId[];
  id: LegId;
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

function legMode({ id, type }: Mode): LegMode {
  if (id) return { modeId: id };
  const usual = rideTypes.find((known) => known === type);
  if (!usual) throw Error("Choose a transport mode.");
  return { type: usual };
}

function bookingOf(plan: LegPlan, route: Leg["route"], time?: TimeRange, previous?: Leg) {
  if (!plan.booked) return {};
  const { booking, reservedRoute } = previous ?? {};
  const kept = time && time === previous?.time;
  return {
    booking: {
      reference: clean(plan.reference) || undefined,
      ticketTime: booking ? (booking.ticketTime ?? (kept ? undefined : (previous?.time ?? time))) : time,
    },
    reservedRoute: reservedRoute ?? (booking && previous?.route) ?? route,
  };
}

function legOf(plan: LegPlan, previous?: Leg): Leg {
  const { mode, date, arrivalDate, departureZone, arrivalZone } = plan;
  const route = { from: plan.route.from.trim(), to: plan.route.to.trim() };
  const time = plan.time && previous?.time && sameTime(previous.time, plan.time) ? previous.time : plan.time;
  return {
    id: plan.id,
    ...legMode(mode),
    route,
    ...(time ? { time } : { pending: { date, arrivalDate, departureZone, arrivalZone } }),
    travelerIds: plan.travelerIds,
    zoneAssumed: plan.zoneAssumed,
    service: clean(plan.service) || undefined,
    seat: clean(plan.seat) || undefined,
    duration: plan.duration,
    notes: clean(plan.notes) || undefined,
    ...bookingOf(plan, route, time, previous),
  };
}

const addedFor = (plans: LegPlan[]) => plans.find((plan) => plan.addedFor)?.addedFor;

export function withOwnTravelers(trip: Trip, plans: LegPlan[]): LegPlan[] {
  const person = addedFor(plans);
  if (!person) return plans;
  const t = structuredClone(trip);
  const transport = { ...newRow(t), legs: plans.map((plan) => legOf(plan)) };
  t.transport.push(transport);
  separateOwn(t, transport, person);
  return plans.map((plan, i) => ({ ...plan, travelerIds: transport.legs[i]?.travelerIds }));
}

export function saveTransport(trip: Trip, original: Transport | undefined, plans: LegPlan[]) {
  return changingTravel(trip, (t) => {
    const old = byId(structuredClone(original?.legs ?? []));
    const legs = plans.map((plan) => legOf(plan, old.get(plan.id)));
    for (const { mode } of plans) {
      const { id } = mode;
      if (id && !t.modes.some((m) => m.id === id)) t.modes.push({ ...newRow(t), ...mode, id });
    }
    const saved = t.transport.find((j) => j.id === original?.id);
    if (!legs.length) t.transport = t.transport.filter((j) => j !== saved);
    else if (saved) saved.legs = legs;
    else {
      const transport = { ...newRow(t), legs };
      t.transport.push(transport);
      const person = original ? undefined : addedFor(plans);
      if (person) separateOwn(t, transport, person);
    }
  });
}
