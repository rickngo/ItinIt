"use client";

import { type CSSProperties, useEffect, useEffectEvent, useRef } from "react";
import { Pencil } from "lucide-react";
import { OtherPlans } from "./OtherPlans";
import { ResizeHandle } from "./ResizeHandle";
import { CloseSplit, periodLabel, planNames, SplitMark, SplitSwitch } from "./SplitParts";
import { type SplitSpan, splitEdge } from "./agendaLayout";
import { panelCover } from "./agendaViewport";
import type { AgendaState } from "./useAgenda";
import { useLiftScroll } from "./useLiftScroll";
import type { OpenSplit } from "./useSeparatePlans";

/** The narrowest that another plan's cards stay readable. */
const readable = 130;

/** What a switch needs for its names and buttons. */
const switchWidth = 300;

/** Where a switch wider than its day fits. */
function findSwitch(column: HTMLElement): Pick<OpenSplit, "side" | "width" | "back"> {
  const day = column.getBoundingClientRect();
  const { right } = column.closest(".ag-scroll")!.getBoundingClientRect();
  const width = Math.max(0, switchWidth - day.width);
  return { side: "switch", width, back: day.right + width > right };
}

/** Finds room for the other plans beside the day, where they cover nothing of its own. Without any, they switch. */
function findRoom(column: HTMLElement, others: number): Pick<OpenSplit, "side" | "width" | "back"> {
  const box = column.closest<HTMLElement>(".ag-scroll")!;
  const day = column.getBoundingClientRect();
  const view = box.getBoundingClientRect();
  const gutter = box.querySelector<HTMLElement>(".ag-gutter")?.offsetWidth ?? 0;
  const right = view.left + box.clientWidth - panelCover(box) - day.right;
  const left = day.left - view.left - gutter;
  const wanted = others * Math.max(readable, Math.min(240, day.width - splitEdge));
  if (right >= wanted) return { side: "right", width: wanted };
  if (left >= wanted) return { side: "left", width: wanted };
  const most = Math.max(left, right);
  if (most >= others * readable) return { side: right >= left ? "right" : "left", width: most };
  if (day.width >= (others + 1) * readable - splitEdge) return { side: "over", width: 0 };
  return findSwitch(column);
}

/** Separate plans on the grid: a card around one plan, which opens to show the others. */
export function SplitCard({ agenda, span }: { agenda: AgendaState; span: SplitSpan }) {
  const { from, hourHeight, isOpen, onEditSplit, onPublicGroup, onResizeSplit, opened, openSplit } = agenda;
  const { overview, pick, preview, readOnly, selecting, settings, shownPath, showPath } = agenda;
  const { split, start, day, last } = span;
  const card = useRef<HTMLDivElement>(null);
  const edge = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLDivElement>(null);
  const open = isOpen(span);
  const end = preview?.id === split.id && last ? preview.end : span.end;
  const height = ((end - start) / 60) * hourHeight - 4;
  const names = overview ? "Everyone" : planNames(agenda, shownPath(split));
  const period = periodLabel(agenda, span);
  const label = `Separate plans for ${names} · ${period}`;
  const canEdit = !readOnly && !!onEditSplit;
  useLiftScroll(header, edge, open);

  function close(focus: boolean) {
    openSplit(undefined);
    // Another plan never stays on screen unannounced.
    if (!onPublicGroup) showPath(split);
    if (focus) edge.current?.focus({ preventScroll: true });
  }
  const onClose = useEffectEvent(close);
  useEffect(() => {
    if (!open) return;
    function outside(event: MouseEvent) {
      const { left, right, top, bottom } = card.current!.getBoundingClientRect();
      const { clientX: x, clientY: y } = event;
      if (card.current!.contains(event.target as Node)) return;
      // The plan's own visits lie on the card, not in it.
      const onCard =
        (event.target as Element).closest(".ag-scroll") && x >= left && x <= right && y >= top && y <= bottom;
      if (!onCard) onClose(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      onClose(true);
    }
    const resized = () => onClose(false);
    document.addEventListener("click", outside, true);
    document.addEventListener("dragstart", resized);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", resized);
    return () => {
      document.removeEventListener("click", outside, true);
      document.removeEventListener("dragstart", resized);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", resized);
    };
  }, [open]);

  function toggle() {
    if (open) return close(true);
    const column = card.current!.closest<HTMLElement>(".ag-column")!;
    const place =
      settings.phone || onPublicGroup ? findSwitch(column) : findRoom(column, split.paths.length - 1);
    openSplit({ id: split.id, day, ...place });
  }

  const mark = <SplitMark agenda={agenda} span={span} room={Math.floor((height - 24) / 21)} />;
  const side = open ? opened!.side : undefined;
  return (
    <div
      ref={card}
      className="ag-split"
      data-ag-entry={split.id}
      data-minute={start}
      data-side={side}
      data-back={open && opened!.back}
      style={
        {
          top: (start / 60 - from) * hourHeight + 2,
          height,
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
          data-hint={open ? undefined : names}
          aria-expanded={selecting ? undefined : open}
          {...pick(split.id)}
          onClick={toggle}
        >
          {mark}
        </button>
      )}
      {open && (
        <div className="ag-split-header" ref={header}>
          {side === "switch" ? (
            <SplitSwitch agenda={agenda} span={span} />
          ) : canEdit ? (
            <button type="button" aria-label="Edit separate plans" onClick={() => onEditSplit!(split.id)}>
              <span data-name>{names}</span>
              <small>{period}</small>
            </button>
          ) : (
            <div>
              <span data-name>{names}</span>
              <small>{period}</small>
            </div>
          )}
          {side === "switch" && canEdit && (
            <button
              type="button"
              className="tool"
              aria-label="Edit separate plans"
              data-hint="Edit separate plans"
              onClick={() => onEditSplit!(split.id)}
            >
              <Pencil size={16} />
            </button>
          )}
          {side === "switch" && <CloseSplit onClose={() => close(true)} />}
        </div>
      )}
      {open && side !== "switch" && <OtherPlans agenda={agenda} span={span} onClose={() => close(true)} />}
      {last && !open && !selecting && !readOnly && onResizeSplit && (
        <ResizeHandle agenda={agenda} span={span} />
      )}
    </div>
  );
}
