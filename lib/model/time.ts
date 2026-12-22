/** Moments, time zones and the clock times that the agenda shows. */
import { Temporal } from "@js-temporal/polyfill";
import { zoneName } from "../timeZones";
import { addDays, daysBetween, formatDate, formatTime, isCalendarDate, timeMinutes } from "./dates";
import { passengers } from "./people";
import { DEFAULT_VISIT_DURATION, type TimeRange, type Trip } from "./schema";

export function differentTicketTime(ticket: TimeRange, plan: TimeRange) {
  return (
    Date.parse(ticket.start.instant) !== Date.parse(plan.start.instant) ||
    Date.parse(ticket.end.instant) !== Date.parse(plan.end.instant)
  );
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
  if (!isCalendarDate(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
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
    const end = landings[i]!;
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
