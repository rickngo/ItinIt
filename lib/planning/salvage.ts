import { z } from "zod";
import {
  applyTravelClock,
  checkRecords,
  clockFields,
  type RecordKind,
  recordKinds,
  formatDate,
  hoursLabel,
  isCalendarDate,
  RecordError,
  type RecordRow,
  type TimeRange,
  travelClock,
  type Trip,
  validateTrip,
  zoneForClock,
} from "../model";
import { range, tripSchema } from "../model/schema";
import { shareVisit } from "./attendance";
import { dropQuickItems } from "./records";

/** What can still be read of a plan that breaks a rule. */
export type DamagedPlan = {
  id: string;
  title: string;
  when?: string;
  address?: string;
  bookings: string[];
  notes?: string;
};

export type Salvaged = { trip: Trip; plans: DamagedPlan[] };

const text = z.string().trim().min(1).optional().catch(undefined);
const list = <T extends z.ZodType>(record: T) => z.array(record).catch([]);
const booked = z.object({ reference: text });
const readable = z.object({
  id: z.string(),
  title: text,
  name: text,
  address: text,
  notes: text,
  time: range.optional().catch(undefined),
  checkIn: text,
  checkOut: text,
  day: text,
  placement: z.object({ date: text }).optional().catch(undefined),
  activityId: text,
  plan: z.object({ label: text, activityId: text }).optional().catch(undefined),
  options: list(z.object({ activityId: text })),
  bookings: list(booked),
  legs: list(
    z.object({
      route: z.object({ from: text, to: text }).optional().catch(undefined),
      time: range.optional().catch(undefined),
      pending: z.object({ date: text }).optional().catch(undefined),
      booking: booked.optional().catch(undefined),
      notes: text,
    }),
  ),
});
type Readable = z.infer<typeof readable>;

const kinds: Record<RecordKind, string> = {
  activities: "Activity",
  modes: "Kind of transport",
  dayIdeas: "Activity",
  visits: "Activity",
  stays: "Stay",
  transport: "Transport",
  nightOverrides: "Night without a stay",
  travelers: "Traveler",
  separatePlans: "Separate plans",
};

const onDay = (day?: string) =>
  isCalendarDate(day) ? formatDate(day, { month: "short", day: "numeric", year: "numeric" }) : undefined;

function timed(time: TimeRange) {
  const { date, time: start, endTime } = clockFields(time);
  return onDay(date) + " · " + hoursLabel(start, endTime);
}

function when({ time, checkIn, checkOut, day, placement, legs }: Readable) {
  const first = legs[0];
  const planned = time ?? first?.time;
  if (planned) return timed(planned);
  if (checkIn) return [onDay(checkIn), onDay(checkOut)].filter(Boolean).join(" – ");
  return onDay(day ?? placement?.date ?? first?.pending?.date);
}

function describe(kind: RecordKind, row: unknown, activities: Readable[]): DamagedPlan | undefined {
  const plan = readable.safeParse(row).data;
  if (!plan) return;
  const about = [plan.activityId, plan.plan?.activityId, ...plan.options.map((o) => o.activityId)]
    .map((id) => activities.find((a) => a.id === id))
    .filter((a) => !!a);
  const stops = [plan.legs[0]?.route?.from, plan.legs.at(-1)?.route?.to];
  const route = stops.every(Boolean) ? stops.join(" → ") : undefined;
  const names = about.map((a) => a.name).filter(Boolean);
  const references = [...plan.bookings, ...plan.legs.flatMap((l) => l.booking ?? [])];
  const notes = [plan.notes, ...plan.legs.map((l) => l.notes)].filter(Boolean).join("\n");
  return {
    id: plan.id,
    title: plan.title ?? plan.name ?? plan.plan?.label ?? route ?? (names.join(", ") || kinds[kind]),
    when: when(plan),
    address: plan.address ?? about[0]?.address,
    bookings: references.map((b) => b.reference ?? "Booked"),
    notes: notes || undefined,
  };
}

const kindOf = (trip: Trip, record: RecordRow) =>
  recordKinds.find((kind) => (trip[kind] as RecordRow[]).includes(record));

/** What belonged to a plan that is left out stays on the itinerary by itself. */
function detach(trip: Trip) {
  const paths = new Set(trip.separatePlans.flatMap((s) => s.paths.map((p) => p.id)));
  const visits = new Set(trip.visits.map((v) => v.id));
  for (const visit of trip.visits) {
    if (visit.pathId && !paths.has(visit.pathId)) shareVisit(visit);
    if (visit.parentId && !visits.has(visit.parentId)) delete visit.parentId;
  }
  for (const idea of trip.dayIdeas)
    if (idea.placement.kind === "parent" && !visits.has(idea.placement.parentId))
      idea.placement = { kind: "day", date: trip.startDate };
}

/** The trip itself, when no record is to blame. */
function brokenRecord(trip: Trip): RecordRow | Trip | undefined {
  try {
    checkRecords(trip);
  } catch (e) {
    return e instanceof RecordError ? e.record : trip;
  }
}

const plans = ["dayIdeas", "visits", "stays", "transport", "separatePlans"] as const;

const document = z
  .looseObject(Object.fromEntries(recordKinds.map((kind) => [kind, z.array(z.unknown())])))
  .transform((value) => value as Record<string, unknown> & Record<RecordKind, unknown[]>);

/** Without damaged transport, the plans around it can be on another clock. They keep their hours. */
function onItsClock(trip: Trip): Trip {
  const clock = travelClock(trip);
  const current = [...trip.visits, ...trip.separatePlans].every(({ time }) => {
    const { date, time: start } = clockFields(time);
    return time.start.zone === zoneForClock(clock, date, start, time.start.zone);
  });
  if (current) return trip;
  try {
    const next = structuredClone(trip);
    applyTravelClock(next);
    return validateTrip(next);
  } catch {
    // An hour that a clock change skips in the other zone. The trip still opens as it was saved.
    return trip;
  }
}

/**
 * The trip without the plans that break a rule. Nothing comes back when the trip itself is damaged,
 * which is also likely when most of its plans break one: then its dates are wrong, and not the plans.
 */
export function salvageTrip(value: unknown): Salvaged | undefined {
  const saved = document.safeParse(value).data;
  if (!saved) return;
  const activities = saved.activities.flatMap((row) => readable.safeParse(row).data ?? []);
  const damaged: DamagedPlan[] = [];
  function leaveOut(kind: RecordKind, row: unknown) {
    const plan = kind === "travelers" ? undefined : describe(kind, row, activities);
    if (plan) damaged.push(plan);
    return !!plan;
  }

  const sound: Record<string, unknown> = { ...saved };
  for (const kind of recordKinds) {
    const rule = tripSchema.shape[kind].element;
    const broken = saved[kind].filter((row) => !rule.safeParse(row).success);
    if (!broken.every((row) => leaveOut(kind, row))) return;
    sound[kind] = saved[kind].filter((row) => !broken.includes(row));
  }
  const trip = tripSchema.safeParse(sound).data;
  if (!trip) return;
  detach(trip);
  for (let record = brokenRecord(trip); record; record = brokenRecord(trip)) {
    const kind = record === trip ? undefined : kindOf(trip, record as RecordRow);
    if (!kind || !leaveOut(kind, record)) return;
    const rows = trip[kind] as RecordRow[];
    rows.splice(rows.indexOf(record as RecordRow), 1);
    detach(trip);
  }
  const left = plans.reduce((sum, kind) => sum + trip[kind].length, 0);
  if (!damaged.length || (damaged.length > 2 && damaged.length > left)) return;
  dropQuickItems(trip);
  return { trip: onItsClock(trip), plans: damaged };
}
