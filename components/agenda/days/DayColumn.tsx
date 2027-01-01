"use client";

import { type PointerEvent, useState } from "react";
import { readTextScale } from "../../ui/hooks/useTextScale";
import { dayGaps, during } from "../agendaLayout";
import { SeparatePlansCard } from "../separatePlans/SeparatePlansCard";
import type { AgendaState } from "../useAgenda";
import type { AgendaPlan } from "../useAgendaPlan";
import { AddWay } from "./AddWay";
import { dayMemo } from "./dayMemo";
import { DayRows, linesWithoutCard } from "./DayRows";
import { DropLine } from "./DropLine";
import { useAddHere } from "./useAddHere";
import { ZoneLine } from "./ZoneLine";

const wordsAndLine = 24;
const wayHeight = 40;

function plansUnder({ target, pointerType }: PointerEvent) {
  const gap =
    pointerType !== "touch" && (target as Element).closest<HTMLElement>(".ag-gap[data-separate-plans]");
  return gap && gap.clientHeight >= wordsAndLine * readTextScale() ? gap.dataset.separatePlans : undefined;
}

function shownGaps({ planningEnd, planningStart }: AgendaState, layout: AgendaPlan["dayAgenda"][number]) {
  const { from = 0, until = Infinity, visible, windows } = layout;
  return dayGaps(visible, Math.max(planningStart, from), Math.min(planningEnd, until), windows);
}

export const DayColumn = dayMemo(function DayColumn({
  agenda,
  layout,
}: {
  agenda: AgendaState;
  layout: AgendaPlan["dayAgenda"][number];
}) {
  const { allowDrop, dayStart, drop, dropTarget, hourHeight, list, notePress, textScale, timeAtDrag } =
    agenda;
  const { day, from = 0, until = Infinity, visible, windows: periods } = layout;
  const [aimedPlans, aimAt] = useState<string>();
  const { addWindow, openMenu, press } = useAddHere(agenda, day, from);
  const gaps = shownGaps(agenda, layout);
  const roomy = list
    ? undefined
    : gaps.find(
        (gap) =>
          ((gap.end - gap.start) / 60) * hourHeight >= wayHeight * textScale &&
          !periods.some((w) => during(gap, w)),
      );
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
      onClick={press}
      onContextMenu={openMenu}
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
      <DropLine agenda={agenda} layout={layout} />
      {!list &&
        linesWithoutCard(agenda, day).map(({ name, minute }) => (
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
      <DayRows agenda={agenda} layout={layout} gaps={gaps} />
      {addWindow}
    </div>
  );
});
