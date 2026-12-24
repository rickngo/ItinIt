"use client";

import { ClockFading } from "lucide-react";
import { localEndpoint } from "@/lib/model";
import { AgendaBoard } from "./AgendaBoard";
import type { AgendaOptions } from "./agendaProps";
import { AnytimeCell, anytimeIdeas, ClockCell } from "./AgendaStrips";
import { DayColumn } from "./DayColumn";
import { DayHead } from "./DayHead";
import { StayCell } from "./StayRow";
import { useTripList } from "./useAgenda";

/** The whole trip as one list, day after day. Each date stays in view while its day scrolls. */
export function TripList(props: AgendaOptions) {
  const agenda = useTripList(props);
  return (
    <AgendaBoard agenda={agenda} label="Scroll through the trip">
      {agenda.dayAgenda.map((layout) => {
        const { day } = layout;
        return (
          <section key={day} className="ag-day" data-ag-section={day}>
            <DayHead agenda={agenda} day={day} />
            <div className="ag-strip ag-stays">
              <StayCell agenda={agenda} day={day} />
            </div>
            {agenda.clockChanges.some((change) => localEndpoint(change).date === day) && (
              <div className="ag-strip ag-clocks">
                <ClockCell agenda={agenda} day={day} />
              </div>
            )}
            {anytimeIdeas(agenda, day).length > 0 && (
              <div className="ag-strip ag-anytime">
                <span className="ag-label">
                  <ClockFading size={16} role="img" aria-label="Anytime" />
                </span>
                <AnytimeCell agenda={agenda} day={day} open />
              </div>
            )}
            <DayColumn agenda={agenda} layout={layout} />
          </section>
        );
      })}
    </AgendaBoard>
  );
}
