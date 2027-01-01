import { type HTMLAttributes, useMemo } from "react";
import { nightInfo } from "@/lib/stays";
import {
  type SelectedId,
  agendaItems,
  type CalendarDay,
  calendarDays,
  dateOf,
  dayAt,
  clockChanges,
  clockFields,
  isTimed,
  type Leg,
  modeOf,
  timeMinutes,
  transportFor,
  travelClock,
  tripDays,
  type TimedItem,
} from "@/lib/model";
import type { Selection } from "../selection/selection";
import { useAirportCities } from "../ui/hooks/useAirportCities";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { type EarlierPlan, earlierPlans } from "./days/earlierPlans";
import { dayNames, ridesOf } from "./days/dayNames";
import { dayPlaces } from "./days/DayPlaces";
import { suggestedTransport } from "./days/suggestedTransport";
import { agendaScale, separatePlansSpans, dayOfSpan, daySpans, eveningBefore } from "./agendaLayout";
import type { AgendaOptions } from "./agendaProps";
import { useSeparatePlans } from "./separatePlans/useSeparatePlans";
import { withNewZone, zoneLines } from "./zoneLines";
import { firstOf, lastOf } from "@/lib/sure";

function separatePlansBounds(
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

function shiftedNow(now: AgendaOptions["now"], dates: ReturnType<typeof calendarDays>, cut: number) {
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

export function useAgendaPlan(options: AgendaOptions, selection: Selection | undefined, available: number) {
  const { now, onAddStay, onEdit, onMove, onResize, readOnly, settings, travelerId, trip } = options;
  const { active: selecting, handlers, ids } = selection ?? {};
  const labels = useItineraryNames();
  const { follows } = settings;
  const { ownClock } = options;
  const list = settings.list;
  const planningStart = timeMinutes(settings.start);
  const planningEnd = timeMinutes(settings.end) + (settings.end <= settings.start ? 1440 : 0);
  const opening = Math.floor(planningStart / 60);
  const wholeTrip = Boolean(settings.phone && list);
  const own = useMemo(
    () => agendaItems(trip, travelerId, follows, ownClock),
    [trip, travelerId, follows, ownClock],
  );
  const separate = useSeparatePlans(options, own, selecting);
  const { items } = separate;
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
  const stays = items.filter((item) => item.kind === "stay");
  const places = useMemo(() => dayPlaces(own), [own]);
  const ways = useMemo(
    () => suggestedTransport(trip, travelerId, settings.closedWays),
    [trip, travelerId, settings.closedWays],
  );
  const dates = useMemo(() => {
    const shown = timed.map((span) => dateOf(dayOfSpan(span)));
    return calendarDays(clock, {
      startDate: firstOf([trip.startDate, ...shown].sort()),
      endDate: lastOf([trip.endDate, ...shown].sort()),
    });
  }, [timed, clock, trip.startDate, trip.endDate]);
  const legs = useMemo(
    () => transportFor(trip, travelerId ?? follows).flatMap((ride) => ride.legs),
    [trip, travelerId, follows],
  );
  const cities = useAirportCities(legs.some((leg) => modeOf(trip, leg).type === "Flight"));
  const names = useMemo(() => {
    const placeOf = (leg: Leg, end: "from" | "to") => {
      const place = leg.route[end].trim();
      return modeOf(trip, leg).type === "Flight" ? cities?.[place.toUpperCase()] : place.split(",")[0];
    };
    const rides = ridesOf(legs, dates, placeOf);
    return dayNames({ days: dates, plans: places, items: own, rides, clock });
  }, [trip, legs, cities, dates, places, own, clock]);
  const days = useMemo(() => dates.map(({ day }) => day), [dates]);
  const overnights = useMemo(
    () =>
      new Map(
        tripDays(trip)
          .slice(0, -1)
          .map((day) => [day, nightInfo(trip, day, travelerId)]),
      ),
    [trip, travelerId],
  );
  const nowPlace = useMemo(() => shiftedNow(now, dates, cut), [now, dates, cut]);
  const today = nowPlace?.minute;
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
  const hourHeight = {
    Compact: 40,
    Comfortable: 53,
    Detailed: 86,
    "Fit day": available / Math.max(1, until - opening),
  }[settings.zoom];
  const { layoutDay, placement, cardMinimum } = useMemo(
    () => agendaScale(hourHeight, dayStart),
    [hourHeight, dayStart],
  );
  const dayAgenda = useMemo(
    () =>
      dates.map((date) => ({
        ...layoutDay(
          date.day,
          timed,
          separatePlansSpans(trip.separatePlans, date.day, until * 60, dates, cut),
        ),
        from: date.from,
        until: date.until,
      })),
    [dates, layoutDay, timed, trip.separatePlans, until, cut],
  );
  const widths = dayAgenda.map(({ columns, regions }) => {
    if (settings.phone) return "var(--ag-day-min)";
    const lane = regions.size ? "--ag-region-lane-min" : "--ag-lane-min";
    return !list && columns > 1 ? `max(var(--ag-day-min), ${columns} * var(${lane}))` : "var(--ag-day-min)";
  });
  const hours = Array.from({ length: Math.max(0, until - firstHour) }, (_, i) => firstHour + i);
  const hasFlexible = items.some((item) => item.kind === "idea" && !item.parentId);
  const severalMonths = trip.startDate.slice(0, 7) !== trip.endDate.slice(0, 7);
  function pick(id: SelectedId): HTMLAttributes<HTMLElement> {
    if (!handlers || readOnly) return {};
    return {
      "aria-pressed": selecting ? ids?.includes(id) : undefined,
      ...handlers(id, () => {
        const source = items.find((i) => i.id === id);
        const rows =
          source?.kind === "stay"
            ? stays
            : source?.kind === "idea"
              ? items.filter((i) => i.kind === "idea" && i.parentId === source.parentId)
              : [
                  ...items.filter(isTimed),
                  ...trip.separatePlans.map((s) => ({ id: s.id, ...clockFields(s.time) })),
                ];
        return [...rows]
          .sort((a, b) => (a.date + "T" + a.time).localeCompare(b.date + "T" + b.time))
          .map((i) => i.id);
      }),
    };
  }
  const showAdd = !readOnly && Boolean(onAddStay);
  const canAdd = showAdd && !selecting;
  const canEdit = !readOnly && Boolean(onEdit);
  const canMove = !selecting && !readOnly && Boolean(onMove);
  const canResize = !selecting && !list && !readOnly && Boolean(onResize);
  return {
    ...options,
    ...separate,
    labels,
    layoutDay,
    clock,
    clockChanges: changes,
    zones,
    timed,
    stays,
    places,
    names,
    ways,
    dates,
    days,
    overnights,
    list,
    cut,
    firstHour,
    dayStart,
    planningStart,
    planningEnd,
    nowPlace,
    today,
    opening,
    earlier,
    until,
    hourHeight,
    placement,
    cardMinimum,
    dayAgenda,
    widths,
    hours,
    hasFlexible,
    selecting,
    severalMonths,
    pick,
    showAdd,
    canAdd,
    canEdit,
    canMove,
    canResize,
  };
}
export type AgendaPlan = ReturnType<typeof useAgendaPlan>;
