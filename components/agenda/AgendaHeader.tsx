"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayHead } from "./DayHead";
import { PlanHeader } from "./PlanHeader";
import { StayRow } from "./StayRow";
import type { CalendarState } from "./useAgenda";

/** Moves the calendar by a day. */
function DayButtons({ agenda }: { agenda: CalendarState }) {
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
export function AgendaHeader({ agenda }: { agenda: CalendarState }) {
  const { dayAgenda, days, list, pinned } = agenda;
  return (
    <div className="ag-pinned" ref={pinned}>
      <div className="ag-row ag-head">
        <div className="ag-gutter ag-pager">
          {/* A phone swipes instead. */}
          {!agenda.settings.phone && <DayButtons agenda={agenda} />}
        </div>
        {days.map((day) => (
          <DayHead key={day} agenda={agenda} day={day} />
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
