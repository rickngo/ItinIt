/** Whether the parts of a journey can be saved, and how each one is saved. */
import {
  addDays,
  elapsedTime,
  endpointLabel,
  isCalendarDate,
  pathFor,
  pendingArrival,
  ticketEndpoint,
  type TimeRange,
  type Trip,
} from "@/lib/model";
import type { LegPlan } from "@/lib/planning";
import { isTimeZone } from "@/lib/timeZones";
import { readTicket } from "../visits/TicketTimes";
import { airportCode, type LegDraft } from "./journeyDraft";

/** The input that has to change before a part can be saved. */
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

// The shared clock checks say what is wrong. Only the caller knows which input it was.
function blame<T>(field: LegField, read: () => T): T {
  try {
    return read();
  } catch (e) {
    throw new LegError((e as Error).message, field);
  }
}

function legTime(l: LegDraft): TimeRange | undefined {
  if (!l.start.time && (!l.end.time || l.mode.subcategory === "Walking")) return;
  if (l.mode.subcategory === "Walking") {
    const minutes = Number(l.duration);
    if (!Number.isSafeInteger(minutes) || minutes < 1)
      throw new LegError("Enter a walking duration in minutes.", "duration");
    const start = blame("time", () =>
      ticketEndpoint(l.start.date, l.start.time, l.start.zone, l.start.later),
    );
    return {
      start,
      end: { zone: start.zone, instant: new Date(Date.parse(start.instant) + minutes * 60000).toISOString() },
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

export function inspectLegs(trip: Trip, legs: LegDraft[], person?: string) {
  let previous: TimeRange | undefined;
  let earliest = -Infinity;
  return legs.map((l, i) => {
    let time: TimeRange | undefined,
      error = "",
      field: LegField | undefined,
      connection = "";
    const walk = l.mode.subcategory === "Walking";
    try {
      if (l.passengers?.length === 0) throw new LegError("Choose at least one passenger.", "passengers");
      if (!isCalendarDate(l.start.date) || l.start.date < trip.startDate || l.start.date > trip.endDate)
        throw new LegError("Choose a departure date within the trip.", "date");
      if (
        !walk &&
        (!isCalendarDate(l.end.date) ||
          l.end.date < trip.startDate ||
          l.end.date > addDays(trip.endDate, l.mode.subcategory === "Flight" ? 0 : 1))
      )
        throw new LegError("Choose an arrival date within the trip.", "arrivalDate");
      if (!isTimeZone(l.start.zone) || (!walk && !isTimeZone(l.end.zone)))
        throw new LegError(
          "Choose a valid local time zone.",
          isTimeZone(l.start.zone) ? "arrivalZone" : "zone",
        );
      if (walk && l.duration && (!Number.isSafeInteger(+l.duration) || +l.duration < 1))
        throw new LegError("Enter a walking duration in minutes.", "duration");
      time = legTime(l);
      if (time) {
        if (Date.parse(time.start.instant) < earliest)
          throw new LegError(
            "This connection leaves before the previous arrival." +
              (previous
                ? " Arrive " + endpointLabel(previous.end) + ", depart " + endpointLabel(time.start) + "."
                : " Check the dates."),
            "time",
          );
        if (previous) connection = elapsedTime(previous.end, time.start);
        earliest = Date.parse(time.end.instant);
      } else {
        earliest = pendingArrival(earliest, {
          date: l.start.date,
          arrivalDate: walk ? l.start.date : l.end.date,
          departureZone: l.start.zone,
          arrivalZone: walk ? l.start.zone : l.end.zone,
        });
      }
      if (!l.from.trim() || !l.to.trim())
        throw new LegError("Enter both the departure and arrival locations.", l.from.trim() ? "to" : "from");
      if (l.mode.subcategory === "Flight" && !(airportCode(l.from) && airportCode(l.to)))
        throw new LegError(
          "Enter a three-letter airport code at each end.",
          airportCode(l.from) ? "to" : "from",
        );
    } catch (e) {
      error = (e as Error).message;
      field = e instanceof LegError ? e.field : undefined;
    }
    previous = time;
    const plan: LegPlan = {
      travelerIds:
        l.passengers === undefined
          ? defaultPassengers(trip, person, time?.start)
          : (l.passengers ?? undefined),
      id: l.id,
      mode: l.mode,
      booked: l.booked,
      service: walk ? undefined : l.service,
      seat: ["Train", "Bus", "Flight", "Ferry"].includes(l.mode.subcategory ?? "") ? l.seat : undefined,
      notes: l.notes,
      reference: l.reference,
      time,
      date: l.start.date,
      arrivalDate: walk ? l.start.date : l.end.date,
      departureZone: l.start.zone,
      arrivalZone: walk ? l.start.zone : l.end.zone,
      zoneAssumed: (l.mode.subcategory !== "Flight" && !l.startChosen && !l.endChosen) || undefined,
      route: { from: l.from, to: l.to },
      duration: walk && l.duration ? +l.duration : undefined,
    };
    return { time, plan, error, field, connection, index: i };
  });
}

function defaultPassengers(t: Trip, person?: string, departure?: TimeRange["start"]) {
  if (!person || !departure) return;
  const split = t.splits.find(
    (s) =>
      Date.parse(s.time.start.instant) <= Date.parse(departure.instant) &&
      Date.parse(s.time.end.instant) > Date.parse(departure.instant),
  );
  const path = split && pathFor(split, person);
  return path?.travelerIds.length ? path.travelerIds : undefined;
}

export type LegCheck = ReturnType<typeof inspectLegs>[number];
