"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayHead } from "./DayHead";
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

/** The part that stays in view while the hours scroll: dates and stays. */
export function AgendaHeader({ agenda }: { agenda: CalendarState }) {
  const { days, pinned } = agenda;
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
      <StayRow agenda={agenda} />
    </div>
  );
}
