import { z } from "zod";
import {
  tripId,
  travelerId,
  activityId,
  modeId,
  ideaId,
  visitId,
  stayId,
  transportId,
  legId,
  nightOverrideId,
  separatePlansId,
  pathId,
  type TravelerId,
  type ActivityId,
  type ModeId,
  type IdeaId,
  type VisitId,
  type StayId,
  type LegId,
  type PathId,
  type ItemId,
} from "./ids";

export type Category = "activity" | "food" | "transport" | "stay";

interface Described {
  title: string;
  category: Category;
  location: string;
  region: string;
  notes: string;
  url: string;
}

interface FromActivity {
  activityId?: ActivityId;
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
  conflictIds: TimedItem["id"][];
}

export type Option = { id: ActivityId; title: string };

export interface ActivityItem extends Described, FromActivity, Untimed {
  kind: "activity";
  id: ActivityId;
  activityId: ActivityId;
  date: null;
  booked: false;
}

export interface IdeaItem extends Described, FromActivity, Untimed {
  kind: "idea";
  id: IdeaId;
  activityId: ActivityId;
  date: string;
  day?: string;
  agendaZone?: string;
  parentId?: VisitId;
  attendeeIds?: TravelerId[];
  booked: false;
}

export interface StayItem extends Described, FromActivity, Untimed {
  kind: "stay";
  id: StayId;
  date: string;
  endDate: string;
  comparing: boolean;
  booked: boolean;
  bookingReference?: string;
  reservedStay?: Pick<Stay, "checkIn" | "checkOut">;
  attendeeIds?: TravelerId[];
}

/** What visits and legs of transport have in common: both stand on the calendar at a time of their own. */
interface Scheduled extends OnTheClock {
  day?: string;
  agendaZone: string;
  attendeeIds: TravelerId[];
  unusualAttendance: boolean;
  booked: boolean;
  bookingReference?: string;
  ticketTime?: TimeRange;
  mismatchedBookings: (Omit<TimedVisit["bookings"][number], "activityId"> & { activityId?: ActivityId })[];
}

export interface VisitItem extends Described, FromActivity, Scheduled {
  kind: "visit";
  id: VisitId;
  activityId: ActivityId;
  holds?: boolean;
  parentId?: VisitId;
  pathId?: PathId;
  crossing: boolean;
  options?: Option[];
  primaryOptionId?: ActivityId | null;
  optionBookings?: TimedVisit["bookings"];
  bookedActivityId?: ActivityId;
  ticketZoneChosen?: boolean;
}

export interface LegItem extends Omit<Described, "location" | "region">, Scheduled {
  kind: "leg";
  id: LegId;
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
    id: ItemId;
    kind?: Item["kind"];
    activityId?: ActivityId;
    region?: string;
    date: string | null;
    time: string | null;
    endTime: string | null;
    endDate?: string | null;
    holds?: boolean;
    typed?: true;
    inside?: "keep" | "unplan";
    parentId?: VisitId;
    pathId?: PathId | null;
    attendeeIds?: TravelerId[];
    unusualAttendance?: boolean;
    agendaZone?: string;
    route?: Route;
    options?: Option[];
    primaryOptionId?: ActivityId | null;
    optionBookings?: TimedVisit["bookings"];
    booked: boolean;
    bookedActivityId?: ActivityId;
    bookingReference?: string;
    ticketTime?: TimeRange;
    ticketZoneChosen?: boolean;
    useTicketTime?: boolean;
  };

export type ActivityDraft = ItemDraft & { id: ActivityId };

/** Postgres keeps neither half an emoji nor this one character. */
const text = z.string().refine((s) => s.isWellFormed() && !s.includes("\0"), "Unreadable character");

export type Place = { name: string; area: string; zones: string[] };

/** Postgres has no year 0. */
const yearOne = (s: string) => s >= "0001";
const date = z.iso.date().refine(yearOne);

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

const row = z.object({ tripId, revision: z.int32().positive() });

const endpoint = z.object({ instant: z.iso.datetime().refine(yearOne), zone });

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
    id: activityId,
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
  id: ideaId,
  notes: text.optional(),
  activityId,
  order: z.int32(),
  placement: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("day"),
      date,
      zone: zone.optional(),
      travelerIds: z.array(travelerId).min(1).optional(),
    }),
    z.object({ kind: z.literal("parent"), parentId: visitId }),
  ]),
});

const plan = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("activity"), activityId }),
  z.object({
    kind: z.literal("choice"),
    label: text.trim().min(1),
    candidateActivityIds: z.array(activityId).min(1),
    primaryActivityId: activityId.nullable(),
  }),
]);

const booking = z.object({
  activityId,
  reference: text.optional(),
  ticketTime: range.optional(),
  zoneChosen: z.literal(true).optional(),
});

/** Modes that every trip has. A trip saves only the ones its travelers add. */
export const rideTypes = ["Train", "Flight", "Bus", "Car", "Ferry", "Taxi", "Walking"] as const;

const mode = row.extend({
  id: modeId,
  name: text.trim().min(1),
  type: text.trim().min(1).optional(),
  notes: text.optional(),
  website: text.optional(),
});

export type SavedMode = z.infer<typeof mode>;

export type Mode = Pick<SavedMode, "name" | "type" | "notes" | "website"> & { id?: ModeId };

const route = z.object({ from: text.trim().min(1), to: text.trim().min(1) });

export type Route = z.infer<typeof route>;

const untimed = z.object({ date, arrivalDate: date, departureZone: zone, arrivalZone: zone });

export type UntimedRide = z.infer<typeof untimed>;

const legFields = z.object({
  id: legId,
  type: z.enum(rideTypes).optional(),
  modeId: modeId.optional(),
  route,
  time: range.optional(),
  pending: untimed.optional(),
  travelerIds: z.array(travelerId).min(1).optional(),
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
  { type: (typeof rideTypes)[number]; modeId?: undefined } | { type?: undefined; modeId: ModeId };

/** Exact times, or only the days while the times aren’t known. */
export type LegTime = { time: TimeRange; pending?: undefined } | { time?: undefined; pending: UntimedRide };

export type Leg = Omit<LegFields, "type" | "modeId" | "time" | "pending"> & LegMode & LegTime;

const isLeg = (leg: LegFields): leg is Leg => !leg.type !== !leg.modeId && !leg.time !== !leg.pending;

const leg = legFields.refine(isLeg, "Transport has one mode, and either times or only days");

const transport = row.extend({ id: transportId, legs: z.array(leg).min(1) });

export type Transport = z.infer<typeof transport>;

const visit = row.extend({
  id: visitId,
  attendance: z
    .object({
      include: z.array(travelerId),
      exclude: z.array(travelerId),
      crossing: z.boolean().optional(),
    })
    .optional(),
  plan,
  time: range,
  holds: z.literal(true).optional(),
  parentId: visitId.optional(),
  pathId: pathId.optional(),
  notes: text.optional(),
  bookings: z.array(booking),
});

const dates = z.object({ checkIn: date, checkOut: date }).refine((d) => d.checkIn < d.checkOut);

const stayOption = z.object({
  activityId,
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
  id: nightOverrideId,
  day: date,
  travelerId: travelerId.optional(),
  status: z.enum(["No stay needed", "No stay yet", "In transit"]),
  reason: text.optional(),
});

export type NightOverride = z.infer<typeof nightOverride>;

const stay = row.extend({
  id: stayId,
  options: z.array(stayOption).min(1),
  primaryActivityId: activityId.nullable(),
  travelerIds: z.array(travelerId).min(1).optional(),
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
  id: separatePlansId,
  title: text.trim().min(1),
  time: range,
  paths: z
    .array(
      z.object({
        id: pathId,
        name: text.trim().min(1),
        travelerIds: z.array(travelerId).min(1),
      }),
    )
    .min(2, "Separate plans need at least two groups."),
});

export type SeparatePlans = z.infer<typeof separatePlans>;

export type Path = SeparatePlans["paths"][number];

export type Traveler = Trip["travelers"][number];

/** Goes up with every change to what a saved trip looks like. Migrations that convert trips use it too. */
export const TRIP_FORMAT = 7;

export const tripSchema = z.object({
  schemaVersion: z.literal(TRIP_FORMAT),
  id: tripId,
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
  travelers: z.array(row.extend({ id: travelerId, name: text.trim().min(1) })),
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
