import {
  type AgendaItem,
  type CalendarDay,
  dateOf,
  dayAt,
  instantAt,
  type Leg,
  localEndpoint,
  type PlacedActivity,
  type StayItem,
  type TravelClock,
  zoneForClock,
} from "@/lib/model";
import { undecided } from "./DayPlaces";

type End = { place?: string; day: string; at: number };
export type Ride = { from: End; to: End };

const unique = (names: (string | undefined)[]) => [...new Set(names.filter((name) => !!name))] as string[];

export function ridesOf(
  legs: Leg[],
  days: CalendarDay[],
  placeOf: (leg: Leg, end: "from" | "to") => string | undefined,
): Ride[] {
  const endOf = (leg: Leg, end: "from" | "to"): End[] => {
    const { time, pending } = leg;
    const zoned = end === "from" ? time?.start : time?.end;
    const date = end === "from" ? pending?.date : pending?.arrivalDate;
    const zone = end === "from" ? pending?.departureZone : pending?.arrivalZone;
    const instant = zoned?.instant ?? (date && zone ? instantAt(date, "00:00", zone) : undefined);
    if (!instant) return [];
    const local = zoned ? localEndpoint(zoned).date : date!;
    return [{ place: placeOf(leg, end), day: dayAt(days, local, instant).day, at: Date.parse(instant) }];
  };
  return legs
    .flatMap((leg) => {
      const [to] = endOf(leg, "to");
      const [from] = endOf(leg, "from");
      return to ? [{ from: from ?? { ...to, place: placeOf(leg, "from") }, to }] : [];
    })
    .sort((a, b) => a.to.at - b.to.at);
}

/** Where transport brings somebody that day, or else where they are at noon. */
function whereabouts(rides: Ride[], day: string, noon: number) {
  const landed = rides.findLast(({ to }) => to.day === day);
  if (landed && !rides.some(({ from }) => from.day === day && from.at >= landed.to.at))
    return landed.to.place;
  if (rides.some(({ from, to }) => from.at < noon && noon < to.at)) return;
  const last = rides.findLast(({ to }) => to.at <= noon);
  return last ? last.to.place : rides[0]?.from.place;
}

/** What each day is named after: its activities, or else the stay, or else where transport brings you. */
export function dayNames({
  days,
  plans,
  items,
  rides,
  clock,
}: {
  days: CalendarDay[];
  plans: Map<string, PlacedActivity[]>;
  items: AgendaItem[];
  rides: Ride[];
  clock: TravelClock;
}) {
  const stays = items.filter((item): item is StayItem => item.kind === "stay");
  return new Map(
    days.map(({ day, date, zone, until }) => {
      const activities = (plans.get(day) ?? []).filter(
        (item) => item.category !== "transport" && !undecided(item),
      );
      const areas = unique(activities.map((item) => item.region || item.location));
      if (areas.length) return [day, areas];
      const night = stays.filter((stay) => until === undefined && stay.date <= date && date < stay.endDate);
      const tonight = unique(night.map((stay) => stay.region));
      if (tonight.length) return [day, tonight];
      const noon = Date.parse(instantAt(dateOf(day), "12:00", zone ?? zoneForClock(clock, date, "12:00")));
      const morning = stays.filter((stay) => stay.endDate === date).map((stay) => stay.region);
      return [day, unique([whereabouts(rides, day, noon) || morning.find(Boolean)])];
    }),
  );
}
