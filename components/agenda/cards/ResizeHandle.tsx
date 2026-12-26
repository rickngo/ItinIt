"use client";

import type { CSSProperties } from "react";
import { clockFields, itemTitle, timeMinutes, minuteTime } from "@/lib/model";
import { splitVisits } from "@/lib/planning";
import type { Span, SplitSpan } from "../agendaLayout";
import type { AgendaState } from "../useAgenda";
import { cardsEndingTogether } from "./sharedEnd";

const lastEnd = 47 * 60 + 59;

export function ResizeHandle({
  agenda,
  span,
  edge = "end",
}: {
  agenda: AgendaState;
  span: Span | SplitSpan;
  edge?: "start" | "end";
}) {
  const {
    beginResize,
    from,
    onEdit,
    onEditSplit,
    onResize,
    onResizeSplit,
    onResizeStart,
    timed,
    resizedMinute,
    resizeRef,
    resizedRef,
    setPreview,
    showResize,
    trip,
    resizeTo,
  } = agenda;
  const split = "split" in span;
  const id = split ? span.split.id : span.item.id;
  const title = split ? "separate plans" : itemTitle(span.item);
  const minimumEnd = split
    ? Math.max(
        span.minimumEnd,
        ...trip.visits
          .filter((v) => span.split.paths.some((p) => p.visitIds.includes(v.id)) && !v.attendance?.crossing)
          .map(
            (v) => timeMinutes(clockFields({ ...span.split.time, end: v.time.end }).endTime) - span.offset,
          ),
      )
    : span.start + 1;
  const starts = split
    ? splitVisits(trip, span.split)
        .filter((v) => !v.attendance?.crossing)
        .map((v) => timeMinutes(clockFields(v.time).time))
    : timed.filter(({ item }) => item.parentId === id).map((visit) => visit.start);
  const latestStart = Math.min(span.end - 1, ...starts);
  const limits = edge === "start" ? { min: from * 60, max: latestStart } : { min: minimumEnd, max: lastEnd };
  const grip = { id, edge, start: span.start, end: span.end, ...limits };
  function save(minute: number) {
    if (minute === span[edge]) return;
    if (split) onResizeSplit?.(id, minuteTime(minute + span.offset), edge);
    else if (edge === "start") onResizeStart?.(id, minuteTime(minute));
    else onResize?.(id, minuteTime(minute));
  }
  const { around, inside } = cardsEndingTogether(agenda, span);
  const edit = split ? onEditSplit : onEdit;
  return (
    <button
      className="ag-resize"
      type="button"
      data-edge={edge}
      data-shared={agenda.held !== id && (inside || around > 0)}
      style={{ "--cards-around": around } as CSSProperties}
      aria-label={edge === "start" ? `Change start of ${title}` : `Resize ${title}`}
      onDragStart={(event) => event.preventDefault()}
      onPointerDown={(event) => beginResize(event, grip)}
      onPointerMove={(event) => {
        const minute = resizedMinute(event);
        const current = resizeRef.current;
        if (minute == null || !current || (!current.moved && Math.abs(event.clientY - current.origin) < 3))
          return;
        current.moved = true;
        showResize(current, minute);
      }}
      onPointerUp={(event) => {
        const current = resizeRef.current;
        const minute = resizedMinute(event);
        resizeRef.current = null;
        setPreview(null);
        if (current?.moved && minute != null) {
          resizedRef.current = true;
          save(minute);
        }
      }}
      onPointerCancel={() => {
        resizeRef.current = null;
        setPreview(null);
      }}
      onLostPointerCapture={() => {
        if (resizeRef.current) {
          resizeRef.current = null;
          setPreview(null);
        }
      }}
      onClick={() => {
        if (!resizedRef.current) edit?.(id);
        resizedRef.current = false;
      }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        save(resizeTo(limits, span[edge] + (event.key === "ArrowDown" ? 15 : -15)));
      }}
    >
      <span aria-hidden="true" />
    </button>
  );
}
