import { addDays } from "./dates";
import { type VisitId, type LegId, type TravelerId, type ActivityId } from "./ids";
import {
  type Transport,
  type Leg,
  type LegTime,
  type Mode,
  rideTypes,
  type Route,
  type TimedVisit,
  type TimeRange,
  type Trip,
  type UntimedRide,
} from "./schema";
import { instantAt, localEndpoint } from "./time";
import { sure } from "../sure";

export const usualModes: Mode[] = rideTypes.map((type) => ({
  name: type === "Walking" ? "Walk" : type,
  type,
}));

export function transportFor(t: Trip, person?: TravelerId): Transport[] {
  return t.transport
    .map((j) => ({
      ...j,
      legs: j.legs.filter((l) => !person || !l.travelerIds || l.travelerIds.includes(person)),
    }))
    .filter((j) => j.legs.length);
}

export const routeLabel = ({ from, to }: Route) => from + " → " + to;

export type TimedLeg = Extract<Leg, { time: TimeRange }>;

export const isTimedLeg = (leg: Leg): leg is TimedLeg => !!leg.time;

export const timedLegs = (t: Trip) => t.transport.flatMap((j) => j.legs.filter(isTimedLeg));

export type TimedPlan = Pick<TimedVisit, "time" | "parentId"> &
  Partial<Pick<Leg, "route">> & {
    id: VisitId | LegId;
    bookings: (Omit<TimedVisit["bookings"][number], "activityId"> & { activityId?: ActivityId })[];
  };

/** Everything with a time of its own on the calendar: visits and transport. */
export const timedPlans = (t: Trip): TimedPlan[] => [
  ...t.visits,
  ...timedLegs(t).map(({ id, time, route, booking }) => ({
    id,
    time,
    route,
    bookings: booking ? [booking] : [],
  })),
];

export const modeOf = (t: Trip, { type, modeId }: Pick<Leg, "type" | "modeId">): Mode =>
  sure(modeId ? t.modes.find((m) => m.id === modeId) : usualModes.find((m) => m.type === type));

/** Over the date line, a flight home can leave the day after it lands. */
export function leavesDuring({ startDate, endDate }: Trip, date: string, arrivalDate: string) {
  const landsFirst = date === addDays(endDate, 1) && arrivalDate <= endDate;
  return date >= startDate && (date <= endDate || landsFirst);
}

/** The days it leaves and arrives, whether or not its times are known. */
export function legDays({ time, pending }: LegTime): UntimedRide {
  if (pending) return pending;
  const { date, zone } = localEndpoint(time.start);
  const arrival = localEndpoint(time.end);
  return { date, departureZone: zone, arrivalDate: arrival.date, arrivalZone: arrival.zone };
}

export function transportLeg(t: Trip, leg: Leg) {
  const { route, time, booking } = leg;
  return {
    ...leg,
    mode: modeOf(t, leg),
    departure: time?.start,
    arrival: time?.end,
    ...legDays(leg),
    ticket: booking && (booking.ticketTime ?? time),
    notes: leg.notes ?? "",
    label: routeLabel(route),
  };
}

export function pendingArrival(previous: number, leg: UntimedRide) {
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
