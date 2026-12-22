import { Temporal } from "@js-temporal/polyfill";
import { z } from "zod";
import * as legacy from "./legacy";
import { zoneName } from "./timeZones";

export const { newId, formatDate, formatTime, timeMinutes, tripDays, daysBetween, addDays, itemTitle } =
  legacy;
export type Category = legacy.Category;
export type Item = legacy.Item & {
  kind?: "activity" | "idea" | "visit" | "stay" | "block";
  activityId?: string;
  /** Named candidates removed from a new draft still belong to the library. */
  libraryOnlyOptions?: NonNullable<legacy.Item["options"]>;
  optionBookings?: TimedVisit["bookings"];
  // Derived for private editors only. A reservation can outlive a change of plan.
  mismatchedBookings?: TimedVisit["bookings"];
  reservedStay?: Pick<HotelStay, "checkIn" | "checkOut">;
  ticketTime?: TimeRange;
  /** Set only when applying the dates on a confirmation to the agenda. */
  useTicketTime?: boolean;
  agendaZone?: string;
  departure?: TimeRange["start"];
  arrival?: TimeRange["end"];
  landing?: TimeRange["end"];
  subcategory?: string;
  subRegion?: string;
  suggestedDuration?: number;
  route?: { from: string; to: string };
  region?: string;
  tags?: string[];
  blockId?: string | null;
  pathId?: string | null;
  attendeeIds?: string[];
  unusualAttendance?: boolean;
  crossing?: boolean;
  comparing?: boolean;
  policyIn?: string;
  policyOut?: string;
  activityNotes?: string;
  conflict?: boolean;
  conflictIds?: string[];
  bookedActivityId?: string;
  bookingReference?: string;
};
const text = z.string();
const id = text.min(1);
export const accountName = z.object({
  first: id,
  last: text,
  preferred: text,
  name: id,
  revision: z.number().int().nonnegative(),
});
export type AccountName = z.infer<typeof accountName>;
const label = z.object({ id, name: id, initial: text });
const member = z.object({ id: z.uuid(), name: id, email: text, travelerId: id.nullable() });
export const workspaceIdentity = z.object({
  automatic: z.boolean(),
  labels: z.array(label),
  members: z.array(member).optional(),
});
export type WorkspaceIdentity = z.infer<typeof workspaceIdentity>;

// Keep presentation out of the trip snapshot. Reserve guest names before
// adding initials, then distinguish identical initials and single names.
export function itineraryNames(trip: Trip, labels: WorkspaceIdentity["labels"] = []) {
  const names = new Map<string, string>();
  const used = new Set(
    trip.travelers.filter((t) => !labels.some((l) => l.id === t.id)).map((t) => t.name.toLowerCase()),
  );
  for (const t of trip.travelers) {
    const person = labels.find((l) => l.id === t.id);
    if (!person) continue;
    const key = person.name.toLowerCase();
    const duplicate = used.has(key) || labels.some((l) => l.id !== t.id && l.name.toLowerCase() === key);
    const base = duplicate && person.initial ? person.name + " " + person.initial + "." : person.name;
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = base + " " + n;
    names.set(t.id, name);
    used.add(name.toLowerCase());
  }
  return names;
}

// Returned alongside a private trip, never part of its editable document.
const travelerAccess = z.object({
  selfId: id.nullable(),
  linkedIds: z.array(id),
  prompt: z.boolean(),
});
export type TravelerAccess = z.infer<typeof travelerAccess>;
export function validTravelerAccess(trip: Trip, value: unknown): value is TravelerAccess {
  const access = travelerAccess.safeParse(value).data;
  return (
    !!access &&
    new Set(access.linkedIds).size === access.linkedIds.length &&
    access.linkedIds.every((key) => trip.travelers.some((person) => person.id === key)) &&
    (!access.selfId || (access.linkedIds.includes(access.selfId) && !access.prompt))
  );
}

export const travelerAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("dismiss") }),
  z.object({ action: z.literal("assign"), id, account: z.uuid() }),
  z.object({ action: z.literal("claim"), id }),
  z.object({ action: z.literal("switch"), id, from: id }),
  z.object({ action: z.literal("unlink"), id }),
  z.object({ action: z.literal("create"), name: text.trim().min(1) }),
  z.object({ action: z.literal("delete"), id, confirmBookings: z.boolean() }),
]);
export type TravelerAction = z.infer<typeof travelerAction>;

const date = z.iso.date();
// Creating a formatter is slow, and a trip repeats the same few zones.
const knownZones = new Set<string>();
const zone = text.refine((s) => {
  if (knownZones.has(s)) return true;
  try {
    new Intl.DateTimeFormat("en", { timeZone: s });
    knownZones.add(s);
    return true;
  } catch {
    return false;
  }
}, "Unknown time zone");
const row = z.object({ id, tripId: id, revision: z.number().int().positive() });
const named = row.extend({ name: text.trim().min(1) });
const endpoint = z.object({
  instant: z.iso.datetime(),
  zone,
  localZone: zone.optional(),
});
const range = z
  .object({ start: endpoint, end: endpoint, displayDay: date.optional() })
  .refine((r) => Date.parse(r.end.instant) > Date.parse(r.start.instant), "End must follow start");
export const DEFAULT_VISIT_DURATION = 60;
export const MAX_SUGGESTED_DURATION = 1439;
const activity = row.extend({
  name: text.trim().min(1),
  kind: z.enum(["activity", "food", "transport", "hotel"]),
  subcategory: text.trim().min(1).optional(),
  subRegion: text.trim().min(1).optional(),
  suggestedDuration: z.number().int().min(1).max(MAX_SUGGESTED_DURATION).optional(),
  regionId: id.nullable(),
  categoryIds: z.array(id),
  address: text.optional(),
  website: text.optional(),
  policyIn: z.iso.time({ precision: -1 }).optional(),
  policyOut: z.iso.time({ precision: -1 }).optional(),
  notes: text.optional(),
});
const idea = row.extend({
  notes: text.optional(),
  activityId: id,
  order: z.number().int(),
  placement: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("day"), date }),
    z.object({ kind: z.literal("region"), blockId: id }),
  ]),
});
const plan = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("activity"), activityId: id }),
  z.object({
    kind: z.literal("choice"),
    label: text.trim().min(1),
    candidateActivityIds: z.array(id).min(1),
    primaryActivityId: id.nullable(),
  }),
]);
const booking = z.object({
  activityId: id,
  reference: text.optional(),
  ticketTime: range.optional(),
});
const route = z.object({ from: text.trim().min(1), to: text.trim().min(1) });
// Timed legs refer to the existing visit by ID. Before scheduling, the same
// ID and its private details live here, without a placeholder calendar event.
const journey = row.extend({
  legs: z
    .array(
      z.object({
        travelerIds: z.array(id).min(1).optional(),
        id,
        service: text.optional(),
        seat: text.optional(),
        duration: z.number().int().positive().optional(),
        reservedRoute: route.optional(),
        pending: z
          .object({
            activityId: id,
            route,
            date,
            arrivalDate: date,
            departureZone: zone,
            arrivalZone: zone,
            notes: text.optional(),
            booking: booking.optional(),
          })
          .optional(),
      }),
    )
    .min(1),
});
export type Journey = z.infer<typeof journey>;
export type JourneyLeg = Journey["legs"][number];
const visit = row.extend({
  // Membership stays dynamic. Only explicit departures from the host plan live here.
  attendance: z
    .object({
      include: z.array(id),
      exclude: z.array(id),
      crossing: z.boolean().optional(),
    })
    .optional(),
  flightTime: range.optional(),
  route: route.optional(),
  plan,
  time: range,
  regionBlockId: id.nullable(),
  notes: text.optional(),
  bookings: z.array(booking),
});
const block = row.extend({
  title: text.trim().min(1),
  regionId: id,
  time: range,
});
const dates = z.object({ checkIn: date, checkOut: date }).refine((d) => d.checkIn < d.checkOut);
const stayOption = z.object({
  activityId: id,
  quote: z
    .object({
      amount: z.number().nonnegative(),
      basis: z.enum(["nightly", "total"]),
      currency: text.regex(/^[A-Z]{3}$/),
      fees: z.enum(["included", "extra", "unknown"]),
      dates,
    })
    .optional(),
  deadline: date.optional(),
  link: z.url({ protocol: /^https?$/ }).optional(),
  notes: text.optional(),
});
export type StayOption = z.infer<typeof stayOption>;
const nightOverride = row.extend({
  day: date,
  travelerId: id.optional(),
  status: z.enum(["No accommodation needed", "Needs accommodation", "In transit"]),
  reason: text.optional(),
});
export type NightOverride = z.infer<typeof nightOverride>;
const stay = row.extend({
  // activityId is the chosen property, or the first candidate while undecided.
  comparing: z.boolean().optional(),
  options: z.array(stayOption).min(1).optional(),
  travelerIds: z.array(id).min(1).optional(),
  arrival: z.iso.time({ precision: -1 }).optional(),
  departure: z.iso.time({ precision: -1 }).optional(),
  activityId: id,
  checkIn: date,
  checkOut: date,
  notes: text.optional(),
  bookings: z.array(booking.extend({ reserved: dates.optional() })),
});
const split = row.extend({
  title: text.trim().min(1),
  time: range,
  paths: z
    .array(
      z.object({
        id,
        name: text.trim().min(1),
        travelerIds: z.array(id),
        visitIds: z.array(id),
      }),
    )
    .min(2, "A split needs at least two paths."),
});
export type Split = z.infer<typeof split>;
export type Path = Split["paths"][number];
export type Traveler = Trip["travelers"][number];
const tripSchema = z.object({
  schemaVersion: z.literal(2),
  id,
  title: text.trim().min(1),
  destination: text,
  startDate: date,
  endDate: date,
  timeZone: zone,
  activities: z.array(activity),
  dayIdeas: z.array(idea),
  visits: z.array(visit),
  blocks: z.array(block),
  stays: z.array(stay),
  journeys: z.array(journey),
  nightOverrides: z.array(nightOverride),
  regions: z.array(named),
  categories: z.array(named),
  travelers: z.array(named),
  splits: z.array(split),
});
export type SavedActivity = z.infer<typeof activity>;
export type TimedVisit = z.infer<typeof visit>;
export type HotelStay = z.infer<typeof stay>;

export function stayOptions(s: HotelStay): StayOption[] {
  return s.options ?? [{ activityId: s.activityId }];
}
export function stayStatus(s: HotelStay) {
  if (s.comparing) return `Comparing · ${stayOptions(s).length} options`;
  return s.bookings.some((b) => b.activityId === s.activityId) ? "Booked" : "Planned";
}
export function differentStayDates(s: HotelStay, id = s.activityId) {
  const dates = s.bookings.find((b) => b.activityId === id)?.reserved;
  return dates && (dates.checkIn !== s.checkIn || dates.checkOut !== s.checkOut) ? dates : undefined;
}
export function differentTicketTime(ticket: TimeRange, plan: TimeRange) {
  return (
    Date.parse(ticket.start.instant) !== Date.parse(plan.start.instant) ||
    Date.parse(ticket.end.instant) !== Date.parse(plan.end.instant)
  );
}
export function staysFor(trip: Trip, person?: string) {
  return trip.stays.filter((s) => !person || !s.travelerIds || s.travelerIds.includes(person));
}

export function savedTransportModes(trip: Trip): SavedActivity[] {
  const legacyLegs = new Set<string>();
  const routedModes = new Set<string>();
  for (const visit of trip.visits) {
    if (visit.plan.kind !== "activity") continue;
    (visit.route ? routedModes : legacyLegs).add(visit.plan.activityId);
  }
  return trip.activities.filter(
    (activity) =>
      activity.kind === "transport" && (!legacyLegs.has(activity.id) || routedModes.has(activity.id)),
  );
}
export type TimeRange = z.infer<typeof range>;
export type Trip = z.infer<typeof tripSchema>;
export const collections = [
  "activities",
  "dayIdeas",
  "visits",
  "blocks",
  "stays",
  "journeys",
  "nightOverrides",
  "regions",
  "categories",
  "travelers",
  "splits",
] as const;
export type Collection = (typeof collections)[number];
type Metadata = Pick<Trip, "id" | "title" | "destination" | "startDate" | "endDate" | "timeZone">;
export function emptyTrip({ id, title, destination, startDate, endDate, timeZone }: Metadata): Trip {
  return {
    id,
    title,
    destination,
    startDate,
    endDate,
    timeZone,
    schemaVersion: 2,
    activities: [],
    dayIdeas: [],
    visits: [],
    blocks: [],
    stays: [],
    journeys: [],
    nightOverrides: [],
    regions: [],
    categories: [],
    travelers: [],
    splits: [],
  };
}
export function newRow(trip: Trip, key = newId()) {
  return { id: key, tripId: trip.id, revision: 1 };
}
export function reusableActivities(trip: Trip): SavedActivity[] {
  const routines = [
    ["break", "Break", 30],
    ["freshen-up", "Freshen Up", 30],
    ["check-in", "Check In", 15],
    ["check-out", "Check Out", 15],
  ] as const;
  return routines.map(([key, name, minutes]) => {
    const id = `reusable-activity-${key}`;
    const saved = trip.activities.find((activity) => activity.id === id);
    if (saved) return { ...saved, suggestedDuration: saved.suggestedDuration ?? minutes };
    return {
      suggestedDuration: minutes,
      ...newRow(trip, id),
      name,
      kind: "activity",
      regionId: null,
      categoryIds: [],
    };
  });
}
export function instantAt(day: string, clock: string, tz: string) {
  const minutes = timeMinutes(clock);
  const d = Temporal.PlainDate.from(day).add({
    days: Math.floor(minutes / 1440),
  });
  return d
    .toZonedDateTime({
      timeZone: tz,
      plainTime: { hour: Math.floor(minutes / 60) % 24, minute: minutes % 60 },
    })
    .toInstant()
    .toString();
}
export function makeRange(
  day: string,
  clock: string,
  end: string | null,
  tz: string,
  duration = DEFAULT_VISIT_DURATION,
): TimeRange {
  const start = instantAt(day, clock, tz);
  let endInstant = end
    ? instantAt(day, end, tz)
    : Temporal.Instant.from(start).add({ minutes: duration }).toString();
  if (end && Date.parse(endInstant) < Date.parse(start)) endInstant = instantAt(addDays(day, 1), end, tz);
  if (Date.parse(endInstant) <= Date.parse(start)) throw Error("End time must follow the start time.");
  return {
    start: { instant: start, zone: tz },
    end: { instant: endInstant, zone: tz },
    ...(timeMinutes(clock) >= 1440 ? { displayDay: day } : {}),
  };
}
// The agenda asks for the same few hundred local times on every redraw, and
// each conversion is slow. The answer for an instant in a zone never changes.
const localTimes = new Map<string, { date: string; time: string }>();
function localTime(instant: string, zone: string) {
  const key = instant + zone;
  let known = localTimes.get(key);
  if (!known) {
    const local = Temporal.Instant.from(instant).toZonedDateTimeISO(zone);
    known = {
      date: local.toPlainDate().toString(),
      time: local.toPlainTime().toString({ smallestUnit: "minute" }),
    };
    if (localTimes.size >= 5000) localTimes.clear();
    localTimes.set(key, known);
  }
  return known;
}
export function clockFields(t: TimeRange) {
  const start = localTime(t.start.instant, t.start.zone);
  const end = localTime(t.end.instant, t.start.zone);
  const day = t.displayDay ?? start.date;
  const clock = ({ date, time }: typeof start) =>
    String(daysBetween(day, date) * 24 + Number(time.slice(0, 2))).padStart(2, "0") + time.slice(2);
  return { date: day, time: clock(start), endTime: clock(end) };
}
export function localEndpoint(endpoint: TimeRange["start"]) {
  return { ...localTime(endpoint.instant, endpoint.zone), zone: endpoint.zone };
}

export function endpointLabel(endpoint: TimeRange["start"]) {
  const { date, time, zone } = localEndpoint(endpoint);
  return `${formatDate(date)} · ${formatTime(time)} · ${zoneName(zone)}`;
}

export function elapsedTime(start: TimeRange["start"], end: TimeRange["end"]) {
  const minutes = Math.round((Date.parse(end.instant) - Date.parse(start.instant)) / 60_000);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return [hours && `${hours}h`, (remainder || !hours) && `${remainder}m`].filter(Boolean).join(" ");
}

export function ticketEndpoint(day: string, time: string, zone: string, later = false) {
  if (!legacy.isCalendarDate(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
    throw Error("Enter the local date and time at each end.");
  const local = Temporal.PlainDateTime.from(day + "T" + time);
  const zoned = local.toZonedDateTime(zone, {
    disambiguation: later ? "later" : "earlier",
  });
  if (!zoned.toPlainDateTime().equals(local))
    throw Error(
      `${day} at ${time} does not exist in ${zone} because the clocks change. Check the confirmation.`,
    );
  return { instant: zoned.toInstant().toString(), zone };
}

/** A flight changes the itinerary clock at its scheduled arrival instant. */
export function flightLandings(trip: Trip, excludeVisit?: string, person?: string) {
  const modes = new Set(
    trip.activities.filter((a) => a.kind === "transport" && a.subcategory === "Flight").map((a) => a.id),
  );
  return trip.visits
    .filter((v) => {
      if (v.id === excludeVisit || !v.route || v.plan.kind !== "activity" || !modes.has(v.plan.activityId))
        return false;
      const ids = passengers(trip, v.id);
      return !ids || (person && ids.includes(person));
    })
    .map((v) => v.time.end)
    .sort((a, b) => Date.parse(a.instant) - Date.parse(b.instant));
}

export function zoneAtInstant(initialZone: string, landings: TimeRange["end"][], instant: string) {
  return landings.findLast((end) => Date.parse(end.instant) <= Date.parse(instant))?.zone ?? initialZone;
}

export function zoneForClock(trip: Trip, date: string, time: string, landings = flightLandings(trip)) {
  // On a repeated local date, the most recent applicable landing owns the clock.
  for (let i = landings.length - 1; i >= 0; i--) {
    const end = landings[i];
    if (Date.parse(instantAt(date, time, end.zone)) >= Date.parse(end.instant)) return end.zone;
  }
  return trip.timeZone;
}

export function shiftRange(t: TimeRange, ms: number): TimeRange {
  const start = Temporal.Instant.from(t.start.instant).add({
    milliseconds: ms,
  });
  const end = Temporal.Instant.from(t.end.instant).add({ milliseconds: ms });
  const delta = daysBetween(
    Temporal.Instant.from(t.start.instant).toZonedDateTimeISO(t.start.zone).toPlainDate().toString(),
    start.toZonedDateTimeISO(t.start.zone).toPlainDate().toString(),
  );
  return {
    start: { ...t.start, instant: start.toString() },
    end: { ...t.end, instant: end.toString() },
    ...(t.displayDay ? { displayDay: addDays(t.displayDay, delta) } : {}),
  };
}
export function timeOverlaps(a: TimeRange, b: TimeRange) {
  return (
    Date.parse(a.start.instant) < Date.parse(b.end.instant) &&
    Date.parse(b.start.instant) < Date.parse(a.end.instant)
  );
}
export function fitsSplit(window: TimeRange, time: TimeRange) {
  return (
    Date.parse(window.start.instant) <= Date.parse(time.start.instant) &&
    Date.parse(time.end.instant) <= Date.parse(window.end.instant)
  );
}

export function pathFor(split: Split, travelerId: string) {
  return split.paths.find((p) => p.travelerIds.includes(travelerId) || p.id === travelerId);
}

export function visitPath(trip: Trip, id: string) {
  return trip.splits.flatMap((s) => s.paths).find((p) => p.visitIds.includes(id));
}

// Older transport visits remain valid independent journeys. Materialize the
// group only on edit, so reading an old document never changes its revisions.
export function journeysFor(t: Trip, person?: string): Journey[] {
  const linked = new Set(t.journeys.flatMap((j) => j.legs.map((l) => l.id)));
  const modes = new Set(t.activities.filter((a) => a.kind === "transport").map((a) => a.id));
  const legacy = t.visits.filter(
    (v) =>
      !linked.has(v.id) &&
      v.plan.kind === "activity" &&
      modes.has(v.plan.activityId) &&
      (!person || !visitPath(t, v.id) || attendees(t, v).includes(person)),
  );
  return [
    ...t.journeys
      .map((j) => ({
        ...j,
        legs: j.legs.filter((l) => !person || !l.travelerIds || l.travelerIds.includes(person)),
      }))
      .filter((j) => j.legs.length),
    ...legacy.map((v) => ({
      ...newRow(t, v.id),
      legs: [{ id: v.id, travelerIds: visitPath(t, v.id) ? attendees(t, v) : undefined }],
    })),
  ];
}

export function transportLeg(t: Trip, leg: JourneyLeg) {
  const pending = leg.pending;
  const visit = pending ? undefined : t.visits.find((v) => v.id === leg.id);
  const activityId =
    pending?.activityId ?? (visit?.plan.kind === "activity" ? visit.plan.activityId : undefined);
  const mode = t.activities.find((a) => a.id === activityId)!;
  const start = visit?.time.start;
  const departure = start && {
    ...start,
    zone: start.localZone ?? visit?.flightTime?.start.zone ?? start.zone,
  };
  const arrival = visit?.time.end;
  const route = pending?.route ?? visit?.route;
  return {
    ...leg,
    mode,
    departure,
    arrival,
    route,
    date: pending?.date ?? localEndpoint(departure!).date,
    booking: pending?.booking ?? visit?.bookings[0],
    ticket:
      pending?.booking?.ticketTime ??
      visit?.bookings[0]?.ticketTime ??
      visit?.flightTime ??
      (visit?.bookings.length ? { start: departure!, end: arrival! } : undefined),
    notes: pending?.notes ?? visit?.notes ?? "",
    label: route ? route.from + " → " + route.to : mode.name,
  };
}

export function passengers(trip: Trip, visitId: string) {
  for (const j of trip.journeys) {
    const leg = j.legs.find((l) => l.id === visitId);
    if (leg) return leg.travelerIds;
  }
}

export function attendees(trip: Trip, visit: TimedVisit, path = visitPath(trip, visit.id)) {
  if (!path) return passengers(trip, visit.id) ?? trip.travelers.map((t) => t.id);
  const { include = [], exclude = [] } = visit.attendance ?? {};
  return [...new Set([...path.travelerIds.filter((id) => !exclude.includes(id)), ...include])];
}

export function samePeople(a: string[], b: string[]) {
  return a.length === b.length && a.every((id) => b.includes(id));
}

export function travelerNames(trip: Trip, ids: string[], self?: string, labels?: Map<string, string>) {
  return ids
    .map((id) => (id === self ? "You" : (labels?.get(id) ?? trip.travelers.find((t) => t.id === id)?.name)))
    .filter(Boolean)
    .join(", ");
}

export function activityVisit(trip: Trip, visit: TimedVisit) {
  const plan = visit.plan;
  return (
    !visit.regionBlockId &&
    !visit.route &&
    (plan.kind === "choice" || trip.activities.find((a) => a.id === plan.activityId)?.kind !== "transport")
  );
}

/** A visit in separate plans no longer fits their time. */
export class SplitWindowError extends Error {
  constructor() {
    super("Keep this visit in the split window, adjust the split or share the visit with everyone first.");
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
      throw Error("Choose a split window within the trip.");
    if (t.splits.slice(0, index).some((other) => timeOverlaps(other.time, split.time)))
      throw Error("These times overlap another split. Use the same period or choose a different time.");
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
          throw Error("Each traveler can follow one path per split.");
        people.add(id);
      }
      for (const id of path.visitIds) {
        const visit = visits.get(id);
        if (
          !visit ||
          assignedVisits.has(id) ||
          visit.regionBlockId ||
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
  }
  if (t.visits.some((v) => v.attendance && !assignedVisits.has(v.id)))
    throw Error("Only visits in a separate plan can have attendance exceptions.");
}
// A pending leg has a window, never an agenda instant. Propagate the
// earliest feasible arrival only to reject impossible date sequences.
// Use local midnights, since travel days do not all last 24 hours.
export function pendingArrival(
  previous: number,
  leg: Pick<NonNullable<JourneyLeg["pending"]>, "date" | "arrivalDate" | "departureZone" | "arrivalZone">,
) {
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

export function validateTrip(t: Trip) {
  const parsed = tripSchema.safeParse(t);
  if (!parsed.success)
    throw Error(parsed.error.issues.map((i) => i.path.join(".") + " " + i.message).join(", "));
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
    tags = ids("categories"),
    blocks = ids("blocks");
  const dayOk = (d: string) => d >= t.startDate && d <= t.endDate;
  if (t.endDate < t.startDate) throw Error("Check the trip dates.");
  for (const a of t.activities)
    if ((a.regionId && !regions.has(a.regionId)) || a.categoryIds.some((i) => !tags.has(i)))
      throw Error("Unknown region or category.");
  for (const b of t.blocks)
    if (!regions.has(b.regionId) || !dayOk(clockFields(b.time).date))
      throw Error("Check the outing’s day and region.");
  for (const i of t.dayIdeas)
    if (
      !activities.has(i.activityId) ||
      (i.placement.kind === "day" ? !dayOk(i.placement.date) : !blocks.has(i.placement.blockId))
    )
      throw Error("Invalid day suggestion.");
  for (const v of t.visits) {
    const p = v.plan;
    if (
      v.route &&
      (p.kind !== "activity" || !t.activities.some((a) => a.id === p.activityId && a.kind === "transport"))
    )
      throw Error("A route must belong to transport.");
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
    if (
      (v.regionBlockId && !blocks.has(v.regionBlockId)) ||
      !dayOk(
        v.route && v.time.start.localZone
          ? localEndpoint({ ...v.time.start, zone: v.time.start.localZone }).date
          : clockFields(v.time).date,
      )
    )
      throw Error("This visit falls outside its trip or has an unknown outing.");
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
      if (!visit?.route || visit.regionBlockId || visitPath(t, leg.id))
        throw Error("Choose scheduled transport for this route.");
      if (Date.parse(visit.time.start.instant) < earliest)
        throw Error(visit.route.from + " → " + visit.route.to + " leaves before the previous arrival.");
      earliest = Date.parse(visit.time.end.instant);
    }
  }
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
export function isTrip(value: unknown): value is Trip {
  try {
    validateTrip(value as Trip);
    return true;
  } catch {
    return false;
  }
}
export function libraryItem(t: Trip, a: SavedActivity): Item {
  return {
    id: a.id,
    activityId: a.id,
    kind: "activity",
    title: a.name,
    policyIn: a.policyIn,
    policyOut: a.policyOut,
    category: a.kind,
    subcategory: a.subcategory,
    subRegion: a.subRegion,
    suggestedDuration: a.suggestedDuration,
    location: a.address || "",
    notes: a.notes || "",
    activityNotes: a.notes || "",
    url: a.website || "",
    region: t.regions.find((r) => r.id === a.regionId)?.name || "",
    tags: t.categories.filter((c) => a.categoryIds.includes(c.id)).map((c) => c.name),
    date: null,
    time: null,
    endTime: null,
    endDate: null,
    booked: false,
  };
}
export function agendaItems(t: Trip, travelerId?: string): Item[] {
  // Every entry is compared with every other one, so read each time once.
  const spans = new Map<TimeRange, [number, number]>();
  const span = (t: TimeRange) => {
    let known = spans.get(t);
    if (!known) spans.set(t, (known = [Date.parse(t.start.instant), Date.parse(t.end.instant)]));
    return known;
  };
  const overlaps = (a: TimeRange, b: TimeRange) => span(a)[0] < span(b)[1] && span(b)[0] < span(a)[1];
  const visitPaths = new Map<string, Split["paths"][number]>();
  for (const split of t.splits)
    for (const path of split.paths) for (const id of path.visitIds) visitPaths.set(id, path);
  const individual = new Set(t.journeys.flatMap((j) => j.legs.filter((l) => l.travelerIds).map((l) => l.id)));
  const attendance = new Map(t.visits.map((v) => [v.id, attendees(t, v, visitPaths.get(v.id))]));
  const visibleVisits = travelerId
    ? t.visits.filter(
        (v) =>
          (!visitPaths.has(v.id) && !individual.has(v.id)) ||
          visitPaths.get(v.id)?.id === travelerId ||
          attendance.get(v.id)!.includes(travelerId),
      )
    : t.visits;
  // A personal landing changes the instant of a flexible local visit for
  // that passenger alone. Compare connections against that same clock,
  // including when an editor checks conflicts for the group as a whole.
  const clocks = new Map<string, TimeRange["end"][]>();
  const projected = new Map<string, Map<string, TimeRange>>();
  for (const v of visibleVisits) {
    if (!v.flightTime || !individual.has(v.id)) continue;
    for (const person of attendance.get(v.id)!) {
      if (clocks.has(person) || (travelerId && person !== travelerId)) continue;
      const landings = flightLandings(t, undefined, person);
      clocks.set(person, landings);
      const schedule = new Map<string, TimeRange>();
      for (const other of visibleVisits) {
        if (other.route || other.bookings.length || !activityVisit(t, other)) continue;
        const clock = clockFields(other.time);
        const zone = zoneForClock(t, clock.date, clock.time, landings);
        if (zone !== other.time.start.zone) {
          const start = instantAt(clock.date, clock.time, zone);
          const end = instantAt(clock.date, clock.endTime, zone);
          schedule.set(other.id, { start: { instant: start, zone }, end: { instant: end, zone } });
        }
      }
      projected.set(person, schedule);
    }
  }
  const personal = travelerId ? clocks.get(travelerId) : undefined;
  function visitsOverlap(a: TimedVisit, b: TimedVisit) {
    if (!projected.size) return overlaps(a.time, b.time);
    const common = travelerId
      ? [travelerId]
      : attendance.get(a.id)!.filter((id) => attendance.get(b.id)!.includes(id));
    if (!common.length) return overlaps(a.time, b.time);
    return common.some((person) => {
      const times = projected.get(person);
      return overlaps(times?.get(a.id) ?? a.time, times?.get(b.id) ?? b.time);
    });
  }
  const saved = new Map(t.activities.map((a) => [a.id, libraryItem(t, a)]));
  const base = (id: string) => ({ ...saved.get(id)! });
  const regionItems = t.blocks.map((b): Item => {
    const conflictIds = [
      ...t.blocks.filter((o) => o.id !== b.id && overlaps(o.time, b.time)),
      ...visibleVisits.filter((v) => v.regionBlockId !== b.id && overlaps(v.time, b.time)),
    ].map((row) => row.id);
    return {
      id: b.id,
      kind: "block",
      conflict: conflictIds.length > 0,
      conflictIds,
      title: b.title,
      category: "activity",
      location: "",
      region: t.regions.find((r) => r.id === b.regionId)?.name || "",
      notes: "",
      url: "",
      booked: false,
      endDate: null,
      ...clockFields(b.time),
    };
  });
  const dayIdeas = [...t.dayIdeas]
    .sort((a, b) => a.order - b.order)
    .map((i): Item => {
      const p = i.placement;
      return {
        ...base(i.activityId),
        id: i.id,
        kind: "idea",
        notes: i.notes || "",
        date: p.kind === "day" ? p.date : regionItems.find((b) => b.id === p.blockId)!.date,
        blockId: p.kind === "region" ? p.blockId : null,
      };
    });
  const visits = visibleVisits.map((v): Item => {
    const p = v.plan;
    const aid = p.kind === "activity" ? p.activityId : p.primaryActivityId || p.candidateActivityIds[0];
    const path = visitPaths.get(v.id);
    const attendeeIds = attendance.get(v.id)!;
    const split = t.splits.find((s) => overlaps(s.time, v.time));
    const separate = split && activityVisit(t, v);
    const usual = split && travelerId ? pathFor(split, travelerId) : path;
    const overlappingVisits = visibleVisits.filter((o) => {
      const otherPath = visitPaths.get(o.id);
      return (
        o.id !== v.id &&
        ((!path && !individual.has(v.id)) ||
          (!otherPath && !individual.has(o.id)) ||
          attendeeIds.some((id) => attendance.get(o.id)!.includes(id)) ||
          (!attendeeIds.length && path && path.id === otherPath?.id)) &&
        visitsOverlap(o, v)
      );
    });
    const overlappingBlocks = t.blocks.filter((b) => b.id !== v.regionBlockId && overlaps(b.time, v.time));
    const conflictIds = [...overlappingVisits, ...overlappingBlocks].map((entry) => entry.id);
    const saved = base(aid);
    const transport = p.kind === "activity" && saved.category === "transport";
    let time = v.time;
    let agendaZone = time.start.zone;
    if (personal && !transport) {
      agendaZone = v.bookings.length
        ? zoneAtInstant(t.timeZone, personal, time.start.instant)
        : (projected.get(travelerId!)?.get(v.id)?.start.zone ?? agendaZone);
      if (v.bookings.length && agendaZone !== time.start.zone)
        time = { start: { ...time.start, zone: agendaZone }, end: { ...time.end, zone: agendaZone } };
    }
    return {
      ...saved,
      id: v.id,
      pathId: path?.id,
      attendeeIds,
      unusualAttendance: transport
        ? individual.has(v.id)
        : Boolean(separate && (!usual || !samePeople(attendeeIds, usual.travelerIds))),
      crossing: Boolean(separate && !fitsSplit(split.time, v.time)),
      kind: "visit",
      ...clockFields(time),
      agendaZone,
      ticketTime: v.flightTime ?? v.bookings[0]?.ticketTime ?? (v.bookings.length ? v.time : undefined),
      departure: transport
        ? { ...v.time.start, zone: v.time.start.localZone ?? v.flightTime?.start.zone ?? v.time.start.zone }
        : undefined,
      arrival: transport ? v.time.end : undefined,
      landing: v.route && saved.subcategory === "Flight" ? v.time.end : undefined,
      route: v.route,
      notes: v.notes || "",
      booked: !!v.bookings.length,
      mismatchedBookings: v.bookings.flatMap((b) => {
        const ticketTime = b.ticketTime ?? v.flightTime;
        return ticketTime && differentTicketTime(ticketTime, v.time) ? [{ ...b, ticketTime }] : [];
      }),
      bookingReference: v.bookings[0]?.reference,
      bookedActivityId: v.bookings[0]?.activityId,
      blockId: v.regionBlockId,
      conflict: conflictIds.length > 0,
      conflictIds,
      ...(p.kind === "choice"
        ? {
            title: p.label,
            optionBookings: v.bookings,
            options: p.candidateActivityIds.map((id) => ({
              id,
              title: base(id).title,
            })),
            primaryOptionId: p.primaryActivityId,
          }
        : {}),
    };
  });
  return [
    ...regionItems,
    ...dayIdeas,
    ...visits,
    ...staysFor(t, travelerId).map((s): Item => ({
      ...base(s.activityId),
      id: s.id,
      kind: "stay",
      date: s.checkIn,
      endDate: s.checkOut,
      notes: s.notes || "",
      ...(s.comparing ? { comparing: true, title: stayStatus(s), location: "", url: "", region: "" } : {}),
      attendeeIds: s.travelerIds,
      bookingReference: s.comparing
        ? undefined
        : s.bookings.find((b) => b.activityId === s.activityId)?.reference,
      booked: stayStatus(s) === "Booked",
      reservedStay: s.comparing ? undefined : differentStayDates(s),
    })),
  ];
}
export function migrateTrip(old: legacy.Trip): Trip {
  const t = emptyTrip(old);
  for (const i of old.items) {
    const source: SavedActivity = {
      ...newRow(t, "activity-" + i.id),
      name: i.title,
      kind: i.category,
      regionId: null,
      categoryIds: [],
      address: i.location,
      website: i.url,
      notes: i.date && (i.time || i.category === "hotel") ? "" : i.notes,
    };
    // Earlier drafts allowed alternatives and booking flags even on unscheduled ideas.
    // Preserve those details in the library when there is no timed decision slot.
    if (!i.date || !i.time || i.category === "hotel") {
      const options = (i.options || []).filter((o) => o.title.trim());
      const choices = options.map((o) => o.title + (o.id === i.primaryOptionId ? " (primary)" : ""));
      source.notes = [
        source.notes,
        choices.length ? "Options: " + choices.join(", ") : "",
        i.booked && i.category !== "hotel" ? "Previously marked booked" : "",
      ]
        .filter(Boolean)
        .join("\n");
    }
    t.activities.push(source);
    const row = newRow(t, i.id);
    const bookings = i.booked ? [{ activityId: source.id }] : [];
    if (i.date && i.category === "hotel")
      t.stays.push({
        ...row,
        activityId: source.id,
        bookings,
        notes: i.notes,
        checkIn: i.date,
        checkOut: i.endDate || addDays(i.date, 1),
      });
    else if (i.date && i.time) {
      const candidates = (i.options || [])
        .filter((o) => o.title.trim())
        .map((o) => ({
          ...source,
          id: "candidate-" + i.id + "-" + o.id,
          name: o.title,
          address: "",
          website: "",
          notes: "",
        }));
      t.activities.push(...candidates);
      const primary =
        candidates.find((c) => c.id === "candidate-" + i.id + "-" + i.primaryOptionId)?.id || null;
      t.visits.push({
        ...row,
        time: makeRange(i.date, i.time, i.endTime, t.timeZone),
        regionBlockId: null,
        notes: i.notes,
        bookings: candidates.length ? (i.booked && primary ? [{ activityId: primary }] : []) : bookings,
        plan: candidates.length
          ? {
              kind: "choice",
              label: i.title,
              candidateActivityIds: candidates.map((c) => c.id),
              primaryActivityId: primary,
            }
          : { kind: "activity", activityId: source.id },
      });
    } else if (i.date)
      t.dayIdeas.push({
        ...row,
        activityId: source.id,
        order: t.dayIdeas.length,
        placement: { kind: "day", date: i.date },
      });
  }
  validateTrip(t);
  return t;
}
export function decodeTrip(value: unknown): Trip {
  if (value && typeof value === "object" && "schemaVersion" in value && value.schemaVersion === 2) {
    const normalized: unknown = { travelers: [], splits: [], journeys: [], nightOverrides: [], ...value };
    if (isTrip(normalized)) {
      // Earlier rosters could have unassigned people. Give them the original
      // plan, retaining unstaffed paths for review without inventing guests.
      const trip = structuredClone(normalized);
      for (const split of trip.splits) {
        for (const person of trip.travelers)
          if (!pathFor(split, person.id)) split.paths[0].travelerIds.push(person.id);
      }
      return trip;
    }
  }
  if (legacy.isTrip(value)) {
    const trip = migrateTrip(value);
    // A first join may precede the first agenda edit on a v1 cloud trip.
    if ("travelers" in value) {
      trip.travelers = z.array(named).parse(value.travelers);
      validateTrip(trip);
    }
    return trip;
  }
  throw Error("The saved trip could not be read.");
}
const sharedPlan = z.object({ time: range, groups: z.array(z.array(id)).min(2) });
export type SharedPlan = z.infer<typeof sharedPlan>;

// The database projects public fields. Strip old split labels on the server
// as well, including when the database still returns the earlier link format.
export function decodeSharedTrip(value: unknown) {
  const publicData = z
    .object({
      plans: z.array(sharedPlan).optional(),
      splits: z
        .array(
          z.object({
            time: range,
            paths: z.array(z.object({ visitIds: z.array(id) })).min(2),
          }),
        )
        .optional(),
    })
    .parse(value);
  const plans =
    publicData.plans ??
    publicData.splits?.map((s) => ({
      time: s.time,
      groups: s.paths.map((p) => p.visitIds),
    })) ??
    [];
  const trip = decodeTrip({ ...(value as object), travelers: [], splits: [] });
  return { trip: tripSchema.parse(trip), plans };
}
