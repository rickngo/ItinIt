import { z } from "zod";

export type Category = "activity" | "food" | "transport" | "stay";

interface Described {
  id: string;
  title: string;
  category: Category;
  location: string;
  region: string;
  notes: string;
  url: string;
}

interface FromActivity {
  activityId?: string;
  subcategory?: string;
  subRegion?: string;
  suggestedDuration?: number;
  itineraryOnly?: true;
  policyIn?: string;
  policyOut?: string;
  nightlyPrice?: NightlyPrice;
  cancellationPolicy?: string;
  activityNotes: string;
}

interface Untimed {
  time: null;
  endTime: null;
}

/** Destination-local day and clock times. Hours 24–47 belong to the following morning. */
interface OnTheClock {
  date: string;
  time: string;
  endTime: string;
  conflict: boolean;
  conflictIds: string[];
}

export type Option = { id: string; title: string };

export interface ActivityItem extends Described, FromActivity, Untimed {
  kind: "activity";
  activityId: string;
  date: null;
  booked: false;
}

export interface IdeaItem extends Described, FromActivity, Untimed {
  kind: "idea";
  activityId: string;
  date: string;
  day?: string;
  agendaZone?: string;
  parentId?: string;
  attendeeIds?: string[];
  booked: false;
}

export interface StayItem extends Described, FromActivity, Untimed {
  kind: "stay";
  date: string;
  endDate: string;
  comparing: boolean;
  booked: boolean;
  bookingReference?: string;
  reservedStay?: Pick<Stay, "checkIn" | "checkOut">;
  attendeeIds?: string[];
}

/** What visits and legs of transport have in common: both stand on the calendar at a time of their own. */
interface Scheduled extends OnTheClock {
  day?: string;
  agendaZone: string;
  attendeeIds: string[];
  unusualAttendance: boolean;
  booked: boolean;
  bookingReference?: string;
  ticketTime?: TimeRange;
  mismatchedBookings: (Omit<TimedVisit["bookings"][number], "activityId"> & { activityId?: string })[];
}

export interface VisitItem extends Described, FromActivity, Scheduled {
  kind: "visit";
  activityId: string;
  holds?: boolean;
  parentId?: string;
  pathId?: string;
  crossing: boolean;
  options?: Option[];
  primaryOptionId?: string | null;
  optionBookings?: TimedVisit["bookings"];
  bookedActivityId?: string;
  ticketZoneChosen?: boolean;
}

export interface LegItem extends Omit<Described, "location" | "region">, Scheduled {
  kind: "leg";
  category: "transport";
  /** Of its mode, such as Train. */
  subcategory?: string;
  activityNotes: string;
  route: Route;
  departure: TimeRange["start"];
  arrival: TimeRange["end"];
  landing?: TimeRange["end"];
}

export type TimedItem = VisitItem | LegItem;

export type PlacedActivity = VisitItem | IdeaItem;

export type AgendaItem = IdeaItem | TimedItem | StayItem;

export type Item = AgendaItem | ActivityItem;

export type ItemDraft = Omit<Described, "region"> &
  Partial<Omit<FromActivity, "activityId">> & {
    kind?: Item["kind"];
    activityId?: string;
    region?: string;
    date: string | null;
    time: string | null;
    endTime: string | null;
    endDate?: string | null;
    holds?: boolean;
    typed?: true;
    inside?: "keep" | "unplan";
    parentId?: string;
    pathId?: string | null;
    attendeeIds?: string[];
    unusualAttendance?: boolean;
    agendaZone?: string;
    route?: Route;
    options?: Option[];
    primaryOptionId?: string | null;
    optionBookings?: TimedVisit["bookings"];
    booked: boolean;
    bookedActivityId?: string;
    bookingReference?: string;
    ticketTime?: TimeRange;
    ticketZoneChosen?: boolean;
    useTicketTime?: boolean;
  };

const text = z.string();

export const id = text.min(1);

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
  clockTraveler: id.nullish(),
});

export type WorkspaceIdentity = z.infer<typeof workspaceIdentity>;

export const travelerAccess = z.object({
  selfId: id.nullable(),
  linkedIds: z.array(id),
  prompt: z.boolean(),
});

export type TravelerAccess = z.infer<typeof travelerAccess>;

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

export type Place = { name: string; area: string; zones: string[] };

const date = z.iso.date();

// Creating a formatter is slow, and a trip repeats the same few zones.
const knownZones = new Set<string>();

const unknownZone = "Unknown time zone";

const zone = text.refine((s) => {
  if (knownZones.has(s)) return true;
  if (!/^[a-z]/i.test(s)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: s });
    knownZones.add(s);
    return true;
  } catch {
    return false;
  }
}, unknownZone);

const row = z.object({ id, tripId: id, revision: z.int32().positive() });

const named = row.extend({ name: text.trim().min(1) });

const endpoint = z.object({ instant: z.iso.datetime(), zone });

export const range = z
  .object({ start: endpoint, end: endpoint, displayDay: date.optional() })
  .refine((r) => Date.parse(r.end.instant) > Date.parse(r.start.instant), "End must follow start");

export const DEFAULT_VISIT_DURATION = 60;

export const MAX_SUGGESTED_DURATION = 1439;

const nightlyPrice = z.object({
  amount: z.number().nonnegative().lt(1e12),
  currency: text.regex(/^[A-Z]{3}$/),
  fees: z.enum(["included", "extra", "unknown"]),
});

export type NightlyPrice = z.infer<typeof nightlyPrice>;

const activity = row
  .extend({
    name: text.trim().min(1),
    kind: z.enum(["activity", "food", "stay"]),
    subcategory: text.trim().min(1).optional(),
    subRegion: text.trim().min(1).optional(),
    suggestedDuration: z.number().int().min(1).max(MAX_SUGGESTED_DURATION).optional(),
    itineraryOnly: z.literal(true).optional(),
    region: text.trim().min(1).optional(),
    address: text.optional(),
    website: text.optional(),
    policyIn: z.iso.time({ precision: -1 }).optional(),
    policyOut: z.iso.time({ precision: -1 }).optional(),
    nightlyPrice: nightlyPrice.optional(),
    cancellationPolicy: text.trim().min(1).optional(),
    notes: text.optional(),
  })
  .refine(
    (a) => a.kind === "stay" || (!a.nightlyPrice && !a.cancellationPolicy),
    "Only places to stay have a nightly price or cancellation policy.",
  );

const idea = row.extend({
  notes: text.optional(),
  activityId: id,
  order: z.int32(),
  placement: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("day"),
      date,
      zone: zone.optional(),
      travelerIds: z.array(id).min(1).optional(),
    }),
    z.object({ kind: z.literal("parent"), parentId: id }),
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
  zoneChosen: z.literal(true).optional(),
});

/** Modes that every trip has. A trip saves only the ones its travelers add. */
export const rideTypes = ["Train", "Flight", "Bus", "Car", "Ferry", "Taxi", "Walking"] as const;

const mode = named.extend({
  type: text.trim().min(1).optional(),
  notes: text.optional(),
  website: text.optional(),
});

export type SavedMode = z.infer<typeof mode>;

export type Mode = Pick<SavedMode, "name" | "type" | "notes" | "website"> & { id?: string };

const route = z.object({ from: text.trim().min(1), to: text.trim().min(1) });

export type Route = z.infer<typeof route>;

const untimed = z.object({ date, arrivalDate: date, departureZone: zone, arrivalZone: zone });

export type UntimedRide = z.infer<typeof untimed>;

const legFields = z.object({
  id,
  type: z.enum(rideTypes).optional(),
  modeId: id.optional(),
  route,
  time: range.optional(),
  pending: untimed.optional(),
  travelerIds: z.array(id).min(1).optional(),
  zoneAssumed: z.literal(true).optional(),
  service: text.optional(),
  seat: text.optional(),
  duration: z.int32().positive().optional(),
  notes: text.optional(),
  booking: booking.pick({ reference: true, ticketTime: true }).optional(),
  reservedRoute: route.optional(),
});

type LegFields = z.infer<typeof legFields>;

/** A usual type, or a mode that this trip added. */
export type LegMode =
  { type: (typeof rideTypes)[number]; modeId?: undefined } | { type?: undefined; modeId: string };

/** Exact times, or only the days while the times aren’t known. */
export type LegTime = { time: TimeRange; pending?: undefined } | { time?: undefined; pending: UntimedRide };

export type Leg = Omit<LegFields, "type" | "modeId" | "time" | "pending"> & LegMode & LegTime;

const isLeg = (leg: LegFields): leg is Leg => !leg.type !== !leg.modeId && !leg.time !== !leg.pending;

const leg = legFields.refine(isLeg, "Transport has one mode, and either times or only days");

const transport = row.extend({ legs: z.array(leg).min(1) });

export type Transport = z.infer<typeof transport>;

const visit = row.extend({
  attendance: z
    .object({
      include: z.array(id),
      exclude: z.array(id),
      crossing: z.boolean().optional(),
    })
    .optional(),
  plan,
  time: range,
  holds: z.literal(true).optional(),
  parentId: id.optional(),
  pathId: id.optional(),
  notes: text.optional(),
  bookings: z.array(booking),
});

const dates = z.object({ checkIn: date, checkOut: date }).refine((d) => d.checkIn < d.checkOut);

const stayOption = z.object({
  activityId: id,
  quote: nightlyPrice
    .extend({
      basis: z.enum(["nightly", "total"]),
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
  status: z.enum(["No stay needed", "No stay yet", "In transit"]),
  reason: text.optional(),
});

export type NightOverride = z.infer<typeof nightOverride>;

const stay = row.extend({
  options: z.array(stayOption).min(1),
  primaryActivityId: id.nullable(),
  travelerIds: z.array(id).min(1).optional(),
  arrival: z.iso.time({ precision: -1 }).optional(),
  departure: z.iso.time({ precision: -1 }).optional(),
  checkIn: date,
  checkOut: date,
  notes: text.optional(),
  bookings: z.array(
    booking.pick({ activityId: true, reference: true }).extend({ reserved: dates.optional() }),
  ),
});

const separatePlans = row.extend({
  title: text.trim().min(1),
  time: range,
  paths: z
    .array(
      z.object({
        id,
        name: text.trim().min(1),
        travelerIds: z.array(id).min(1),
      }),
    )
    .min(2, "Separate plans need at least two groups."),
});

export type SeparatePlans = z.infer<typeof separatePlans>;

export type Path = SeparatePlans["paths"][number];

export type Traveler = Trip["travelers"][number];

/** Goes up with every change to what a saved trip looks like. Migrations that convert trips use it too. */
export const TRIP_FORMAT = 6;

export const tripSchema = z.object({
  schemaVersion: z.literal(TRIP_FORMAT),
  id,
  title: text.trim().min(1),
  destination: text,
  startDate: date,
  endDate: date,
  timeZone: zone,
  activities: z.array(activity),
  modes: z.array(mode),
  dayIdeas: z.array(idea),
  visits: z.array(visit),
  stays: z.array(stay),
  transport: z.array(transport),
  nightOverrides: z.array(nightOverride),
  travelers: z.array(named),
  separatePlans: z.array(separatePlans),
});

/** The database refuses a time zone that doesn’t exist, so this device is behind and the trip is fine. */
export const hasUnknownZone = (trip: unknown) =>
  !!tripSchema.safeParse(trip).error?.issues.some((issue) => issue.message === unknownZone);

export type SavedActivity = z.infer<typeof activity>;

export type DayIdea = z.infer<typeof idea>;

export type TimedVisit = z.infer<typeof visit>;

export type Stay = z.infer<typeof stay>;

export type TimeRange = z.infer<typeof range>;

export type Trip = z.infer<typeof tripSchema>;

export const recordKinds = [
  "activities",
  "modes",
  "dayIdeas",
  "visits",
  "stays",
  "transport",
  "nightOverrides",
  "travelers",
  "separatePlans",
] as const;

export type RecordKind = (typeof recordKinds)[number];
