"use client";

import { formatDate, formatTime } from "@/lib/model";
import { DayAdd } from "./DayAdd";
import { dayAreas, DayPlaces } from "./DayPlaces";
import type { AgendaState } from "./useAgenda";

/** A day's date, where it goes, and a way to add to it. */
export function DayHead({ agenda, day }: { agenda: AgendaState; day: string }) {
  const {
    canEdit,
    dropTarget,
    focusDay,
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
  const label = (
    <div className="ag-day-label" aria-current={today ? "date" : undefined}>
      <span className="ag-date">{Number(day.slice(-2))}</span>
      <div className="ag-weekday">
        {formatDate(day, { weekday: "short" })}
        {severalMonths && " · " + formatDate(day, { month: "short" })}
        {phone && areas.length > 0 && (
          <span className="ag-place">
            <span>{areas[0]}</span>
            {areas.length > 1 && <small>+{areas.length - 1}</small>}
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
      data-working={focusDay === day}
      // In a list the heading takes plans for any time of its day.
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
          aria-label={"Open " + formatDate(day)}
          onClick={() => onOpenDay(day)}
        >
          {label}
        </button>
      ) : (
        label
      )}
      {!several && showAdd && day >= trip.startDate && day <= trip.endDate && (
        <DayAdd agenda={agenda} day={day} />
      )}
    </div>
  );
}
