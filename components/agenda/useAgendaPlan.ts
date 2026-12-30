import { type HTMLAttributes, useMemo } from "react";
import { nightInfo } from "@/lib/stays";
import {
  agendaItems,
  calendarDays,
  dateOf,
  clockChanges,
  clockFields,
  isTimed,
  type Leg,
  modeOf,
  timeMinutes,
  transportFor,
  travelClock,
  tripDays,
} from "@/lib/model";
import type { Selection } from "../selection/selection";
import { useAirportCities } from "../ui/hooks/useAirportCities";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { earlierPlans } from "./days/earlierPlans";
import { dayNames, ridesOf } from "./days/dayNames";
import { dayPlaces } from "./days/DayPlaces";
import { suggestedTransport } from "./days/suggestedTransport";
import { agendaScale, separatePlansSpans, calendarSpans, dayOfSpan } from "./agendaLayout";
import type { AgendaOptions } from "./agendaProps";
import { useSeparatePlans } from "./separatePlans/useSeparatePlans";
import { withNewZone, zoneLines } from "./zoneLines";

export function useAgendaPlan(options: AgendaOptions, selection: Selection | undefined, available: number) {
  const { now, onAddStay, onEdit, onMove, onResize, readOnly, settings, travelerId, trip } = options;
  const { active: selecting, handlers, ids } = selection ?? {};
  const labels = useItineraryNames();
  const { follows } = settings;
  const { ownClock } = options;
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
  const zones = useMemo(() => zoneLines(clock, tripDates), [clock, tripDates]);
  const timed = useMemo(
    () =>
      items
        .filter(isTimed)
        .flatMap((item) => calendarSpans(item, tripDates))
        .map((span) => withNewZone(span, zones)),
    [items, zones, tripDates],
  );
  const stays = items.filter((item) => item.kind === "stay");
  const places = useMemo(() => dayPlaces(own), [own]);
  const ways = useMemo(
    () => suggestedTransport(trip, travelerId, settings.closedWays),
    [trip, travelerId, settings.closedWays],
  );
  const dates = useMemo(() => {
    const shown = timed.map((span) => dateOf(dayOfSpan(span)));
    return calendarDays(clock, {
      startDate: [trip.startDate, ...shown].sort()[0]!,
      endDate: [trip.endDate, ...shown].sort().at(-1)!,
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
  const list = settings.list;
  const planningStart = timeMinutes(settings.start);
  const planningEnd = timeMinutes(settings.end) + (settings.end <= settings.start ? 1440 : 0);
  const today = now && timeMinutes(now.time);
  const lastEnd = useMemo(() => {
    const windows = trip.separatePlans.map((separatePlans) => {
      const clock = clockFields(separatePlans.time);
      const end = timeMinutes(clock.endTime);
      return end > 1440 ? Math.max(1440, timeMinutes(clock.time) + 60, end % 1440) : end;
    });
    return Math.max(...timed.map((span) => span.end), ...windows);
  }, [trip.separatePlans, timed]);
  const opening = Math.floor(planningStart / 60);
  const until = Math.ceil(Math.max(planningEnd, lastEnd, today === undefined ? 0 : today + 1) / 60);
  const earlier = useMemo(() => earlierPlans(timed, opening * 60), [timed, opening]);
  const hourHeight = { Compact: 40, Comfortable: 53, Detailed: 86, "Fit day": available / (until - opening) }[
    settings.zoom
  ];
  const { layoutDay, placement, cardMinimum } = useMemo(() => agendaScale(hourHeight), [hourHeight]);
  const dayAgenda = useMemo(
    () =>
      dates.map((date) => ({
        ...layoutDay(date.day, timed, separatePlansSpans(trip.separatePlans, date.day, until * 60, dates)),
        from: date.from,
        until: date.until,
      })),
    [dates, layoutDay, timed, trip.separatePlans, until],
  );
  const widths = dayAgenda.map(({ columns, regions }) => {
    if (settings.phone) return "var(--ag-day-min)";
    const lane = regions.size ? "--ag-region-lane-min" : "--ag-lane-min";
    return !list && columns > 1 ? `max(var(--ag-day-min), ${columns} * var(${lane}))` : "var(--ag-day-min)";
  });
  const hours = Array.from({ length: until }, (_, hour) => hour);
  const hasFlexible = items.some((item) => item.kind === "idea" && !item.parentId);
  const severalMonths = trip.startDate.slice(0, 7) !== trip.endDate.slice(0, 7);
  function pick(id: string): HTMLAttributes<HTMLElement> {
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
    planningStart,
    planningEnd,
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
