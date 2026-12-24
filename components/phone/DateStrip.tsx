import { useLayoutEffect, useRef } from "react";
import { formatDate, tripDays } from "@/lib/model";
import type { Planner } from "../planner/usePlanner";

/** Every day of the trip in one row. It follows the itinerary, and a tap goes to that day. */
export function DateStrip({ planner }: { planner: Planner }) {
  const { agenda, jump, trip, workingDay } = planner;
  const strip = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const row = strip.current;
    const day = row?.querySelector<HTMLElement>("[aria-current]");
    if (!row || !day) return;
    // Only the row itself moves, and only to bring the day into its middle.
    row.scrollTo({ left: day.offsetLeft - (row.clientWidth - day.offsetWidth) / 2 });
  }, [workingDay]);
  return (
    <nav className="date-strip" aria-label="Trip days" ref={strip}>
      {tripDays(trip).map((day) => (
        <button
          key={day}
          type="button"
          aria-label={formatDate(day, { weekday: "long", month: "long", day: "numeric" })}
          aria-current={day === workingDay ? "true" : undefined}
          data-today={agenda.now?.day === day}
          onClick={() => jump(day)}
        >
          {formatDate(day, { weekday: "short" })}
          <b>{Number(day.slice(-2))}</b>
        </button>
      ))}
    </nav>
  );
}
