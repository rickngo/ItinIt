import { Temporal } from "@js-temporal/polyfill";
import { zoneName } from "../timeZones";
import {
  addDays,
  daysBetween,
  formatDate,
  formatTime,
  hoursLabel,
  isCalendarDate,
  timeMinutes,
} from "./dates";
import { DEFAULT_VISIT_DURATION, type TimeRange } from "./schema";

export function differentTicketTime(ticket: TimeRange, plan: TimeRange) {
  return (
    Date.parse(ticket.start.instant) !== Date.parse(plan.start.instant) ||
    Date.parse(ticket.end.instant) !== Date.parse(plan.end.instant)
  );
}

export const instantOf = (milliseconds: number) =>
  Temporal.Instant.fromEpochMilliseconds(milliseconds).toString();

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

// Outside: Converting a time with Intl is slow.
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

export const crossesZones = ({ start, end }: TimeRange) => start.zone !== end.zone;

export function localEndpoint(endpoint: TimeRange["start"]) {
  return { ...localTime(endpoint.instant, endpoint.zone), zone: endpoint.zone };
}

export function endpointLabel(endpoint: TimeRange["start"]) {
  const { date, time, zone } = localEndpoint(endpoint);
  return `${formatDate(date)} · ${formatTime(time)} · ${zoneName(zone)}`;
}

export function periodLabel({ start, end }: TimeRange, zoned = false) {
  const [from, to] = [localEndpoint(start), localEndpoint(end)];
  if (from.date === to.date && from.zone === to.zone && from.time <= to.time)
    return [formatDate(from.date), hoursLabel(from.time, to.time), zoned && zoneName(from.zone)]
      .filter(Boolean)
      .join(" · ");
  if (zoned) return [start, end].map(endpointLabel).join(" – ");
  return [
    `${formatDate(from.date)} · ${formatTime(from.time)}`,
    (from.date === to.date ? "" : formatDate(to.date) + " · ") + formatTime(to.time),
  ].join(" – ");
}

export function elapsedTime(start: TimeRange["start"], end: TimeRange["end"]) {
  const minutes = Math.round((Date.parse(end.instant) - Date.parse(start.instant)) / 60_000);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return [hours && `${hours}h`, (remainder || !hours) && `${remainder}m`].filter(Boolean).join(" ");
}

const longRide = 3 * 60 * 60_000;

export function arrivesEarlier(start: TimeRange["start"], end: TimeRange["end"]) {
  const [from, to] = [localEndpoint(start), localEndpoint(end)];
  return (
    Date.parse(end.instant) - Date.parse(start.instant) >= longRide &&
    to.date + to.time <= from.date + from.time
  );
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

export function happensTwice({ date, time, zone }: { date: string; time: string; zone: string }) {
  try {
    return ticketEndpoint(date, time, zone).instant !== ticketEndpoint(date, time, zone, true).instant;
  } catch {
    return false;
  }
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

export const staysInSeparatePlans = (
  separatePlans: { time: TimeRange },
  visit: { time: TimeRange; attendance?: { crossing?: boolean } },
) =>
  fitsSeparatePlans(separatePlans.time, visit.time) ||
  (!!visit.attendance?.crossing && timeOverlaps(separatePlans.time, visit.time));

export function fitsSeparatePlans(window: TimeRange, time: TimeRange) {
  return (
    Date.parse(window.start.instant) <= Date.parse(time.start.instant) &&
    Date.parse(time.end.instant) <= Date.parse(window.end.instant)
  );
}
