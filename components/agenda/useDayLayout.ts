import { useMemo } from "react";
import { agendaScale, separatePlansSpans } from "./agendaLayout";
import type { AgendaOptions } from "./agendaProps";
import type { useAgendaDays } from "./useAgendaDays";

/** Where everything stands in its day, and how wide each day must be for it. */
export function useDayLayout(
  { settings, trip }: AgendaOptions,
  { cut, dates, dayStart, firstHour, opening, timed, until }: ReturnType<typeof useAgendaDays>,
  available: number,
) {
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
    return !settings.list && columns > 1
      ? `max(var(--ag-day-min), ${columns} * var(${lane}))`
      : "var(--ag-day-min)";
  });
  const hours = Array.from({ length: Math.max(0, until - firstHour) }, (_, i) => firstHour + i);
  return { cardMinimum, dayAgenda, hourHeight, hours, layoutDay, placement, widths };
}
