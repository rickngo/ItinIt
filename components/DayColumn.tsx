"use client";

import { Fragment } from "react";
import { DayGap } from "./DayGap";
import { PlanHeader } from "./PlanHeader";
import { RegionCard } from "./RegionCard";
import { ResizeHandle } from "./ResizeHandle";
import { VisitCard } from "./VisitCard";
import { clockLabel, dayGaps, minuteTime } from "./agendaLayout";
import type { AgendaState } from "./useAgenda";
import type { AgendaPlan } from "./useAgendaPlan";

/** One day of plans, and the free time between them. */
export function DayColumn({
  agenda,
  layout,
}: {
  agenda: AgendaState;
  layout: AgendaPlan["dayAgenda"][number];
}) {
  const {
    allowDrop,
    canAdd,
    notePress,
    pressClosesStops,
    endPress,
    drop,
    dropTarget,
    feedback,
    from,
    hourHeight,
    list,
    now,
    onAdd,
    onResizeSplit,
    planningEnd,
    planningStart,
    preview,
    proposal,
    readOnly,
    selecting,
    timeAtDrag,
    timeAtY,
    timed,
    today,
    trip,
  } = agenda;
  const { day, regions, visible, windows: periods } = layout;
  const gaps = dayGaps(visible, planningStart, planningEnd, periods);
  const rows = [...visible, ...gaps].sort((a, b) => a.start - b.start);
  const current = today !== undefined && now?.day === day ? today : undefined;
  const nowLine = current !== undefined && (
    <div
      className="ag-now"
      role="time"
      style={list ? undefined : { top: (current / 60 - from) * hourHeight }}
    >
      <span className={list ? undefined : "ag-sr"}>Now · {clockLabel(current)}</span>
    </div>
  );
  const active = list && current !== undefined ? rows.find((row) => row.end > current) : undefined;
  const resizing =
    preview &&
    (timed.find((span) => span.item.id === preview.id)?.item.date === day ||
      periods.some((span) => span.last && span.split.id === preview.id));
  const proposed = resizing ? preview.end : dropTarget?.day === day ? dropTarget.minute : undefined;
  return (
    <div
      data-ag-day={day}
      className={`ag-column${dropTarget?.day === day ? " ag-over" : ""}`}
      onDragOver={(event) => {
        allowDrop(event, {
          day,
          minute: timeAtDrag(event, event.currentTarget),
        });
      }}
      onDrop={(event) =>
        drop(event, {
          day,
          minute: timeAtDrag(event, event.currentTarget),
        })
      }
      onPointerDownCapture={notePress}
      onClick={(event) => {
        if (pressClosesStops()) {
          endPress();
          return;
        }
        if (canAdd && day >= trip.startDate && day <= trip.endDate && event.target === event.currentTarget)
          onAdd?.(day, minuteTime(list ? planningStart : timeAtY(event.currentTarget, event.clientY)));
      }}
    >
      {!list &&
        periods.map((w) => (
          <Fragment key={w.split.id}>
            <div
              className="ag-plan-tint"
              style={{
                top: (w.start / 60 - from) * hourHeight,
                height:
                  (((preview?.id === w.split.id && w.last ? preview.end : w.end) - w.start) / 60) *
                  hourHeight,
              }}
            >
              {w.last && !selecting && !readOnly && onResizeSplit && (
                <ResizeHandle agenda={agenda} span={w} />
              )}
            </div>
            {w.header !== undefined && <PlanHeader agenda={agenda} span={w} />}
          </Fragment>
        ))}
      {proposed !== undefined && feedback && (
        <div
          className="ag-proposal"
          ref={proposal}
          data-conflict={feedback.conflict}
          style={list ? undefined : { top: (proposed / 60 - from) * hourHeight }}
        >
          <div className="ag-drop-line">
            <span>{clockLabel(proposed)}</span>
          </div>
          <div className="ag-feedback" role="status">
            <b>{feedback.range}</b> {feedback.booked && "Booked · "}
            {feedback.status}
          </div>
        </div>
      )}
      {rows.map((span, index) => {
        const region = "item" in span && regions.get(span.item.id);
        const key = "item" in span ? span.item.id + (span.legSegment ?? "") : "gap" + span.start;
        return (
          <Fragment key={key}>
            {list &&
              periods
                .filter((w) => w.start <= span.start && (!index || w.start > rows[index - 1].start))
                .map((w) => <PlanHeader key={w.split.id} agenda={agenda} span={w} />)}
            {active === span && nowLine}
            {"item" in span ? (
              region ? (
                <RegionCard agenda={agenda} span={span} layout={region} />
              ) : (
                <VisitCard agenda={agenda} span={span} baseline={from * 60} />
              )
            ) : (
              <DayGap
                agenda={agenda}
                day={day}
                gap={span}
                separate={periods.some((w) => span.start >= w.start && span.end <= w.end)}
              />
            )}
          </Fragment>
        );
      })}
      {list &&
        periods
          .filter((w) => w.start > (rows.at(-1)?.start ?? -1))
          .map((w) => <PlanHeader key={w.split.id} agenda={agenda} span={w} />)}
      {!active && nowLine}
    </div>
  );
}
