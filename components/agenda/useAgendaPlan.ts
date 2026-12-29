import { type HTMLAttributes, useMemo } from "react";
import { nightInfo } from "@/lib/stays";
import {
  agendaItems,
  clockChanges,
  clockFields,
  isTimed,
  timeMinutes,
  travelClock,
  tripDays,
} from "@/lib/model";
import type { Selection } from "../selection/selection";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { earliestPlans } from "./days/earliestPlans";
import { dayPlaces } from "./days/DayPlaces";
import { suggestedTransport } from "./days/suggestedTransport";
import { agendaScale, separatePlansSpans, transportSpans } from "./agendaLayout";
import type { AgendaOptions } from "./agendaProps";
import { useSeparatePlans } from "./separatePlans/useSeparatePlans";
import { withNewZone, zoneLines } from "./zoneLines";

const signRoom = { phone: 44, desktop: 36 };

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
  const zones = useMemo(() => zoneLines(clock), [clock]);
  const timed = useMemo(
    () =>
      items
        .filter(isTimed)
        .flatMap(transportSpans)
        .map((span) => withNewZone(span, zones)),
    [items, zones],
  );
  const stays = items.filter((item) => item.kind === "stay");
  const places = useMemo(() => dayPlaces(own), [own]);
  const ways = useMemo(
    () => suggestedTransport(trip, travelerId, settings.closedWays),
    [trip, travelerId, settings.closedWays],
  );
  const days = useMemo(() => {
    const dates = timed.map((span) => span.item.date);
    return tripDays({
      startDate: [trip.startDate, ...dates].sort()[0]!,
      endDate: [trip.endDate, ...dates].sort().at(-1)!,
    });
  }, [timed, trip.startDate, trip.endDate]);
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
  const earliest = useMemo(() => earliestPlans(timed, opening * 60), [timed, opening]);
  const aboveOpening = earliest.size ? signRoom[settings.phone ? "phone" : "desktop"] : 0;
  const hourHeight = {
    Compact: 40,
    Comfortable: 53,
    Detailed: 86,
    "Fit day": (available - aboveOpening) / (until - opening),
  }[settings.zoom];
  const { layoutDay, placement, cardMinimum } = useMemo(() => agendaScale(hourHeight), [hourHeight]);
  const dayAgenda = useMemo(
    () => days.map((day) => layoutDay(day, timed, separatePlansSpans(trip.separatePlans, day, until * 60))),
    [days, layoutDay, timed, trip.separatePlans, until],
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
    ways,
    days,
    overnights,
    list,
    planningStart,
    planningEnd,
    today,
    opening,
    openingTop: Math.max(0, opening * hourHeight - aboveOpening),
    earliest,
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
