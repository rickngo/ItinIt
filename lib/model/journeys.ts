import { addDays } from "./dates";
import {
  type Journey,
  type JourneyLeg,
  type Mode,
  rideTypes,
  type TimedVisit,
  type TimeRange,
  type Trip,
  type UntimedRide,
} from "./schema";
import { instantAt, localEndpoint } from "./time";

export const usualModes: Mode[] = rideTypes.map((type) => ({
  name: type === "Walking" ? "Walk" : type,
  type,
}));

export function journeysFor(t: Trip, person?: string): Journey[] {
  return t.journeys
    .map((j) => ({
      ...j,
      legs: j.legs.filter((l) => !person || !l.travelerIds || l.travelerIds.includes(person)),
    }))
    .filter((j) => j.legs.length);
}

export type TimedLeg = JourneyLeg & { time: TimeRange };

export const isTimedLeg = (leg: JourneyLeg): leg is TimedLeg => !!leg.time;

export const timedLegs = (t: Trip) => t.journeys.flatMap((j) => j.legs.filter(isTimedLeg));

export type TimedPlan = Pick<TimedVisit, "id" | "time" | "parentId"> &
  Partial<Pick<JourneyLeg, "route">> & {
    bookings: (Omit<TimedVisit["bookings"][number], "activityId"> & { activityId?: string })[];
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

export const modeOf = (t: Trip, { type, modeId }: Pick<JourneyLeg, "type" | "modeId">): Mode =>
  (modeId ? t.modes.find((m) => m.id === modeId) : usualModes.find((m) => m.type === type))!;

export function transportLeg(t: Trip, leg: JourneyLeg) {
  const { route, time, pending, booking } = leg;
  return {
    ...leg,
    mode: modeOf(t, leg),
    departure: time?.start,
    arrival: time?.end,
    date: pending?.date ?? localEndpoint(time!.start).date,
    ticket: booking && (booking.ticketTime ?? time),
    notes: leg.notes ?? "",
    label: route.from + " → " + route.to,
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
