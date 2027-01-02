"use client";

import { type CSSProperties, useRef } from "react";
import { crossesZones } from "@/lib/model";
import { OtherPlans } from "./OtherPlans";
import { ResizeHandle } from "../cards/ResizeHandle";
import {
  CloseSeparatePlans,
  periodLabel,
  planNames,
  shownHours,
  SeparatePlansMark,
} from "./SeparatePlansParts";
import { SeparatePlansSwitch } from "./SeparatePlansSwitch";
import type { SeparatePlansSpan } from "../agendaLayout";
import type { AgendaState } from "../useAgenda";
import { useLiftScroll } from "../dragging/useLiftScroll";
import { useOpenCard } from "./useOpenCard";
import { picking } from "../pickItem";

function ResizeHandles({ agenda, span }: { agenda: AgendaState; span: SeparatePlansSpan }) {
  if (!agenda.canResize || !agenda.onResizeSeparatePlans || crossesZones(span.separatePlans.time))
    return null;
  return (
    <>
      {agenda.held === span.separatePlans.id && span.first && (
        <ResizeHandle agenda={agenda} span={span} edge="start" />
      )}
      {span.last && <ResizeHandle agenda={agenda} span={span} />}
    </>
  );
}

export function SeparatePlansCard({
  agenda,
  span,
  aimed,
  topMinute,
}: {
  agenda: AgendaState;
  span: SeparatePlansSpan;
  aimed: boolean;
  topMinute: number;
}) {
  const { dayStart, hourHeight, onEditSeparatePlans, onMenu } = agenda;
  const { dragProps, held, lifted } = agenda;
  const { overview, readOnly, selecting, shownPath } = agenda;
  const { separatePlans, start } = span;
  const card = useRef<HTMLDivElement>(null);
  const edge = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLDivElement>(null);
  const { shown, close, toggle } = useOpenCard(agenda, span, card, edge);
  const open = !!shown;
  const { start: top, end } = shownHours(agenda, span);
  const height = ((end - top) / 60) * hourHeight;
  const drag = span.first ? dragProps(separatePlans) : {};
  const names = overview ? "Everyone" : planNames(agenda, shownPath(separatePlans));
  const period = periodLabel(agenda, span);
  const label = `Separate plans for ${names} · ${period}`;
  const edit = readOnly || !onEditSeparatePlans ? undefined : () => onEditSeparatePlans(separatePlans.id);
  useLiftScroll(header, edge, open);

  const initialsThatFit = Math.floor((height - 24) / 21);
  const mark = <SeparatePlansMark agenda={agenda} span={span} initialsThatFit={initialsThatFit} />;
  const { side, width = 0 } = shown ?? {};
  return (
    <div
      ref={card}
      className="ag-separate-plans"
      data-ag-item={separatePlans.id}
      onContextMenu={(event) => onMenu(event, { kind: "separatePlans", id: separatePlans.id })}
      data-minute={start}
      data-side={side}
      data-aimed={aimed}
      data-held={held === separatePlans.id}
      data-lifted={lifted === separatePlans.id}
      style={
        {
          top: ((top - dayStart) / 60) * hourHeight,
          height,
          "--rise": ((start - topMinute) / 60) * hourHeight + "px",
          "--share": 100 / separatePlans.paths.length + "%",
          "--others": width + "px",
        } as CSSProperties
      }
    >
      <div className="ag-separate-plans-frame" aria-hidden="true" />
      {overview ? (
        <div className="ag-separate-plans-edge" data-hint="Separate plans">
          {mark}
        </div>
      ) : (
        <button
          ref={edge}
          type="button"
          className="ag-separate-plans-edge"
          aria-label={label}
          data-hint={names}
          aria-expanded={selecting ? undefined : open}
          {...drag}
          {...picking(agenda, separatePlans.id)}
          onClick={toggle}
        >
          {mark}
        </button>
      )}
      {open && (
        <div className="ag-separate-plans-top" ref={header}>
          <div className="ag-separate-plans-header">
            {side === "switch" ? (
              <SeparatePlansSwitch agenda={agenda} span={span} onEdit={edit} onClose={() => close(true)} />
            ) : edit ? (
              <button
                type="button"
                aria-label="Edit separate plans"
                data-hint="Edit separate plans"
                onClick={edit}
              >
                {period}
              </button>
            ) : (
              <div>{period}</div>
            )}
            {side === "left" && <CloseSeparatePlans onClose={() => close(true)} />}
          </div>
        </div>
      )}
      {open && side !== "switch" && (
        <OtherPlans agenda={agenda} span={span} topMinute={topMinute} initialsThatFit={initialsThatFit}>
          {side !== "left" && <CloseSeparatePlans onClose={() => close(true)} />}
        </OtherPlans>
      )}
      <ResizeHandles agenda={agenda} span={span} />
    </div>
  );
}
