"use client";

import type { CSSProperties } from "react";
import { formatTime } from "@/lib/model";
import { AgendaBoard } from "./days/AgendaBoard";
import { cardSettings } from "./cards/AgendaCard";
import { AgendaHeader } from "./controls/AgendaHeader";
import { initialSettings } from "./controls/AgendaSettings";
import { AnytimeRow, ClockRow } from "./days/AgendaStrips";
import { DayColumn } from "./days/DayColumn";
import { TripList } from "./TripList";
import { minuteTime } from "./agendaLayout";
import type { AgendaOptions, AgendaProps } from "./agendaProps";
import { useCalendar } from "./useAgenda";
import "./styles/agenda.css";
import "./styles/phone-agenda.css";

export default function Agenda({
  colors = {},
  readOnly = false,
  saving = false,
  overview = false,
  settings = initialSettings,
  cards = cardSettings.parse({}),
  ...props
}: AgendaProps) {
  const options = { ...props, colors, readOnly, saving, overview, settings, cards };
  return settings.phone && settings.list ? <TripList {...options} /> : <Calendar {...options} />;
}

function Calendar(props: AgendaOptions) {
  const agenda = useCalendar(props);
  const { clockChanges, dayAgenda, hasFlexible, hourHeight, hours, list, settings, widths } = agenda;
  return (
    <AgendaBoard
      agenda={agenda}
      label="Scroll through trip days and hours"
      style={
        {
          "--ag-hour": hourHeight + "px",
          "--ag-days": settings.days === "Auto" ? 5 : Number(settings.days),
          "--ag-columns": widths.map((width) => `minmax(${width}, 1fr)`).join(" "),
          "--ag-grid-min": `calc(var(--ag-gutter) + ${widths.join(" + ")})`,
        } as CSSProperties
      }
    >
      <AgendaHeader agenda={agenda} />
      {clockChanges.length > 0 && <ClockRow agenda={agenda} />}
      {hasFlexible && <AnytimeRow agenda={agenda} />}
      <div className="ag-row ag-timeline" style={list ? undefined : { height: hours.length * hourHeight }}>
        <div className="ag-gutter ag-axis">
          {!list &&
            hours.map((hour) => (
              <div className="ag-tick" key={hour} data-skip={hourHeight < 15 && hour % 2 === 1}>
                {formatTime(minuteTime(hour * 60)).replace(":00", "")}
                {hour === 24 && <small> +1 day</small>}
              </div>
            ))}
        </div>
        {dayAgenda.map((layout) => (
          <DayColumn key={layout.day} agenda={agenda} layout={layout} />
        ))}
      </div>
    </AgendaBoard>
  );
}
