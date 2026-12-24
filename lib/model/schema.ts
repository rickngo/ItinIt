/** The shape of a trip and its records, as saved. */
import { z } from "zod";

export type Category = "activity" | "food" | "transport" | "hotel";

/** What every entry shows, whichever record it comes from. */
interface Entry {
  id: string;
  title: string;
  category: Category;
  location: string;
  region: string;
  notes: string;
  url: string;
}

/** What an entry takes from its saved activity. */
interface FromActivity {
  activityId: string;
  subcategory?: string;
  subRegion?: string;
  suggestedDuration?: number;
  /** A quick item, which is deleted once it leaves the itinerary. */
  itineraryOnly?: true;
  policyIn?: string;
  policyOut?: string;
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

type Option = { id: string; title: string };

/** An activity in the Library, without a day. */
export interface ActivityItem extends Entry, FromActivity, Untimed {
  kind: "activity";
  date: null;
  booked: false;
}

/** Something for any time on a day, or a possible stop in a parent activity. */
export interface IdeaItem extends Entry, FromActivity, Untimed {
  kind: "idea";
  date: string;
  parentId?: string;
  booked: false;
}

export interface StayItem extends Entry, FromActivity, Untimed {
  kind: "stay";
  /** Check-in. */
  date: string;
  /** Checkout, which isn't a night. */
  endDate: string;
  comparing: boolean;
  booked: boolean;
  bookingReference?: string;
  /** The dates on the reservation, when the plan has moved away from them. */
  reservedStay?: Pick<HotelStay, "checkIn" | "checkOut">;
  /** Missing when everyone stays. */
  attendeeIds?: string[];
}

/** Anything with a start and an end that happens at a place, including a leg of a journey. */
export interface VisitItem extends Entry, FromActivity, OnTheClock {
  kind: "visit";
  agendaZone: string;
  /** A parent activity, which can hold visits and possible stops. */
  holds?: boolean;
  /** The parent activity it is part of. */
  parentId?: string;
  pathId?: string;
  attendeeIds: string[];
  unusualAttendance: boolean;
  crossing: boolean;
  /** Only while a group is weighing alternatives, or after it chose one. */
  options?: Option[];
  primaryOptionId?: string | null;
  optionBookings?: TimedVisit["bookings"];
  booked: boolean;
  bookedActivityId?: string;
  bookingReference?: string;
  ticketTime?: TimeRange;
  ticketZoneChosen?: boolean;
  /** Reservations that outlived a change of plan. Private editors only. */
  mismatchedBookings: TimedVisit["bookings"];
  /** Only transport departs and arrives, and only a flight lands. */
  departure?: TimeRange["start"];
  arrival?: TimeRange["end"];
  landing?: TimeRange["end"];
  route?: Route;
}

/** An activity on the itinerary, at a time, at any time on a day, or as a possible stop. */
export type PlacedActivity = VisitItem | IdeaItem;

/** An entry on the itinerary. */
export type AgendaItem = IdeaItem | VisitItem | StayItem;

export type Item = AgendaItem | ActivityItem;

/**
 * One entry while a form edits it. It can still turn into another kind, so it
 * holds what each kind may need. Any item can be edited as a draft.
 */
export type ItemDraft = Omit<Entry, "region"> &
  Partial<Omit<FromActivity, "activityId">> & {
    /** Missing on something new. */
    kind?: Item["kind"];
    activityId?: string;
    region?: string;
    /** Null means that the item stays in the Library. */
    date: string | null;
    time: string | null;
    endTime: string | null;
    endDate?: string | null;
    holds?: boolean;
    /** What happens to the visits inside, when it stops being a parent activity. */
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
    /** Named candidates removed from a new draft still belong to the library. */
    libraryOnlyOptions?: Option[];
    booked: boolean;
    bookedActivityId?: string;
    bookingReference?: string;
    ticketTime?: TimeRange;
    ticketZoneChosen?: boolean;
    /** Set only when applying the dates on a confirmation to the agenda. */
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
  /** Whose clock everyone’s calendar shows: the owner’s, or the first traveler’s. */
  clockTraveler: id.nullish(),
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

/** A suggestion for a destination or a stop. More than one zone means that somebody has to choose. */
export type Place = { name: string; area: string; zones: string[] };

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
  /** A quick item. It is in no list, and goes when it leaves the itinerary. */
  itineraryOnly: z.literal(true).optional(),
  regionId: id.nullable(),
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
  // Somebody chose the zone of these times. Otherwise they follow the clock like any other plan.
  zoneChosen: z.literal(true).optional(),
});

const route = z.object({ from: text.trim().min(1), to: text.trim().min(1) });

export type Route = z.infer<typeof route>;

// Timed legs refer to the existing visit by ID. Before scheduling, the same
// ID and its private details live here, without a placeholder calendar event.
const journey = row.extend({
  legs: z
    .array(
      z.object({
        travelerIds: z.array(id).min(1).optional(),
        id,
        // Nobody chose a place or a zone, so both ends follow the clock of that day.
        zoneAssumed: z.literal(true).optional(),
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
  // A parent activity can hold other visits, which name it.
  holds: z.literal(true).optional(),
  parentId: id.optional(),
  notes: text.optional(),
  bookings: z.array(booking),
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
  stays: z.array(stay),
  journeys: z.array(journey),
  nightOverrides: z.array(nightOverride),
  regions: z.array(named),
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
  "stays",
  "journeys",
  "nightOverrides",
  "regions",
  "travelers",
  "splits",
] as const;

export type Collection = (typeof collections)[number];
