import { addDays, formatDate } from "./dates";
import { pendingArrival } from "./journeys";
import { attendees, visitPath } from "./people";
import { type Collection, collections, type Trip, tripSchema } from "./schema";
import { clockFields, fitsSplit, localEndpoint, timeOverlaps } from "./time";
import { stayOptions, transportModes } from "./trip";

export class SplitWindowError extends Error {
  constructor() {
    super(
      "Keep this visit within its separate plans, change their time or share the visit with everyone first.",
    );
    this.name = "SplitWindowError";
  }
}

function validateSplits(t: Trip, recordIds: Set<string>) {
  const travelerIds = new Set(t.travelers.map((traveler) => traveler.id));
  const visits = new Map(t.visits.map((visit) => [visit.id, visit]));
  const assignedVisits = new Set<string>();
  for (const [index, split] of t.splits.entries()) {
    const { date } = clockFields(split.time);
    const end = localEndpoint(split.time.end);
    if (date < t.startDate || date > t.endDate || end.date > addDays(t.endDate, 1))
      throw Error("Choose a time for separate plans within the trip.");
    if (t.splits.slice(0, index).some((other) => timeOverlaps(other.time, split.time)))
      throw Error(
        "These times overlap other separate plans. Use the same period or choose a different time.",
      );
    const people = new Set<string>();
    const names = new Set<string>();
    for (const path of split.paths) {
      const name = path.name.trim().toLowerCase();
      if (names.has(name) || recordIds.has(path.id))
        throw Error("Give each path a distinct name and identity.");
      names.add(name);
      recordIds.add(path.id);
      for (const id of path.travelerIds) {
        if (!travelerIds.has(id) || people.has(id))
          throw Error("Each traveler can follow only one of the separate plans.");
        people.add(id);
      }
      for (const id of path.visitIds) {
        const visit = visits.get(id);
        if (
          !visit ||
          assignedVisits.has(id) ||
          visit.holds ||
          visit.parentId ||
          (!fitsSplit(split.time, visit.time) &&
            !(visit.attendance?.crossing && timeOverlaps(split.time, visit.time)))
        )
          throw new SplitWindowError();
        if (visit.attendance) {
          const { include, exclude } = visit.attendance;
          const ids = [...include, ...exclude];
          if (
            new Set(ids).size !== ids.length ||
            ids.some((i) => !travelerIds.has(i)) ||
            !attendees(t, visit, path).length
          )
            throw Error("Check who is attending this visit. Choose at least one traveler.");
        }
        assignedVisits.add(id);
      }
    }
    if (people.size < travelerIds.size)
      throw Error("Each traveler needs a place in every set of separate plans.");
  }
  if (t.visits.some((v) => v.attendance && !assignedVisits.has(v.id)))
    throw Error("Only visits in a separate plan can have attendance exceptions.");
}

export function validateTrip(value: unknown): Trip {
  const parsed = tripSchema.safeParse(value);
  if (!parsed.success)
    throw Error(parsed.error.issues.map((i) => i.path.join(".") + " " + i.message).join(", "));
  checkReferences(parsed.data);
  return parsed.data;
}

function checkReferences(t: Trip) {
  const seen = new Set<string>();
  for (const k of collections)
    for (const r of t[k]) {
      if (r.tripId !== t.id || seen.has(r.id)) throw Error("Invalid or duplicate trip record.");
      seen.add(r.id);
    }
  validateSplits(t, seen);
  const ids = (k: Collection) => new Set(t[k].map((r) => r.id));
  const activities = ids("activities"),
    regions = ids("regions"),
    parents = new Set(t.visits.filter((v) => v.holds).map((v) => v.id));
  const modes = new Set(transportModes(t).map((a) => a.id));
  const dayOk = (d: string) => d >= t.startDate && d <= t.endDate;
  if (t.endDate < t.startDate) throw Error("Check the trip dates.");
  for (const a of t.activities) if (a.regionId && !regions.has(a.regionId)) throw Error("Unknown region.");
  for (const i of t.dayIdeas)
    if (
      !activities.has(i.activityId) ||
      (i.placement.kind === "day" ? !dayOk(i.placement.date) : !parents.has(i.placement.parentId))
    )
      throw Error("Invalid day suggestion.");
  for (const v of t.visits) {
    const p = v.plan;
    if (!!v.route !== (p.kind === "activity" && modes.has(p.activityId)))
      throw Error("Transport needs a route, and only transport can have one.");
    if (v.flightTime && (!v.route || p.kind !== "activity"))
      throw Error("Flight times need a transport route.");
    if (v.flightTime && !dayOk(localEndpoint(v.time.end).date))
      throw Error("The landing falls outside the trip dates. Extend the trip to include the arrival day.");
    if (
      v.route &&
      (localEndpoint(v.time.end).date < t.startDate || localEndpoint(v.time.end).date > addDays(t.endDate, 1))
    )
      throw Error("The arrival falls outside this trip. Extend the trip to include it.");
    if (v.bookings.some((b) => b.ticketTime) && localEndpoint(v.time.end).date > addDays(t.endDate, 1))
      throw Error("The booking ends outside this trip. Check the end date or extend the trip.");
    const candidates = p.kind === "choice" ? p.candidateActivityIds : [p.activityId];
    if (
      candidates.some((i) => !activities.has(i)) ||
      new Set(candidates).size !== candidates.length ||
      (p.kind === "choice" && p.primaryActivityId !== null && !candidates.includes(p.primaryActivityId)) ||
      v.bookings.some((b) => !candidates.includes(b.activityId))
    )
      throw Error("Check the activities and bookings for this visit.");
    if (v.holds && (v.parentId || v.route || p.kind !== "activity"))
      throw Error("Only one activity on the main agenda can be a parent activity.");
    if (
      (v.parentId && !parents.has(v.parentId)) ||
      !dayOk(
        v.route && v.time.start.localZone
          ? localEndpoint({ ...v.time.start, zone: v.time.start.localZone }).date
          : clockFields(v.time).date,
      )
    )
      throw Error("This visit falls outside its trip or has an unknown parent activity.");
  }
  const people = ids("travelers");
  const assigned = new Set<string>();
  for (const j of t.journeys) {
    let earliest = -Infinity;
    for (const leg of j.legs) {
      if (
        leg.travelerIds &&
        (new Set(leg.travelerIds).size !== leg.travelerIds.length ||
          leg.travelerIds.some((id) => !people.has(id)))
      )
        throw Error("Check who’s on this transport.");
      if (assigned.has(leg.id)) throw Error("Each part can belong to only one route.");
      assigned.add(leg.id);
      const pending = leg.pending;
      if (pending) {
        const mode = t.activities.find((a) => a.id === pending.activityId);
        if (
          seen.has(leg.id) ||
          !dayOk(pending.date) ||
          pending.arrivalDate < t.startDate ||
          mode?.kind !== "transport" ||
          pending.arrivalDate > addDays(t.endDate, mode.subcategory === "Flight" ? 0 : 1) ||
          (pending.booking && pending.booking.activityId !== pending.activityId)
        )
          throw Error("Check the date, mode and booking for this untimed transport.");
        earliest = pendingArrival(earliest, pending);
        seen.add(leg.id);
        continue;
      }
      const visit = t.visits.find((v) => v.id === leg.id);
      if (!visit?.route || visit.parentId || visitPath(t, leg.id))
        throw Error("Choose scheduled transport for this route.");
      if (Date.parse(visit.time.start.instant) < earliest)
        throw Error(visit.route.from + " → " + visit.route.to + " leaves before the previous arrival.");
      earliest = Date.parse(visit.time.end.instant);
    }
  }
  if (t.visits.some((v) => v.route && !assigned.has(v.id)))
    throw Error("Add this transport as part of a journey.");
  const hotels = new Set(t.activities.filter((a) => a.kind === "hotel").map((a) => a.id));
  for (const s of t.stays) {
    const options = stayOptions(s).map((o) => o.activityId);
    if (
      s.travelerIds?.some((id) => !people.has(id)) ||
      (s.travelerIds && new Set(s.travelerIds).size !== s.travelerIds.length)
    )
      throw Error("Check the travelers on this stay.");
    if (
      !options.includes(s.activityId) ||
      options.some((id) => !hotels.has(id)) ||
      new Set(options).size !== options.length ||
      (s.comparing && options.length < 2) ||
      s.bookings.some((b) => !options.includes(b.activityId)) ||
      new Set(s.bookings.map((b) => b.activityId)).size !== s.bookings.length
    )
      throw Error("Check the properties and reservations for this stay.");
    if (!dayOk(s.checkIn) || s.checkOut <= s.checkIn || s.checkOut > addDays(t.endDate, 1))
      throw Error(
        "Choose a check-in during the trip and a later checkout by " +
          formatDate(addDays(t.endDate, 1)) +
          ".",
      );
  }
  const overrides = new Set<string>();
  for (const night of t.nightOverrides) {
    const key = JSON.stringify([night.day, night.travelerId]);
    if (!dayOk(night.day) || (night.travelerId && !people.has(night.travelerId)) || overrides.has(key))
      throw Error("Check the traveler and date for this overnight override.");
    overrides.add(key);
  }
}
