"use client";

import { type CSSProperties, useRef } from "react";
import { OtherPlans } from "./OtherPlans";
import { ResizeHandle } from "../cards/ResizeHandle";
import { CloseSplit, periodLabel, planNames, SplitMark } from "./SplitParts";
import { SplitSwitch } from "./SplitSwitch";
import { type SplitSpan, splitEdge } from "../agendaLayout";
import { panelCover } from "../scrolling/agendaViewport";
import type { AgendaState } from "../useAgenda";
import { useLiftScroll } from "../dragging/useLiftScroll";
import type { OpenSplit } from "./useSeparatePlans";
import { useEscape, useListener } from "../../ui/hooks/useListener";

const narrowestPlan = 130 + splitEdge;

function findRoom(column: HTMLElement, others: number): Pick<OpenSplit, "side" | "width"> {
  const box = column.closest<HTMLElement>(".ag-scroll")!;
  const day = column.getBoundingClientRect();
  const view = box.getBoundingClientRect();
  const gutter = box.querySelector<HTMLElement>(".ag-gutter")?.offsetWidth ?? 0;
  const right = view.left + box.clientWidth - panelCover(box) - day.right;
  const left = day.left - view.left - gutter;
  const wanted = others * Math.max(narrowestPlan, Math.min(240 + splitEdge, day.width));
  if (right >= wanted) return { side: "right", width: wanted };
  if (left >= wanted) return { side: "left", width: wanted };
  const most = Math.max(left, right);
  if (most >= others * narrowestPlan) return { side: right >= left ? "right" : "left", width: most };
  if (day.width >= (others + 1) * narrowestPlan) return { side: "over", width: 0 };
  return { side: "switch", width: 0 };
}

export function SplitCard({
  agenda,
  span,
  topMinute,
  covered,
}: {
  agenda: AgendaState;
  span: SplitSpan;
  topMinute: number;
  covered: boolean;
}) {
  const { from, hourHeight, isOpen, onEditSplit, onPublicGroup, onResizeSplit, opened, openSplit } = agenda;
  const { canResize, dragProps, held, lifted } = agenda;
  const { overview, pick, preview, readOnly, selecting, settings, shownPath, showPath } = agenda;
  const { split, start, day, last } = span;
  const card = useRef<HTMLDivElement>(null);
  const edge = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLDivElement>(null);
  const open = isOpen(span);
  const end = preview?.id === split.id && last ? preview.end : span.end;
  const top = preview?.id === split.id && !span.offset ? (preview.start ?? start) : start;
  const height = ((end - top) / 60) * hourHeight - 4;
  const drag = span.offset ? {} : dragProps(split);
  const resizes = canResize && !!onResizeSplit;
  const names = overview ? "Everyone" : planNames(agenda, shownPath(split));
  const period = periodLabel(agenda, span);
  const label = `Separate plans for ${names} · ${period}`;
  const canEdit = !readOnly && !!onEditSplit;
  useLiftScroll(header, edge, open);

  function close(focus: boolean) {
    openSplit(undefined);
    if (!onPublicGroup) showPath(split);
    if (focus) edge.current?.focus({ preventScroll: true });
  }
  useEscape(() => close(true), open);
  useListener("document", "dragstart", () => close(false), { active: open });
  useListener("window", "resize", () => close(false), { active: open });
  useListener(
    "document",
    "click",
    ({ target, clientX: x, clientY: y }) => {
      if (card.current!.contains(target as Node)) return;
      const { left, right, top, bottom } = card.current!.getBoundingClientRect();
      const onCard =
        (target as Element).closest(".ag-scroll") && x >= left && x <= right && y >= top && y <= bottom;
      if (!onCard) close(false);
    },
    { active: open, capture: true },
  );

  function toggle() {
    if (open) return close(true);
    const column = card.current!.closest<HTMLElement>(".ag-column")!;
    const place =
      settings.phone || onPublicGroup
        ? ({ side: "switch", width: 0 } as const)
        : findRoom(column, split.paths.length - 1);
    openSplit({ id: split.id, day, ...place });
  }

  const initialsThatFit = Math.floor((height - 24) / 21);
  const mark = <SplitMark agenda={agenda} span={span} initialsThatFit={initialsThatFit} />;
  const side = open ? opened!.side : undefined;
  return (
    <div
      ref={card}
      className="ag-split"
      data-ag-entry={split.id}
      data-minute={start}
      data-side={side}
      data-held={held === split.id}
      data-lifted={lifted === split.id}
      data-covered={covered}
      style={
        {
          top: (top / 60 - from) * hourHeight + 2,
          height,
          "--rise": ((start - topMinute) / 60) * hourHeight + "px",
          "--share": 100 / split.paths.length + "%",
          "--others": (open ? opened!.width : 0) + "px",
        } as CSSProperties
      }
    >
      <div className="ag-split-frame" aria-hidden="true" />
      {overview ? (
        <div className="ag-split-edge" data-hint="Separate plans">
          {mark}
        </div>
      ) : (
        <button
          ref={edge}
          type="button"
          className="ag-split-edge"
          aria-label={label}
          data-hint={names}
          aria-expanded={selecting ? undefined : open}
          {...drag}
          {...pick(split.id)}
          onClick={toggle}
        >
          {mark}
        </button>
      )}
      {open && (
        <div className="ag-split-header" ref={header}>
          {side === "switch" ? (
            <SplitSwitch
              agenda={agenda}
              span={span}
              onEdit={canEdit ? () => onEditSplit!(split.id) : undefined}
              onClose={() => close(true)}
            />
          ) : canEdit ? (
            <button
              type="button"
              aria-label="Edit separate plans"
              data-hint="Edit separate plans"
              onClick={() => onEditSplit!(split.id)}
            >
              {period}
            </button>
          ) : (
            <div>{period}</div>
          )}
          {side === "left" && <CloseSplit onClose={() => close(true)} />}
        </div>
      )}
      {open && side !== "switch" && (
        <OtherPlans agenda={agenda} span={span} topMinute={topMinute} initialsThatFit={initialsThatFit}>
          {side !== "left" && <CloseSplit onClose={() => close(true)} />}
        </OtherPlans>
      )}
      {resizes && held === split.id && !span.offset && (
        <ResizeHandle agenda={agenda} span={span} edge="start" />
      )}
      {resizes && last && <ResizeHandle agenda={agenda} span={span} />}
    </div>
  );
}
