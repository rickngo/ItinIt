import {
  type CalendarDay,
  type calendarDays,
  clockFields,
  dayAt,
  type TimedItem,
  timeMinutes,
} from "@/lib/model";
import { daySpans, eveningBefore } from "./agendaLayout";
import type { AgendaOptions } from "./agendaProps";

export function separatePlansBounds(
  periods: AgendaOptions["trip"]["separatePlans"],
  dates: ReturnType<typeof calendarDays>,
  cut: number,
) {
  const dayEnd = 1440 + cut;
  let earliest = Infinity;
  let latest = -Infinity;
  for (const period of periods) {
    const clock = clockFields(period.time);
    const found = dayAt(dates, clock.date, period.time.start.instant);
    const rawStart = timeMinutes(clock.time) + found.shift;
    const rawEnd = timeMinutes(clock.endTime) + found.shift;
    const nightShift = cut > 0 && rawStart < cut && eveningBefore(dates, found.day) ? 1440 : 0;
    const start = rawStart + nightShift;
    const end = rawEnd + nightShift;
    earliest = Math.min(earliest, start);
    latest = Math.max(latest, end > dayEnd ? Math.max(dayEnd, start + 60, end % 1440) : end);
  }
  return { earliest, latest };
}

export function shiftedNow(now: AgendaOptions["now"], dates: ReturnType<typeof calendarDays>, cut: number) {
  if (!now) return undefined;
  const minute = timeMinutes(now.time);
  if (cut > 0 && minute < cut) {
    const prev = eveningBefore(dates, now.day);
    if (prev) return { day: prev, minute: minute + 1440 };
  }
  return { day: now.day, minute };
}

export function resolveAgendaSpans(
  timedItems: TimedItem[],
  separatePlans: AgendaOptions["trip"]["separatePlans"],
  tripDates: CalendarDay[],
  opening: number,
  planningEnd: number,
  wholeTrip: boolean,
) {
  const baseTimed = daySpans(timedItems, tripDates, 0);
  if (wholeTrip) return { cutHour: 0, timed: baseTimed, baseTimed };
  const hourFor = (end: number) => Math.min(opening, Math.max(0, Math.ceil(end / 60) - 24));
  let cutHour = hourFor(planningEnd);
  let timed = baseTimed;
  for (;;) {
    const cut = cutHour * 60;
    if (cut > 0) timed = daySpans(timedItems, tripDates, cut);
    const periods = separatePlansBounds(separatePlans, tripDates, cut);
    const lastEnd = Math.max(planningEnd, ...timed.map((span) => span.end), periods.latest);
    const nextCut = hourFor(lastEnd);
    if (nextCut <= cutHour) return { cutHour, timed, baseTimed };
    cutHour = nextCut;
  }
}
