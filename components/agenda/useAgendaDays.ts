import { useMemo } from "react";
import {
  type AgendaItem,
  calendarDays,
  clockChanges,
  dateOf,
  isTimed,
  timeMinutes,
  travelClock,
} from "@/lib/model";
import { firstOf, lastOf } from "@/lib/sure";
import { dayOfSpan } from "./agendaLayout";
import type { AgendaOptions } from "./agendaProps";
import { resolveAgendaSpans, separatePlansBounds, shiftedNow } from "./agendaSpans";
import { type EarlierPlan, earlierPlans } from "./days/earlierPlans";
import { withNewZone, zoneLines } from "./zoneLines";

/** The clock that the calendar shows, where a day is cut, and which day and minute each plan is at. */
export function useAgendaDays(options: AgendaOptions, items: AgendaItem[]) {
  const { now, ownClock, settings, travelerId, trip } = options;
  const { follows, list } = settings;
  const planningStart = timeMinutes(settings.start);
  const planningEnd = timeMinutes(settings.end) + (settings.end <= settings.start ? 1440 : 0);
  const opening = Math.floor(planningStart / 60);
  const wholeTrip = Boolean(settings.phone && list);
  const clock = useMemo(
    () => ownClock ?? travelClock(trip, travelerId ?? follows),
    [trip, travelerId, follows, ownClock],
  );
  const changes = useMemo(() => clockChanges(clock), [clock]);
  const tripDates = useMemo(() => calendarDays(clock, trip), [clock, trip]);
  const timedItems = useMemo(() => items.filter(isTimed), [items]);
  const {
    cutHour,
    timed: rawTimed,
    baseTimed,
  } = useMemo(
    () => resolveAgendaSpans(timedItems, trip.separatePlans, tripDates, opening, planningEnd, wholeTrip),
    [timedItems, trip.separatePlans, tripDates, opening, planningEnd, wholeTrip],
  );
  const cut = cutHour * 60;
  const zones = useMemo(() => zoneLines(clock, tripDates, cut), [clock, tripDates, cut]);
  const timed = useMemo(() => rawTimed.map((span) => withNewZone(span, zones)), [rawTimed, zones]);
  const dates = useMemo(() => {
    const shown = timed.map((span) => dateOf(dayOfSpan(span)));
    return calendarDays(clock, {
      startDate: firstOf([trip.startDate, ...shown].sort()),
      endDate: lastOf([trip.endDate, ...shown].sort()),
    });
  }, [timed, clock, trip.startDate, trip.endDate]);
  const days = useMemo(() => dates.map(({ day }) => day), [dates]);
  const nowPlace = useMemo(() => shiftedNow(now, dates, cut), [now, dates, cut]);
  const bounds = useMemo(() => {
    const periods = separatePlansBounds(trip.separatePlans, dates, cut);
    return {
      earliest: Math.min(...timed.map((span) => span.start), periods.earliest),
      lastEnd: Math.max(...timed.map((span) => span.end), periods.latest),
    };
  }, [trip.separatePlans, dates, cut, timed]);
  const firstHour = list ? 0 : Math.min(cutHour, Math.floor(bounds.earliest / 60));
  const dayStart = firstHour * 60;
  const until = Math.ceil(
    Math.max(planningEnd, bounds.lastEnd, nowPlace && nowPlace.minute >= dayStart ? nowPlace.minute + 1 : 0) /
      60,
  );
  const earlier = useMemo(() => {
    if (list) return new Map<string, EarlierPlan[]>();
    return earlierPlans(baseTimed, opening * 60, new Set(days));
  }, [list, baseTimed, opening, days]);
  return {
    clock,
    clockChanges: changes,
    cut,
    dates,
    days,
    dayStart,
    earlier,
    firstHour,
    nowPlace,
    opening,
    planningEnd,
    planningStart,
    timed,
    today: nowPlace?.minute,
    until,
    zones,
  };
}
