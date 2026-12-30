"use client";

import { memo } from "react";
import { dateOf, duringTrip, formatDate, formatTime, zoneOf } from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { dayName } from "../../ui/dayName";
import { DayAdd } from "./DayAdd";
import { dayAreas, DayPlaces } from "./DayPlaces";
import type { AgendaState } from "../useAgenda";

export const DayHead = memo(function DayHead({
  agenda,
  day,
  working,
}: {
  agenda: AgendaState;
  day: string;
  working: boolean;
}) {
  const {
    canEdit,
    dropTarget,
    list,
    now,
    onEdit,
    onOpenDay,
    places,
    selecting,
    settings: { phone, days: visibleDays },
    severalMonths,
    showAdd,
    trip,
  } = agenda;
  const today = now?.day === day;
  const plans = onEdit && !today ? places.get(day) : undefined;
  const areas = phone && plans ? dayAreas(plans) : [];
  const several = phone && !list && visibleDays !== "1";
  const zone = zoneOf(day);
  const date = dateOf(day);
  const label = (
    <div className="ag-day-label" aria-current={today ? "date" : undefined}>
      <span className="ag-date">{Number(date.slice(-2))}</span>
      <div className="ag-weekday">
        {formatDate(date, { weekday: "short" })}
        {severalMonths && " · " + formatDate(date, { month: "short" })}
        {((phone && areas.length > 0) || (zone && !plans)) && (
          <span className="ag-place">
            <span>{zone ? zoneName(zone) : areas[0]}</span>
            {!zone && areas.length > 1 && <small>+{areas.length - 1}</small>}
          </span>
        )}
        {!phone && plans && (
          <DayPlaces day={day} plans={plans} edit={canEdit && !selecting ? onEdit : undefined} />
        )}
        {today && (
          <strong className="ag-today-clock">
            <span>Today · </span>
            {formatTime(now.time)}
          </strong>
        )}
      </div>
    </div>
  );
  return (
    <div
      className="ag-day-head"
      data-ag-header={day}
      data-working={working}
      {...(list && {
        "data-ag-strip": "idea",
        "data-ag-strip-day": day,
        "data-drop": dropTarget?.strip === "idea" && dropTarget.day === day,
      })}
    >
      {several && onOpenDay ? (
        <button
          type="button"
          className="ag-open-day"
          aria-label={"Open " + dayName(day)}
          onClick={() => onOpenDay(day)}
        >
          {label}
        </button>
      ) : (
        label
      )}
      {!several && showAdd && duringTrip(trip, day) && <DayAdd agenda={agenda} day={day} />}
    </div>
  );
});
