import { addDays, formatDate } from "./dates";
import { legDays, leavesDuring, modeOf, pendingArrival } from "./transport";
import { nameKey } from "./names";
import { attendees, ideaPeople } from "./people";
import {
  type RecordKind,
  recordKinds,
  type Transport,
  type Trip,
  tripSchema,
  type UntimedRide,
} from "./schema";
import { clockFields, localEndpoint, staysInSeparatePlans, timeOverlaps } from "./time";

export type RecordRow = Trip[RecordKind][number];
export const recordsOf = (trip: Trip, kind: RecordKind): RecordRow[] => trip[kind];

export class RecordError extends Error {
  constructor(
    readonly record: RecordRow,
    message: string,
  ) {
    super(message);
    this.name = "RecordError";
  }
}

export class SeparatePlansWindowError extends RecordError {
  constructor(visit: RecordRow) {
    super(
      visit,
      "Keep this visit within its separate plans, change their time or share the visit with everyone first.",
    );
    this.name = "SeparatePlansWindowError";
  }
}

function validateSeparatePlans(t: Trip, recordIds: Set<string>) {
  const travelerIds = new Set(t.travelers.map((traveler) => traveler.id));
  const visits = Map.groupBy(t.visits, (visit) => visit.pathId);
  const assigned = new Set<RecordRow>();
  for (const [index, separatePlans] of t.separatePlans.entries()) {
    const { date } = clockFields(separatePlans.time);
    const end = localEndpoint(separatePlans.time.end);
    if (date < t.startDate || date > t.endDate || end.date > addDays(t.endDate, 1))
      throw new RecordError(separatePlans, "Choose a time for separate plans within the trip.");
    if (t.separatePlans.slice(0, index).some((other) => timeOverlaps(other.time, separatePlans.time)))
      throw new RecordError(
        separatePlans,
        "These times overlap other separate plans. Use the same period or choose a different time.",
      );
    const people = new Set<string>();
    const names = new Set<string>();
    for (const path of separatePlans.paths) {
      const name = nameKey(path.name);
      if (names.has(name) || recordIds.has(path.id))
        throw new RecordError(separatePlans, "Give each path a distinct name and identity.");
      names.add(name);
      recordIds.add(path.id);
      for (const id of path.travelerIds) {
        if (!travelerIds.has(id) || people.has(id))
          throw new RecordError(separatePlans, "Each traveler can follow only one of the separate plans.");
        people.add(id);
      }
      for (const visit of visits.get(path.id) ?? []) {
        if (visit.holds || visit.parentId || !staysInSeparatePlans(separatePlans, visit))
          throw new SeparatePlansWindowError(visit);
        if (visit.attendance) {
          const { include, exclude } = visit.attendance;
          const ids = [...include, ...exclude];
          if (
            new Set(ids).size !== ids.length ||
            ids.some((i) => !travelerIds.has(i)) ||
            !attendees(t, visit, path).length
          )
            throw new RecordError(visit, "Check who is attending this visit. Choose at least one traveler.");
        }
        assigned.add(visit);
      }
    }
    if (people.size < travelerIds.size)
      throw new RecordError(separatePlans, "Each traveler needs a place in every set of separate plans.");
  }
  const lost = t.visits.find((v) => v.pathId && !assigned.has(v));
  if (lost) throw new SeparatePlansWindowError(lost);
  const exception = t.visits.find((v) => v.attendance && !v.pathId);
  if (exception)
    throw new RecordError(exception, "Only visits in a separate plan can have attendance exceptions.");
}

export function validateTrip(value: unknown): Trip {
  const parsed = tripSchema.safeParse(value);
  if (!parsed.success)
    throw Error(parsed.error.issues.map((i) => i.path.join(".") + " " + i.message).join(", "));
  checkRecords(parsed.data);
  return parsed.data;
}

function arrivalOf(transport: Transport, earliest: number, pending: UntimedRide) {
  try {
    return pendingArrival(earliest, pending);
  } catch (e) {
    throw new RecordError(transport, e instanceof Error ? e.message : String(e));
  }
}

const during = (t: Trip) => (day: string) => day >= t.startDate && day <= t.endDate;
const idsOf = (records: { id: string }[]) => new Set(records.map((record) => record.id));
const repeats = (ids: string[]) => new Set(ids).size !== ids.length;

export function checkRecords(t: Trip) {
  const seen = new Set<string>();
  for (const k of recordKinds)
    for (const r of t[k]) {
      if (r.tripId !== t.id || seen.has(r.id)) throw new RecordError(r, "Invalid or duplicate trip record.");
      seen.add(r.id);
    }
  validateSeparatePlans(t, seen);
  if (t.endDate < t.startDate) throw Error("Check the trip dates.");
  checkVisits(t);
  checkTransport(t, seen);
  checkStays(t);
  checkNights(t);
}

function checkVisits(t: Trip) {
  const dayOk = during(t);
  const activities = idsOf(t.activities.filter((a) => a.kind !== "stay"));
  const parents = idsOf(t.visits.filter((v) => v.holds));
  const people = idsOf(t.travelers);
  for (const i of t.dayIdeas) {
    const going = ideaPeople(i) ?? [];
    if (going.some((id) => !people.has(id)) || repeats(going))
      throw new RecordError(i, "Check the travelers on this Anytime item.");
    if (
      !activities.has(i.activityId) ||
      (i.placement.kind === "day" ? !dayOk(i.placement.date) : !parents.has(i.placement.parentId))
    )
      throw new RecordError(i, "Invalid day suggestion.");
  }
  for (const v of t.visits) {
    const p = v.plan;
    if (v.bookings.some((b) => b.ticketTime) && localEndpoint(v.time.end).date > addDays(t.endDate, 1))
      throw new RecordError(v, "The booking ends outside this trip. Check the end date or extend the trip.");
    const candidates = p.kind === "choice" ? p.candidateActivityIds : [p.activityId];
    if (
      candidates.some((i) => !activities.has(i)) ||
      repeats(candidates) ||
      (p.kind === "choice" && p.primaryActivityId !== null && !candidates.includes(p.primaryActivityId)) ||
      v.bookings.some((b) => !candidates.includes(b.activityId)) ||
      repeats(v.bookings.map((b) => b.activityId))
    )
      throw new RecordError(v, "Check the activities and bookings for this visit.");
    if (v.holds && (v.parentId || p.kind !== "activity"))
      throw new RecordError(v, "Only one activity on the main agenda can be a parent activity.");
    if ((v.parentId && !parents.has(v.parentId)) || !dayOk(clockFields(v.time).date))
      throw new RecordError(v, "This visit falls outside its trip or has an unknown parent activity.");
  }
}

function checkTransport(t: Trip, seen: Set<string>) {
  const people = idsOf(t.travelers);
  const modes = idsOf(t.modes);
  for (const j of t.transport) {
    let earliest = -Infinity;
    for (const leg of j.legs) {
      if (leg.travelerIds && (repeats(leg.travelerIds) || leg.travelerIds.some((id) => !people.has(id))))
        throw new RecordError(j, "Check who’s on this transport.");
      if (seen.has(leg.id)) throw new RecordError(j, "Each leg can belong to only one route.");
      seen.add(leg.id);
      if (leg.modeId && !modes.has(leg.modeId)) throw new RecordError(j, "Choose a transport mode.");
      checkLegDays(t, j, leg);
      earliest = legArrival(j, leg, earliest);
    }
  }
}

function checkLegDays(t: Trip, j: Transport, leg: Transport["legs"][number]) {
  const dayOk = during(t);
  const { date, arrivalDate: arrival } = legDays(leg);
  if (!leavesDuring(t, date, arrival)) throw new RecordError(j, "Choose a departure date within the trip.");
  if (modeOf(t, leg).type === "Flight" && !dayOk(arrival))
    throw new RecordError(
      j,
      "The landing falls outside the trip dates. Extend the trip to include the arrival day.",
    );
  if (arrival < t.startDate || arrival > addDays(t.endDate, 1))
    throw new RecordError(j, "The arrival falls outside this trip. Extend the trip to include it.");
}

function legArrival(j: Transport, leg: Transport["legs"][number], earliest: number) {
  if (leg.pending) return arrivalOf(j, earliest, leg.pending);
  const { route, time } = leg;
  if (Date.parse(time.start.instant) < earliest)
    throw new RecordError(j, route.from + " → " + route.to + " leaves before the previous arrival.");
  return Date.parse(time.end.instant);
}

function checkStays(t: Trip) {
  const people = idsOf(t.travelers);
  const placesToStay = idsOf(t.activities.filter((a) => a.kind === "stay"));
  for (const s of t.stays) {
    const options = s.options.map((o) => o.activityId);
    if (s.travelerIds && (s.travelerIds.some((id) => !people.has(id)) || repeats(s.travelerIds)))
      throw new RecordError(s, "Check the travelers on this stay.");
    if (
      (s.primaryActivityId ? !options.includes(s.primaryActivityId) : options.length < 2) ||
      options.some((id) => !placesToStay.has(id)) ||
      repeats(options) ||
      s.bookings.some((b) => !options.includes(b.activityId)) ||
      repeats(s.bookings.map((b) => b.activityId))
    )
      throw new RecordError(s, "Check the properties and reservations for this stay.");
    if (!during(t)(s.checkIn) || s.checkOut <= s.checkIn || s.checkOut > addDays(t.endDate, 1))
      throw new RecordError(
        s,
        "Choose a check-in during the trip and a later checkout by " +
          formatDate(addDays(t.endDate, 1)) +
          ".",
      );
  }
}

function checkNights(t: Trip) {
  const people = idsOf(t.travelers);
  const overrides = new Set<string>();
  for (const night of t.nightOverrides) {
    const key = JSON.stringify([night.day, night.travelerId]);
    if (!during(t)(night.day) || (night.travelerId && !people.has(night.travelerId)) || overrides.has(key))
      throw new RecordError(night, "Check the traveler and date for this overnight override.");
    overrides.add(key);
  }
}
