"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { formatDate, formatTime } from "@/lib/model";
import { DayPlaces } from "./DayPlaces";
import { PlanHeader } from "./PlanHeader";
import { StayRow } from "./StayRow";
import type { AgendaState } from "./useAgenda";

/** Moves the calendar by a day. */
function DayButtons({ agenda }: { agenda: AgendaState }) {
  const { page, scrollLimits } = agenda;
  return (
    <>
      <button
        type="button"
        aria-label="Previous day"
        data-hint="Previous day"
        onClick={() => page(-1)}
        disabled={!scrollLimits.left}
      >
        <ChevronLeft size={16} />
      </button>
      <button
        type="button"
        aria-label="Next day"
        data-hint="Next day"
        onClick={() => page(1)}
        disabled={!scrollLimits.right}
      >
        <ChevronRight size={16} />
      </button>
    </>
  );
}

/** The part that stays in view while the hours scroll: dates, separate plans and stays. */
export function AgendaHeader({ agenda }: { agenda: AgendaState }) {
  const {
    canAdd,
    canEdit,
    dayAgenda,
    days,
    focusDay,
    list,
    now,
    onAdd,
    onEdit,
    pinned,
    places,
    selecting,
    severalMonths,
    showAdd,
    trip,
  } = agenda;
  return (
    <div className="ag-pinned" ref={pinned}>
      <div className="ag-row ag-head">
        <div className="ag-gutter ag-pager">
          <DayButtons agenda={agenda} />
        </div>
        {days.map((day) => (
          <div className="ag-day-head" data-ag-header={day} data-working={focusDay === day} key={day}>
            <div className="ag-day-label" aria-current={now?.day === day ? "date" : undefined}>
              <span className="ag-date">{Number(day.slice(-2))}</span>
              <div className="ag-weekday">
                {formatDate(day, { weekday: "short" })}
                {severalMonths && " · " + formatDate(day, { month: "short" })}
                {onEdit && now?.day !== day && places.has(day) && (
                  <DayPlaces
                    day={day}
                    plans={places.get(day)!}
                    edit={canEdit && !selecting ? onEdit : undefined}
                  />
                )}
                {now?.day === day && (
                  <strong className="ag-today-clock">
                    <span>Today · </span>
                    {formatTime(now.time)}
                  </strong>
                )}
              </div>
            </div>
            {showAdd && day >= trip.startDate && day <= trip.endDate && (
              <button
                type="button"
                className="ag-add"
                disabled={!canAdd}
                aria-label={`Add an activity on ${day}`}
                data-hint="Add activity"
                onClick={() => onAdd?.(day)}
              >
                <Plus size={16} />
              </button>
            )}
          </div>
        ))}
      </div>

      {!list && dayAgenda.some((d) => d.windows.some((w) => w.header === undefined)) && (
        <div className="ag-row ag-pinned-plans">
          <div className="ag-gutter" />
          {dayAgenda.map((d) => (
            <div key={d.day}>
              {d.windows
                .filter((w) => w.header === undefined)
                .map((w) => (
                  <PlanHeader key={w.split.id} agenda={agenda} span={w} pinned />
                ))}
            </div>
          ))}
        </div>
      )}
      <StayRow agenda={agenda} />
    </div>
  );
}
