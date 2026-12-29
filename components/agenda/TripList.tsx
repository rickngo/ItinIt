"use client";

import { ClockFading } from "lucide-react";
import { AgendaBoard } from "./days/AgendaBoard";
import type { AgendaOptions, AgendaView } from "./agendaProps";
import { AnytimeCell, anytimeIdeas } from "./days/AgendaStrips";
import { DayColumn } from "./days/DayColumn";
import { DayHead } from "./days/DayHead";
import { StayCell } from "./days/StayRow";
import { useTripList } from "./useAgenda";

export function TripList({ options, view }: { options: AgendaOptions; view: AgendaView }) {
  const agenda = useTripList(options, view);
  return (
    <AgendaBoard agenda={agenda} label="Scroll through the trip">
      {agenda.dayAgenda.map((layout) => {
        const { day } = layout;
        const shown = agenda.onDay(day);
        return (
          <section key={day} className="ag-day" data-ag-section={day}>
            <DayHead agenda={shown} day={day} working={agenda.focusDay === day} />
            <div className="ag-strip ag-stays">
              <StayCell agenda={shown} day={day} open />
            </div>
            {anytimeIdeas(agenda, day).length > 0 && (
              <div className="ag-strip ag-anytime">
                <span className="ag-label">
                  <ClockFading size={16} role="img" aria-label="Anytime" />
                </span>
                <AnytimeCell agenda={shown} day={day} open />
              </div>
            )}
            <DayColumn agenda={shown} layout={layout} />
          </section>
        );
      })}
    </AgendaBoard>
  );
}
