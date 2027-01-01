"use client";

import { type CSSProperties, useRef } from "react";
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
import { type SeparatePlansSpan, separatePlansEdge } from "../agendaLayout";
import { gutterWidth, panelCover } from "../scrolling/agendaViewport";
import type { AgendaState } from "../useAgenda";
import { useLiftScroll } from "../dragging/useLiftScroll";
import { type OpenSeparatePlans, showsOpen } from "./useSeparatePlans";
import { useEscape, useListener } from "../../ui/hooks/useListener";
import { readTextScale } from "../../ui/hooks/useTextScale";
import { sure } from "@/lib/sure";

const planWidth = (words: number) => words * readTextScale() + separatePlansEdge;

function findRoom(column: HTMLElement, others: number): Pick<OpenSeparatePlans, "side" | "width"> {
  const box = sure(column.closest<HTMLElement>(".ag-scroll"));
  const day = column.getBoundingClientRect();
  const view = box.getBoundingClientRect();
  const gutter = gutterWidth(box);
  const right = view.left + box.clientWidth - panelCover(box) - day.right;
  const left = day.left - view.left - gutter;
  const narrowestPlan = planWidth(130);
  const wanted = others * Math.max(narrowestPlan, Math.min(planWidth(240), day.width));
  if (right >= wanted) return { side: "right", width: wanted };
  if (left >= wanted) return { side: "left", width: wanted };
  const most = Math.max(left, right);
  if (most >= others * narrowestPlan) return { side: right >= left ? "right" : "left", width: most };
  if (day.width >= (others + 1) * narrowestPlan) return { side: "over", width: 0 };
  return { side: "switch", width: 0 };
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
  const {
    dayStart,
    hourHeight,
    onEditSeparatePlans,
    onMenu,
    onPublicGroup,
    onResizeSeparatePlans,
    opened,
    openSeparatePlans,
  } = agenda;
  const { canResize, dragProps, held, lifted } = agenda;
  const { overview, pick, readOnly, selecting, settings, shownPath, showPath } = agenda;
  const { separatePlans, start, day, last } = span;
  const card = useRef<HTMLDivElement>(null);
  const edge = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLDivElement>(null);
  const shown = showsOpen(opened, span) ? opened : undefined;
  const open = !!shown;
  const { start: top, end } = shownHours(agenda, span);
  const height = ((end - top) / 60) * hourHeight;
  const drag = span.first ? dragProps(separatePlans) : {};
  const resizes = canResize && !!onResizeSeparatePlans;
  const names = overview ? "Everyone" : planNames(agenda, shownPath(separatePlans));
  const period = periodLabel(agenda, span);
  const label = `Separate plans for ${names} · ${period}`;
  const canEdit = !readOnly && !!onEditSeparatePlans;
  useLiftScroll(header, edge, open);

  function close(focus: boolean) {
    openSeparatePlans(undefined);
    if (!onPublicGroup) showPath(separatePlans);
    if (focus) edge.current?.focus({ preventScroll: true });
  }
  useEscape(() => close(true), open);
  useListener("document", "dragstart", () => close(false), { active: open });
  useListener("window", "resize", () => close(false), { active: open });
  useListener(
    "document",
    "click",
    ({ target, clientX: x, clientY: y }) => {
      if (sure(card.current).contains(target as Node)) return;
      const { left, right, top, bottom } = sure(card.current).getBoundingClientRect();
      const onCard =
        (target as Element).closest(".ag-scroll") && x >= left && x <= right && y >= top && y <= bottom;
      if (!onCard) close(false);
    },
    { active: open, capture: true },
  );

  function toggle() {
    if (open) return close(true);
    const column = sure(sure(card.current).closest<HTMLElement>(".ag-column"));
    const place =
      settings.phone || onPublicGroup
        ? ({ side: "switch", width: 0 } as const)
        : findRoom(column, separatePlans.paths.length - 1);
    openSeparatePlans({ id: separatePlans.id, day, ...place });
  }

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
          {...pick(separatePlans.id)}
          onClick={toggle}
        >
          {mark}
        </button>
      )}
      {open && (
        <div className="ag-separate-plans-top" ref={header}>
          <div className="ag-separate-plans-header">
            {side === "switch" ? (
              <SeparatePlansSwitch
                agenda={agenda}
                span={span}
                onEdit={canEdit ? () => sure(onEditSeparatePlans)(separatePlans.id) : undefined}
                onClose={() => close(true)}
              />
            ) : canEdit ? (
              <button
                type="button"
                aria-label="Edit separate plans"
                data-hint="Edit separate plans"
                onClick={() => sure(onEditSeparatePlans)(separatePlans.id)}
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
      {resizes && held === separatePlans.id && span.first && (
        <ResizeHandle agenda={agenda} span={span} edge="start" />
      )}
      {resizes && last && <ResizeHandle agenda={agenda} span={span} />}
    </div>
  );
}
