import { landsEarlier, type TravelClock, zoneAtInstant } from "./clock";
import { addDays, timeMinutes } from "./dates";
import { localEndpoint } from "./time";
import { firstOf } from "../sure";

/**
 * A day on the calendar. A flight that lands before it leaves gives a date a second time, in the zone it
 * lands in. The second one is named by its date and that zone, so that both can stand side by side.
 */
export type CalendarDay = {
  day: string;
  date: string;
  /** Only on a date that comes twice. */
  zone?: string;
  /** The minute of the landing, on the day that starts with one. */
  from?: number;
  /** The minute of the departure, on the day that ends with one. */
  until?: number;
  since: number;
  before: number;
};

/** A flight that leaves this early belongs to the night before, unless that day is over by then. */
const nightEnds = 5 * 60;

export const dayIn = (date: string, zone?: string) => (zone ? date + "@" + zone : date);
export const dateOf = (day: string) => firstOf(day.split("@"));
export const zoneOf = (day: string) => day.split("@")[1];

export const duringTrip = (trip: { startDate: string; endDate: string }, day: string) =>
  dateOf(day) >= trip.startDate && dateOf(day) <= trip.endDate;

export function calendarDays(
  clock: TravelClock,
  { startDate, endDate }: { startDate: string; endDate: string },
): CalendarDay[] {
  const days: CalendarDay[] = [];
  let part: { date: string; since: number; from?: number; zone?: string } = {
    date: startDate,
    since: -Infinity,
  };
  function add(last: string, before: number, until?: number) {
    const { since, from, zone } = part;
    for (let date = part.date; date <= last; date = addDays(date, 1)) {
      const first = days.find((day) => day.date === date);
      const again = first && zone;
      if (first && !first.zone) first.zone = zoneAtInstant(clock, new Date(first.before - 1).toISOString());
      days.push({
        day: dayIn(date, again),
        date,
        zone: again,
        from: date === part.date ? from : undefined,
        until: date === last ? until : undefined,
        since,
        before,
      });
    }
  }
  for (const change of clock.changes) {
    if (!landsEarlier(change)) continue;
    const leaving = localEndpoint({ instant: change.leaves, zone: change.from });
    const landing = localEndpoint(change);
    const early = leaving.date > landing.date && timeMinutes(leaving.time) < nightEnds;
    const last = early ? addDays(leaving.date, -1) : leaving.date;
    if (last < part.date) continue;
    const since = Date.parse(change.instant);
    add(last, since, timeMinutes(leaving.time) + (early ? 1440 : 0));
    part = { date: landing.date, since, from: timeMinutes(landing.time), zone: change.zone };
  }
  add(endDate, Infinity);
  return days;
}

/** The day that shows a moment, and how many minutes to add when that is the day before, after midnight. */
export function dayAt(days: CalendarDay[], date: string, instant: string) {
  const at = Date.parse(instant);
  const shown = (date: string) => days.find((d) => d.date === date && d.since <= at && at < d.before);
  const day = shown(date);
  if (day) return { day: day.day, shift: 0 };
  const night = shown(addDays(date, -1));
  return night?.until === undefined ? { day: date, shift: 0 } : { day: night.day, shift: 1440 };
}

/** The zone to save with a plan that has no time, on a date that comes twice. */
export const zoneToKeep = (days: CalendarDay[], date: string, zone?: string) =>
  days.some(({ day }) => day === dayIn(date, zone)) ? zone : undefined;
