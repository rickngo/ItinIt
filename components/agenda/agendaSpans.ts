import {
  type CalendarDay,
  type calendarDays,
  type TimedItem,
  timeMinutes,
  type TravelClock,
} from "@/lib/model";
import { daySpans, eveningBefore } from "./agendaLayout";
import { type PlansCalendar, separatePlansReach } from "./separatePlansSpans";
import type { AgendaOptions } from "./agendaProps";

export function separatePlansBounds(
  periods: AgendaOptions["trip"]["separatePlans"],
  calendar: PlansCalendar,
) {
  let earliest = Infinity;
  let latest = -Infinity;
  for (const period of periods) {
    const { start, end } = separatePlansReach(period, calendar);
    earliest = Math.min(earliest, start);
    latest = Math.max(latest, end);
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
  clock: TravelClock,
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
    const periods = separatePlansBounds(separatePlans, { days: tripDates, cut, clock });
    const lastEnd = Math.max(planningEnd, ...timed.map((span) => span.end), periods.latest);
    const nextCut = hourFor(lastEnd);
    if (nextCut <= cutHour) return { cutHour, timed, baseTimed };
    cutHour = nextCut;
  }
}
