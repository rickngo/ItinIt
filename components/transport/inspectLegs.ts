import {
  type TravelerId,
  addDays,
  elapsedTime,
  endpointLabel,
  groupAt,
  hasSeat,
  instantOf,
  isCalendarDate,
  leavesDuring,
  pendingArrival,
  ticketEndpoint,
  type TimeRange,
  type Trip,
} from "@/lib/model";
import { type LegPlan, withOwnTravelers } from "@/lib/planning";
import { sure } from "@/lib/sure";
import { isTimeZone } from "@/lib/timeZones";
import { message } from "../ui/message";
import { readTicket } from "../visits/ticket";
import { airportCode, type LegDraft } from "./transportDraft";

export type LegField =
  | "from"
  | "to"
  | "date"
  | "arrivalDate"
  | "time"
  | "arrivalTime"
  | "duration"
  | "zone"
  | "arrivalZone"
  | "passengers";
class LegError extends Error {
  constructor(
    message: string,
    readonly field: LegField,
  ) {
    super(message);
  }
}

function blame<T>(field: LegField, read: () => T): T {
  try {
    return read();
  } catch (e) {
    throw new LegError(message(e), field);
  }
}

function legTime(l: LegDraft): TimeRange | undefined {
  if (!l.start.time && (!l.end.time || l.mode.type === "Walking")) return;
  if (l.mode.type === "Walking") {
    const minutes = Number(l.duration);
    if (!Number.isSafeInteger(minutes) || minutes < 1)
      throw new LegError("Enter a walking duration in minutes.", "duration");
    const start = blame("time", () =>
      ticketEndpoint(l.start.date, l.start.time, l.start.zone, l.start.later),
    );
    return {
      start,
      end: { zone: start.zone, instant: instantOf(Date.parse(start.instant) + minutes * 60000) },
    };
  }
  if (!l.start.time || !l.end.time)
    throw new LegError(
      "Enter both times or clear both to plan for the day.",
      l.start.time ? "arrivalTime" : "time",
    );
  blame("time", () => ticketEndpoint(l.start.date, l.start.time, l.start.zone, l.start.later));
  return blame("arrivalTime", () => readTicket(l.start, l.end));
}

function checkDays(trip: Trip, l: LegDraft, walk: boolean) {
  if (l.passengers?.length === 0) throw new LegError("Choose at least one passenger.", "passengers");
  if (!isCalendarDate(l.start.date) || !leavesDuring(trip, l.start.date, walk ? l.start.date : l.end.date))
    throw new LegError("Choose a departure date within the trip.", "date");
  if (
    !walk &&
    (!isCalendarDate(l.end.date) ||
      l.end.date < trip.startDate ||
      l.end.date > addDays(trip.endDate, l.mode.type === "Flight" ? 0 : 1))
  )
    throw new LegError("Choose an arrival date within the trip.", "arrivalDate");
  if (!isTimeZone(l.start.zone) || (!walk && !isTimeZone(l.end.zone)))
    throw new LegError("Choose a valid local time zone.", isTimeZone(l.start.zone) ? "arrivalZone" : "zone");
  if (walk && l.duration && (!Number.isSafeInteger(+l.duration) || +l.duration < 1))
    throw new LegError("Enter a walking duration in minutes.", "duration");
}

function checkConnection(time: TimeRange, earliest: number, previous?: TimeRange) {
  if (Date.parse(time.start.instant) >= earliest) return;
  throw new LegError(
    "This connection leaves before the previous arrival." +
      (previous
        ? " Arrive " + endpointLabel(previous.end) + ", depart " + endpointLabel(time.start) + "."
        : " Check the dates."),
    "time",
  );
}

function checkPlaces({ from, mode, to }: LegDraft) {
  if (!from.trim() || !to.trim())
    throw new LegError("Enter both the departure and arrival locations.", from.trim() ? "to" : "from");
  if (mode.type === "Flight" && !(airportCode(from) && airportCode(to)))
    throw new LegError("Enter a three-letter airport code at each end.", airportCode(from) ? "to" : "from");
}

export function inspectLegs(trip: Trip, legs: LegDraft[], person?: TravelerId) {
  let previous: TimeRange | undefined;
  let earliest = -Infinity;
  const checks = legs.map((l, index) => {
    let time: TimeRange | undefined;
    let error = "";
    let field: LegField | undefined;
    let connection = "";
    const walk = l.mode.type === "Walking";
    const last = walk ? l.start : l.end;
    const days = {
      date: l.start.date,
      arrivalDate: last.date,
      departureZone: l.start.zone,
      arrivalZone: last.zone,
    };
    try {
      checkDays(trip, l, walk);
      time = legTime(l);
      if (time) {
        checkConnection(time, earliest, previous);
        if (previous) connection = elapsedTime(previous.end, time.start);
        earliest = Date.parse(time.end.instant);
      } else {
        earliest = pendingArrival(earliest, days);
      }
      checkPlaces(l);
    } catch (e) {
      error = message(e);
      field = e instanceof LegError ? e.field : undefined;
    }
    previous = time;
    return { time, plan: legPlan(trip, l, days, time, person), error, field, connection, index };
  });
  if (checks.some(({ error }) => error)) return checks;
  const plans = withOwnTravelers(
    trip,
    checks.map(({ plan }) => plan),
  );
  return checks.map((check, i) => ({ ...check, plan: sure(plans[i]) }));
}

function legPlan(
  trip: Trip,
  l: LegDraft,
  days: Pick<LegPlan, "date" | "arrivalDate" | "departureZone" | "arrivalZone">,
  time?: TimeRange,
  person?: TravelerId,
): LegPlan {
  const walk = l.mode.type === "Walking";
  return {
    travelerIds:
      l.passengers === undefined
        ? time && groupAt(trip, person, time.start.instant)
        : (l.passengers ?? undefined),
    addedFor: l.passengers === undefined ? person : undefined,
    id: l.id,
    mode: l.mode,
    booked: l.booked,
    service: walk ? undefined : l.service,
    seat: hasSeat(l.mode.type) ? l.seat : undefined,
    notes: l.notes,
    reference: l.reference,
    time,
    ...days,
    zoneAssumed: (l.mode.type !== "Flight" && !l.startChosen && !l.endChosen) || undefined,
    route: { from: l.from, to: l.to },
    duration: walk && l.duration ? +l.duration : undefined,
  };
}

export type LegCheck = ReturnType<typeof inspectLegs>[number];

export const isBlank = (l: LegDraft, field?: LegField) =>
  (field === "from" || field === "to") && !l[field].trim();

export function stopsSaving({ error, field, plan, time }: LegCheck, l: LegDraft, before: LegCheck[]) {
  if (!error) return false;
  const old = before.some((c) => c.plan.id === plan.id && c.error === error);
  return isBlank(l, field) || !(old && (time || !l.start.time));
}
