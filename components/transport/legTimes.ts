import { daysBetween, formatDate, formatTime, hoursLabel, isCalendarDate, localEndpoint } from "@/lib/model";
import { isTimeZone, zoneName } from "@/lib/timeZones";
import type { LegCheck } from "./inspectLegs";
import type { LegDraft } from "./transportDraft";

const longDate = (day: string) => formatDate(day, { weekday: "short", month: "short", day: "numeric" });

export function hours(start: LegDraft["start"], end: LegDraft["end"]) {
  return start.date === end.date && start.zone === end.zone && start.time < end.time
    ? hoursLabel(start.time, end.time)
    : formatTime(start.time) + "–" + formatTime(end.time);
}

export function localHours(start: LegDraft["start"], end: LegDraft["end"]) {
  if (start.zone === end.zone || !isTimeZone(start.zone) || !isTimeZone(end.zone)) return hours(start, end);
  const at = ({ time, zone }: LegDraft["start"]) => formatTime(time) + " " + zoneName(zone);
  return at(start) + " – " + at(end);
}

export const days = (start: string, end: string) =>
  longDate(start) + (end === start ? "" : " – " + longDate(end));
export const isWalk = (l: LegDraft) => l.mode.type === "Walking";

export function clocks(l: LegDraft, { time }: LegCheck) {
  return { start: l.start, end: isWalk(l) && time ? localEndpoint(time.end) : l.end };
}

export function daysLater({ start, end }: Pick<LegDraft, "start" | "end">) {
  if (!isCalendarDate(start.date) || !isCalendarDate(end.date)) return "";
  const later = daysBetween(start.date, end.date);
  return later > 0 ? "+" + later : later < 0 ? "−" + -later : "";
}
