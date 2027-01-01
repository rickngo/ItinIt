"use client";
import { dayMemo } from "./dayMemo";

import { clockLabel, duringTrip } from "@/lib/model";
import { type CSSProperties, Fragment, type MouseEvent, type PointerEvent, useState } from "react";
import { AddWay } from "./AddWay";
import { DayGap } from "./DayGap";
import { ZoneLine } from "./ZoneLine";
import { AddWindow } from "../../adding/AddWindow";
import { readTextScale } from "../../ui/hooks/useTextScale";
import { useAnchor } from "../../ui/hooks/useAnchor";
import { ParentCard } from "../cards/ParentCard";
import { SeparatePlansCard } from "../separatePlans/SeparatePlansCard";
import { SeparatePlansList } from "../separatePlans/SeparatePlansList";
import { VisitCard } from "../cards/VisitCard";
import {
  dayGaps,
  dayOfSpan,
  during,
  isParent,
  isVisit,
  type Positioned,
  type SeparatePlansSpan,
} from "../agendaLayout";
import { readOnlyPlan } from "../readOnlyPlan";
import { showsOpen } from "../separatePlans/useSeparatePlans";
import type { AgendaState } from "../useAgenda";
import type { AgendaPlan } from "../useAgendaPlan";
import { sure } from "@/lib/sure";

const wordsAndLine = 24;
const wayHeight = 40;

function plansUnder({ target, pointerType }: PointerEvent) {
  const gap =
    pointerType !== "touch" && (target as Element).closest<HTMLElement>(".ag-gap[data-separate-plans]");
  return gap && gap.clientHeight >= wordsAndLine * readTextScale() ? gap.dataset.separatePlans : undefined;
}

export const DayColumn = dayMemo(function DayColumn({
  agenda,
  layout,
}: {
  agenda: AgendaState;
  layout: AgendaPlan["dayAgenda"][number];
}) {
  const {
    allowDrop,
    canAdd,
    dayStart,
    onMenu,
    notePress,
    pressClosesStops,
    endPress,
    drop,
    dropTarget,
    feedback,
    guestPlan,
    guests,
    hourHeight,
    lifted,
    list,
    nowPlace,
    opened,
    planningEnd,
    planningStart,
    preview,
    proposal,
    timeAtDrag,
    timeAtY,
    timed,
    trip,
    zones,
    placement,
    cardMinimum,
    textScale,
  } = agenda;
  const { day, from = 0, until = Infinity, regions, visible, windows: periods } = layout;
  const [aimedPlans, aimAt] = useState<string>();
  const [adding, addAt] = useState<number>();
  const addAnchor = useAnchor("--add");
  const gaps = dayGaps(visible, Math.max(planningStart, from), Math.min(planningEnd, until), periods);
  const roomy = list
    ? undefined
    : gaps.find(
        (gap) =>
          ((gap.end - gap.start) / 60) * hourHeight >= wayHeight * textScale &&
          !periods.some((w) => during(gap, w)),
      );
  const rows = [...visible, ...gaps].sort((a, b) => a.start - b.start);
  const current =
    nowPlace?.day === day && (list || nowPlace.minute >= dayStart) ? nowPlace.minute : undefined;
  const nowLine = current !== undefined && (
    <div
      className="ag-now"
      role="time"
      style={list ? undefined : { top: ((current - dayStart) / 60) * hourHeight }}
    >
      <span className={list ? undefined : "ag-sr"}>Now · {clockLabel(current)}</span>
    </div>
  );
  const active = list && current !== undefined ? rows.find((row) => row.end > current) : undefined;
  const resizing =
    preview &&
    (timed.some((span) => span.item.id === preview.id && dayOfSpan(span) === day) ||
      periods.some(
        (span) =>
          (preview.start === undefined ? span.last : span.first) && span.separatePlans.id === preview.id,
      ));
  const proposed = resizing
    ? (preview.start ?? preview.end)
    : dropTarget?.day === day
      ? dropTarget.minute
      : undefined;
  const reading = readOnlyPlan(agenda);
  const withoutCard = zones.filter((line) => line.day === day && !line.leg);
  const onFreeTime = ({ target, currentTarget }: MouseEvent) =>
    target === currentTarget && duringTrip(trip, day);
  const pressedMinute = ({ clientY, currentTarget }: MouseEvent) =>
    list ? Math.max(planningStart, from) : timeAtY(currentTarget, clientY);
  function below(span: Positioned) {
    const { top, height } = placement(span, dayStart, cardMinimum(span));
    return Number(top) + Number(height) + 2;
  }
  function draw(row: (typeof rows)[number]) {
    const key = "item" in row ? row.item.id + (row.legSegment ?? "") : "gap" + row.start;
    const period = periods.find((w) => during(row, w));
    const raisedShare = opened?.side === "over" && period ? 1 / period.separatePlans.paths.length : 1;
    const span: typeof row = !list && period && showsOpen(opened, period) ? { ...row, raisedShare } : row;
    const own = "item" in row && guests.has(row.item.id) ? reading : agenda;
    const shown =
      "item" in row && period && period.separatePlans.id === lifted ? { ...own, lifted: row.item.id } : own;
    return (
      <Fragment key={key}>
        {active === row && nowLine}
        {isParent(span) && <ParentCard agenda={shown} span={span} layout={sure(regions.get(span.item.id))} />}
        {isVisit(span) && <VisitCard agenda={shown} span={span} />}
        {isVisit(span) && span.newZone && (
          <ZoneLine name={span.newZone} top={list ? undefined : below(span)} labeled={list} />
        )}
        {!("item" in span) && (
          <DayGap
            agenda={period && guestPlan(period.separatePlans) ? reading : agenda}
            day={day}
            gap={span}
            period={period}
            raised={!!period && !list && showsOpen(opened, period)}
          />
        )}
      </Fragment>
    );
  }
  function listed() {
    const inside = (row: { start: number }, w: SeparatePlansSpan) =>
      row.start >= w.start && row.start < w.end;
    const blocks = [
      ...withoutCard.map(({ name, minute }) => ({
        start: minute,
        content: <ZoneLine key={name + minute} name={name} labeled />,
      })),
      ...rows
        .filter((row) => !periods.some((w) => inside(row, w)))
        .map((row) => ({ start: row.start, content: draw(row) })),
      ...periods.map((w) => ({
        start: w.start,
        content: (
          <SeparatePlansList key={w.separatePlans.id} agenda={agenda} span={w}>
            {rows.filter((row) => inside(row, w)).map(draw)}
          </SeparatePlansList>
        ),
      })),
    ];
    return blocks.sort((a, b) => a.start - b.start).map((block) => block.content);
  }
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- The day's Add button does the same.
    <div
      data-ag-day={day}
      className={`ag-column${dropTarget?.day === day && dropTarget.strip !== "idea" ? " ag-over" : ""}`}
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
      onPointerOver={(event) => aimAt(plansUnder(event))}
      onPointerLeave={() => aimAt(undefined)}
      onClick={(event) => {
        if (pressClosesStops()) {
          endPress();
          return;
        }
        if (canAdd && onFreeTime(event)) addAt(pressedMinute(event));
      }}
      onContextMenu={(event) =>
        onFreeTime(event) && onMenu(event, { kind: "freeTime", day, minute: pressedMinute(event) })
      }
    >
      {!list && from > dayStart && (
        <div className="ag-away" style={{ top: 0, height: ((from - dayStart) / 60) * hourHeight }} />
      )}
      {!list && until < Infinity && (
        <div
          className="ag-away"
          style={{ top: Math.max(0, ((until - dayStart) / 60) * hourHeight), bottom: 0 }}
        />
      )}
      {!list &&
        periods.map((w) => (
          <SeparatePlansCard
            key={w.separatePlans.id}
            agenda={agenda}
            span={w}
            aimed={aimedPlans === w.separatePlans.id}
            topMinute={Math.min(w.start, ...visible.filter((row) => during(row, w)).map((row) => row.start))}
          />
        ))}
      {proposed !== undefined && feedback && (
        <div
          className="ag-proposal"
          ref={proposal}
          data-conflict={feedback.conflict}
          style={list ? undefined : { top: ((proposed - dayStart) / 60) * hourHeight }}
        >
          <div className="ag-drop-line" />
          <div className="ag-feedback" role="status">
            <b>{feedback.range}</b> {feedback.booked && "Booked · "}
            {feedback.status}
          </div>
        </div>
      )}
      {!list &&
        withoutCard.map(({ name, minute }) => (
          <ZoneLine
            key={name + minute}
            name={name}
            top={Math.max(0, ((minute - dayStart) / 60) * hourHeight)}
            labeled
          />
        ))}
      {(list || roomy) && (
        <AddWay agenda={agenda} day={day} top={roomy && ((roomy.start - dayStart) / 60) * hourHeight + 4} />
      )}
      {list ? listed() : rows.map(draw)}
      {!active && nowLine}
      {adding !== undefined && (
        <>
          <span
            className="ag-add-here"
            style={
              {
                anchorName: addAnchor,
                top: list ? undefined : ((adding - dayStart) / 60) * hourHeight,
              } as CSSProperties
            }
          />
          <AddWindow day={day} minute={adding} anchor={addAnchor} onClose={() => addAt(undefined)} />
        </>
      )}
    </div>
  );
});
