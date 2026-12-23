import {
  addDays,
  daysBetween,
  elapsedTime,
  endpointLabel,
  formatDate,
  isCalendarDate,
  type Route,
  journeysFor,
  makeRange,
  newId,
  newRow,
  pathFor,
  pendingArrival,
  type SavedActivity,
  savedTransportModes,
  ticketEndpoint,
  type TimeRange,
  transportLeg,
  travelClock,
  type Trip,
  zoneForClock,
} from "@/lib/model";
import { isTimeZone } from "@/lib/timeZones";
import type { LegPlan } from "@/lib/planning";
import { transportPresets } from "../ui/itemIcons";
import { readTicket, ticketInput } from "../visits/TicketTimes";
import type { VisitEditor } from "../planner/useVisitPanels";

export type Clock = ReturnType<typeof ticketInput>;
export type LegDraft = {
  passengers?: string[] | null;
  /** Whether someone chose a place or a zone at each end. */
  startChosen: boolean;
  endChosen: boolean;
  id: string;
  mode: SavedActivity;
  start: Clock;
  end: Clock;
  from: string;
  to: string;
  duration: string;
  booked: boolean;
  reference: string;
  notes: string;
  service: string;
  seat: string;
};

function modeChoices(trip: Trip) {
  const modes = savedTransportModes(trip);
  const presets = transportPresets.map(
    ([name, subcategory]) =>
      modes.find((m) => m.name === name && m.subcategory === subcategory) ?? {
        ...newRow(trip),
        name,
        subcategory,
        kind: "transport" as const,
        regionId: null,
      },
  );
  return { presets, custom: modes.filter((m) => !presets.some((p) => p.id === m.id)) };
}

export function blankLeg(mode: SavedActivity, date: string, zone: string, route?: Route): LegDraft {
  return {
    id: newId(),
    startChosen: false,
    endChosen: false,
    mode,
    start: { date, time: "", zone },
    end: { date, time: "", zone },
    from: route?.from ?? "",
    to: route?.to ?? "",
    duration: "",
    booked: false,
    reference: "",
    notes: "",
    service: "",
    seat: "",
  };
}

function place(l: LegDraft, day: string, time: string) {
  const range = makeRange(day, time, null, l.start.zone, Number(l.duration) || 60);
  return {
    ...l,
    start: ticketInput(range.start),
    end: ticketInput({ ...range.end, zone: l.end.zone }),
    duration: l.duration || "60",
  };
}

export function openJourney({ initial, base, travelerId, fresh, journeyDrop }: VisitEditor) {
  const { presets, custom } = modeChoices(base);
  const original = !fresh ? journeysFor(base).find((j) => j.id === initial.id) : undefined;
  const day = initial.date!;
  const zone = zoneForClock(travelClock(base, travelerId), day, initial.time || "09:00");
  const train = presets.find((m) => m.name === "Train")!;
  const legs: LegDraft[] = original
    ? original.legs.map((link) => {
        const l = transportLeg(base, link);
        const mode = !l.route
          ? (presets.find((m) => m.subcategory === l.mode.subcategory) ?? l.mode)
          : l.mode;
        if (!presets.concat(custom).some((m) => m.id === mode.id)) custom.push(mode);
        return {
          ...blankLeg(mode, l.date, zone, l.route),
          id: l.id,
          passengers: l.travelerIds ?? null,
          startChosen: !l.zoneAssumed,
          endChosen: !l.zoneAssumed,
          from: l.route?.from ?? l.mode.address ?? "",
          to: l.route?.to ?? l.mode.name.split(/ to /i).at(1) ?? "",
          start: l.departure
            ? ticketInput(l.departure)
            : { date: l.date, time: "", zone: l.pending!.departureZone },
          end: l.arrival
            ? ticketInput(l.arrival)
            : { date: l.pending!.arrivalDate, time: "", zone: l.pending!.arrivalZone },
          duration:
            l.departure && l.arrival
              ? String((Date.parse(l.arrival.instant) - Date.parse(l.departure.instant)) / 60000)
              : (l.duration?.toString() ?? ""),
          booked: !!l.booking,
          reference: l.booking?.reference ?? "",
          notes: l.notes,
          service: l.service ?? "",
          seat: l.seat ?? "",
        };
      })
    : [blankLeg(train, day, zone, initial.route)];
  const draft = legs.slice();
  if (initial.time && fresh) draft[0] = place(legs[0]!, day, initial.time);
  if (journeyDrop) {
    const i = legs.findIndex((l) => l.id === journeyDrop.legId);
    if (i >= 0) draft[i] = place(legs[i]!, journeyDrop.day, journeyDrop.time);
  }
  return { presets, custom, original, legs, draft };
}

/** Where a new flight starts or ends: out from home first, then back to it. */
export function homeRoute(trip: Trip, home = "", travelerId?: string): Route {
  const flights = journeysFor(trip, travelerId)
    .flatMap((j) => j.legs.map((l) => transportLeg(trip, l)))
    .filter((l) => l.mode.subcategory === "Flight");
  const from = flights.some((l) => l.route?.from === home) ? "" : home;
  const to = from || flights.some((l) => l.route?.to === home) ? "" : home;
  return { from, to };
}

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

/** Whether this could be an airport, such as HND. */
export const airportCode = (code: string) => /^[a-z]{3}$/i.test(code.trim());

export function routeName(l: LegDraft) {
  return (l.from.trim() || "From") + " → " + (l.to.trim() || "To");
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
        if (previous) connection = elapsedTime(previous.end, time.start) + " connection";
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

export function changeDay(l: LegDraft, date: string) {
  const offset =
    isCalendarDate(l.start.date) && isCalendarDate(l.end.date) ? daysBetween(l.start.date, l.end.date) : 0;
  return {
    start: { ...l.start, date },
    end: { ...l.end, date: isCalendarDate(date) ? addDays(date, offset) : l.end.date },
  };
}

export function changes(before: LegDraft[], after: LegDraft[]) {
  const result: string[] = [];
  for (const l of after) {
    const old = before.find((o) => o.id === l.id);
    if (!old) {
      if (l.from.trim() && l.to.trim()) result.push("Add " + routeName(l));
      continue;
    }
    const details: string[] = [];
    if (l.mode.id !== old.mode.id) details.push(l.mode.name);
    if (l.from !== old.from || l.to !== old.to) details.push("was " + routeName(old));
    for (const [which, a, b] of [
      ["Depart", old.start, l.start],
      ["Arrive", old.end, l.end],
    ] as const) {
      if (which === "Arrive" && l.mode.subcategory === "Walking") continue;
      const clock = (v: Clock) =>
        [
          a.date !== b.date && isCalendarDate(v.date) && formatDate(v.date),
          v.time || "Anytime",
          a.zone !== b.zone && v.zone,
          v.later && "second occurrence",
        ]
          .filter(Boolean)
          .join(" ");
      if (clock(a) !== clock(b)) details.push(which + " " + clock(a) + " → " + clock(b));
    }
    if (l.mode.subcategory === "Walking" && old.duration !== l.duration)
      details.push(l.duration + " min walk");
    if (l.booked !== old.booked) details.push(l.booked ? "Booked" : "Remove booking");
    if (l.reference !== old.reference) details.push("Reference changed");
    if (l.notes !== old.notes) details.push("Notes changed");
    if (l.service !== old.service || l.seat !== old.seat) details.push("Travel details changed");
    if (details.length) result.push(routeName(l) + " · " + details.join(", "));
  }
  for (const l of before) if (!after.some((a) => a.id === l.id)) result.push("Remove " + routeName(l));
  return result;
}
