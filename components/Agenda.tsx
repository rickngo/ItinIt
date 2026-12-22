"use client";

import { useRef } from "react";
import type { CSSProperties } from "react";
import { formatTime } from "@/lib/model";
import { cardSettings } from "./AgendaCard";
import { AgendaHeader } from "./AgendaHeader";
import { initialSettings } from "./AgendaSettings";
import { AnytimeRow, ClockRow } from "./AgendaStrips";
import { DayColumn } from "./DayColumn";
import { useExpandingCardNames } from "./ExpandingNames";
import { minuteTime } from "./agendaLayout";
import type { AgendaProps } from "./agendaProps";
import { useAgenda } from "./useAgenda";
import "./agenda.css";

/** The trip as a calendar, or as a list of each day. */
export default function Agenda({
  colors = {},
  readOnly = false,
  saving = false,
  overview = false,
  settings = initialSettings,
  cards = cardSettings.parse({}),
  ...props
}: AgendaProps) {
  const board = useRef<HTMLElement>(null);
  const cardName = useExpandingCardNames(board);
  const agenda = useAgenda({ ...props, colors, readOnly, saving, overview, settings, cards });
  const {
    dayAgenda,
    hasFlexible,
    hourHeight,
    hours,
    landings,
    list,
    rememberClickedDay,
    scrollRef,
    scrollWhileDragging,
    setDropTarget,
    stopEdgeScroll,
    stopPaging,
    followScroll,
    trip,
    widths,
  } = agenda;

  return (
    <section
      ref={board}
      className={`ag-board${list ? " ag-list" : ""}`}
      data-density={settings.days}
      data-overview={overview}
      aria-label={`${trip.title} daily agenda`}
      aria-busy={saving || undefined}
    >
      <div
        className="ag-scroll"
        ref={scrollRef}
        inert={saving}
        onScroll={(event) => followScroll(event.currentTarget)}
        onScrollEnd={stopPaging}
        onWheel={stopPaging}
        onPointerDown={(event) => {
          if (!(event.target as Element).closest(".ag-pager")) stopPaging();
        }}
        onClickCapture={rememberClickedDay}
        tabIndex={0}
        aria-label="Scroll through trip days and hours"
        onDragEnterCapture={scrollWhileDragging}
        onDragOverCapture={scrollWhileDragging}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            stopEdgeScroll();
            setDropTarget(null);
          }
        }}
      >
        <div
          className="ag-surface"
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
          {landings.length > 0 && <ClockRow agenda={agenda} />}
          {hasFlexible && <AnytimeRow agenda={agenda} />}
          <div
            className="ag-row ag-timeline"
            style={list ? undefined : { height: hours.length * hourHeight }}
          >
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
        </div>
      </div>
      {cardName}
    </section>
  );
}
