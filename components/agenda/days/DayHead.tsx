"use client";
import { dayMemo } from "./dayMemo";

import { dateOf, duringTrip, formatDate, formatTime, zoneOf } from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { dayName } from "../../ui/dayName";
import { DayDot } from "../../ui/marks/DayDot";
import { DayAdd } from "./DayAdd";
import { DayPlaces } from "./DayPlaces";
import type { AgendaState } from "../useAgenda";

function Weekday({ agenda: { dayColors, severalMonths }, day }: { agenda: AgendaState; day: string }) {
  const date = dateOf(day);
  return (
    <>
      <DayDot colors={dayColors} day={day} />
      {formatDate(date, { weekday: "short" })}
      {severalMonths && " · " + formatDate(date, { month: "short" })}
    </>
  );
}

export const DayHead = dayMemo(function DayHead({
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
    names,
    now,
    onEdit,
    onOpenDay,
    places,
    selecting,
    settings: { phone, days: visibleDays },
    showAdd,
    trip,
  } = agenda;
  const today = now?.day === day;
  const plans = onEdit && !today ? places.get(day) : undefined;
  const several = phone && !list && visibleDays !== "1";
  const zone = zoneOf(day);
  const known = (onEdit && !today && names.get(day)) || [];
  const shown = !known.length && zone ? [zoneName(zone)] : known;
  const opens = !phone && !!plans;
  const date = dateOf(day);
  const label = (
    <div className="ag-day-label" aria-current={today ? "date" : undefined}>
      <span className="ag-date">{Number(date.slice(-2))}</span>
      <div className="ag-weekday">
        <Weekday agenda={agenda} day={day} />
        {!opens && shown.length > 0 && (
          <span className="ag-place">
            <span>{shown[0]}</span>
            {shown.length > 1 && <small>+{shown.length - 1}</small>}
          </span>
        )}
        {opens && (
          <DayPlaces
            day={day}
            names={shown}
            plans={plans}
            edit={canEdit && !selecting ? onEdit : undefined}
          />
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
