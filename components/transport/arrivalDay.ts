import { addDays, instantAt, isCalendarDate } from "@/lib/model";
import { isTimeZone } from "@/lib/timeZones";
import type { Clock, LegDraft } from "./transportDraft";

const walks = (l: LegDraft) => l.mode.type === "Walking";

const instantOfClock = ({ date, time, zone }: Clock) =>
  isCalendarDate(date) && time && isTimeZone(zone) ? Date.parse(instantAt(date, time, zone)) : NaN;

const arrivesLater = (l: LegDraft) =>
  l.start.date !== l.end.date || instantOfClock(l.end) <= instantOfClock(l.start);

export const needsArrivalDay = (l: LegDraft) => !walks(l) && arrivesLater(l);

function firstArrivalDay({ start, end }: LegDraft) {
  if (!isCalendarDate(start.date)) return;
  return [-1, 0, 1, 2]
    .map((days) => addDays(start.date, days))
    .find((date) => instantOfClock({ ...end, date }) > instantOfClock(start));
}

export function withArrivalDay(before: LegDraft, after: LegDraft): LegDraft {
  const daysChanged = after.start.date !== before.start.date || after.end.date !== before.end.date;
  if (walks(after) || daysChanged || (!after.start.time && !after.end.time)) return after;
  if (before.end.date !== (firstArrivalDay(before) ?? before.start.date)) return after;
  const date = firstArrivalDay(after) ?? after.start.date;
  return date === after.end.date ? after : { ...after, end: { ...after.end, date } };
}
