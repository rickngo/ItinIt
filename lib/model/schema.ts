/** The shape of a trip and its records, as saved. */
import { z } from "zod";

export type Category = "activity" | "food" | "transport" | "hotel";

/** One entry as the screens show and edit it, whichever record it comes from. */
export type Item = {
  id: string;
  title: string;
  category: Category;
  /** Destination-local planning day. Null means the item is an idea. */
  date: string | null;
  /** Wall-clock time; hours 24–47 belong to the following morning. */
  time: string | null;
  endTime: string | null;
  /** Exclusive checkout date for a scheduled hotel stay. */
  endDate: string | null;
  location: string;
  notes: string;
  url: string;
  booked: boolean;
  options?: { id: string; title: string }[];
  primaryOptionId?: string | null;
  kind?: "activity" | "idea" | "visit" | "stay" | "block";
  activityId?: string;
  /** Named candidates removed from a new draft still belong to the library. */
  libraryOnlyOptions?: { id: string; title: string }[];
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
});

export type WorkspaceIdentity = z.infer<typeof workspaceIdentity>;

// Returned alongside a private trip, never part of its editable document.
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

export const range = z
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

export const dates = z.object({ checkIn: date, checkOut: date }).refine((d) => d.checkIn < d.checkOut);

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

export const tripSchema = z.object({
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
