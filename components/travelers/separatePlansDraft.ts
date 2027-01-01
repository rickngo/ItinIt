import {
  type TravelerId,
  attendees,
  localEndpoint,
  makeRange,
  type SeparatePlans,
  travelClock,
  type Traveler,
  type Trip,
  zoneForClock,
  dateOf,
  zoneOf,
} from "@/lib/model";
import { visitsInSeparatePlans, type VisitAction } from "@/lib/planning";
import { sure } from "@/lib/sure";

export type PlanMode = "new" | "edit" | "end" | "attendance" | "independent";
export type Clock = ReturnType<typeof localEndpoint>;

export type SeparatePlansDraft = {
  mode: PlanMode;
  start: Clock;
  end: Clock;
  /** How long the plans last, so that their end can follow their start. */
  length: number;
  carry: boolean;
  groups: TravelerId[][];
  guests: Traveler[];
  guestName: string;
  addingGuest: boolean;
  joining: TravelerId[];
  action: VisitAction;
  choices: Record<string, VisitAction>;
  keepBookings: boolean;
  unschedule: boolean;
  selected: TravelerId[];
  error: string;
};

export type SeparatePlansChange =
  | { type: "fill"; values: Partial<Omit<SeparatePlansDraft, "start" | "end" | "length" | "carry">> }
  | { type: "start"; start: Clock }
  | { type: "end"; end: Clock }
  | { type: "period"; start: Clock; end: Clock }
  | { type: "carry" }
  | { type: "guest"; guest: Traveler }
  | { type: "choose"; visit: string; action: VisitAction };

export type SeparatePlansStart = {
  trip: Trip;
  viewer: Traveler;
  initial?: SeparatePlans;
  fromVisit?: string;
  day: string;
  startTime?: string;
  mode?: PlanMode;
};

const instant = ({ date, time }: Clock) => Date.parse(`${date}T${time}Z`);

function lengthOf(start: Clock, end: Clock, before: number) {
  const length = instant(end) - instant(start);
  return length > 0 ? length : before;
}

export function openSeparatePlans({
  trip,
  viewer,
  initial,
  fromVisit,
  day,
  startTime = "10:00",
  mode = "new",
}: SeparatePlansStart): SeparatePlansDraft {
  const visit = trip.visits.find((v) => v.id === fromVisit);
  const seed =
    initial?.time ??
    visit?.time ??
    makeRange(
      dateOf(day),
      startTime,
      null,
      zoneForClock(travelClock(trip), dateOf(day), startTime, zoneOf(day)),
    );
  const [start, end] = [localEndpoint(seed.start), localEndpoint(seed.end)];
  const guests = !trip.travelers.length && mode === "new" ? [viewer] : [];
  return {
    mode,
    start,
    end,
    length: instant(end) - instant(start),
    carry: !!initial && visitsInSeparatePlans(trip, initial).length > 0,
    groups: initial?.paths.map((p) => p.travelerIds) ?? [],
    guests,
    guestName: "",
    addingGuest: trip.travelers.length + guests.length < 2,
    joining: [viewer.id],
    action: "fresh",
    choices: {},
    keepBookings: true,
    unschedule: false,
    selected: visit ? attendees(trip, visit) : [],
    error: "",
  };
}

function endFor({ carry, end, length, start }: SeparatePlansDraft, next: Clock): Clock {
  if (carry && !Number.isNaN(instant(next))) {
    const [date, time] = new Date(instant(next) + length).toISOString().split("T");
    return { ...end, date: sure(date), time: sure(time).slice(0, 5) };
  }
  const follows = next.date !== start.date && (start.date === end.date || end.date < next.date);
  return follows ? { ...end, date: next.date } : end;
}

export function changeSeparatePlans(
  draft: SeparatePlansDraft,
  change: SeparatePlansChange,
): SeparatePlansDraft {
  switch (change.type) {
    case "fill":
      return { ...draft, ...change.values };
    case "start":
      return { ...draft, start: change.start, end: endFor(draft, change.start) };
    case "end":
      return { ...draft, end: change.end, length: lengthOf(draft.start, change.end, draft.length) };
    case "period":
      return { ...draft, start: change.start, end: change.end };
    case "carry":
      return { ...draft, carry: !draft.carry, length: lengthOf(draft.start, draft.end, draft.length) };
    case "guest":
      return { ...draft, guests: [...draft.guests, change.guest] };
    case "choose":
      return { ...draft, choices: { ...draft.choices, [change.visit]: change.action } };
  }
}
