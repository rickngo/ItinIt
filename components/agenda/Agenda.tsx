"use client";

import type { CSSProperties } from "react";
import { formatTime, minuteTime } from "@/lib/model";
import { AgendaBoard } from "./days/AgendaBoard";
import { cardSettings } from "./cards/AgendaCard";
import { AgendaHeader } from "./controls/AgendaHeader";
import { type AgendaSettings, initialSettings } from "./controls/AgendaSettings";
import { AnytimeRow } from "./days/AgendaStrips";
import { DayColumn } from "./days/DayColumn";
import { TripList } from "./TripList";
import type { AgendaOptions, AgendaProps, AgendaView } from "./agendaProps";
import { useSteady } from "../ui/hooks/useSteady";
import { useCalendar } from "./useAgenda";

/** Leaves out the clock and the open settings panel, which don’t change how a day looks. */
const shownSettings = ({
  anytime,
  closedStays,
  closedWays,
  days,
  end,
  follows,
  list,
  phone,
  start,
  zoom,
}: AgendaSettings): AgendaSettings => ({
  anytime,
  closedStays,
  closedWays,
  days,
  end,
  follows,
  list,
  phone,
  start,
  zoom,
});

const defaultCards = cardSettings.parse({});

type Handlers = Pick<AgendaOptions, Extract<keyof AgendaOptions, `on${string}`>>;

const handlersIn = (props: Handlers) =>
  Object.fromEntries(Object.entries(props).filter(([name]) => name.startsWith("on"))) as Handlers;

export default function Agenda({
  colors = {},
  readOnly = false,
  overview = false,
  settings = initialSettings,
  cards = defaultCards,
  saving,
  unsavedDetails,
  ownEdit,
  selection,
  focusDay,
  editingDay,
  panelOpen,
  reveal,
  onVisibleDay,
  ...props
}: AgendaProps) {
  const view = {
    saving,
    unsavedDetails,
    ownEdit,
    selection,
    focusDay,
    editingDay,
    panelOpen,
    reveal,
    onVisibleDay,
  };
  const options = {
    ...props,
    ...useSteady(handlersIn(props)),
    colors,
    readOnly,
    overview,
    settings: shownSettings(settings),
    cards,
  };
  return settings.phone && settings.list ? (
    <TripList options={options} view={view} />
  ) : (
    <Calendar options={options} view={view} />
  );
}

function Calendar({ options, view }: { options: AgendaOptions; view: AgendaView }) {
  const agenda = useCalendar(options, view);
  const { dayAgenda, hasFlexible, hourHeight, hours, list, opening, settings, widths } = agenda;
  return (
    <AgendaBoard
      agenda={agenda}
      label="Scroll through trip days and hours"
      style={
        {
          "--ag-hour": hourHeight + "px",
          "--ag-opening": list ? undefined : opening * hourHeight + "px",
          "--ag-days": settings.days === "Auto" ? 5 : Number(settings.days),
          "--ag-columns": widths.map((width) => `minmax(${width}, 1fr)`).join(" "),
          "--ag-grid-min": `calc(var(--ag-gutter) + ${widths.join(" + ")})`,
        } as CSSProperties
      }
    >
      <AgendaHeader agenda={agenda} />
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
          <DayColumn key={layout.day} agenda={agenda.onDay(layout.day)} layout={layout} />
        ))}
      </div>
    </AgendaBoard>
  );
}
