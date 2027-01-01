"use client";

import type { CSSProperties } from "react";
import { clockFields, itemTitle, parentOf, timeMinutes, minuteTime } from "@/lib/model";
import { visitsInSeparatePlans } from "@/lib/planning";
import { type Span, type SeparatePlansSpan, visitsInside } from "../agendaLayout";
import type { AgendaState } from "../useAgenda";
import { cardsEndingTogether } from "./sharedEnd";

const lastEnd = 47 * 60 + 59;

function resizeLimits(
  { dayStart, timed, trip }: AgendaState,
  span: Span | SeparatePlansSpan,
  edge: "start" | "end",
) {
  const separatePlans = "separatePlans" in span;
  const shift = separatePlans ? 0 : (span.shift ?? 0);
  const minimumEnd = separatePlans
    ? Math.max(
        span.minimumEnd,
        ...trip.visits
          .filter((v) => span.separatePlans.paths.some((p) => p.id === v.pathId) && !v.attendance?.crossing)
          .map(
            (v) =>
              timeMinutes(clockFields({ ...span.separatePlans.time, end: v.time.end }).endTime) - span.offset,
          ),
      )
    : Math.max(span.start + 1, ...visitsInside(span, timed).map((visit) => visit.end));
  const starts = separatePlans
    ? visitsInSeparatePlans(trip, span.separatePlans)
        .filter((v) => !v.attendance?.crossing)
        .map((v) => timeMinutes(clockFields(v.time).time) - span.offset)
    : timed.filter(({ item }) => parentOf(item) === span.item.id).map((visit) => visit.start);
  const latestStart = Math.min(span.end - 1, ...starts);
  const minStart = separatePlans
    ? Math.max(Math.min(dayStart, span.start), -span.offset)
    : shift > 0
      ? shift
      : Math.min(dayStart, span.start);
  return edge === "start" ? { min: minStart, max: latestStart } : { min: minimumEnd, max: lastEnd };
}

export function ResizeHandle({
  agenda,
  span,
  edge = "end",
}: {
  agenda: AgendaState;
  span: Span | SeparatePlansSpan;
  edge?: "start" | "end";
}) {
  const {
    beginResize,
    onEdit,
    onEditSeparatePlans,
    onResize,
    onResizeSeparatePlans,
    onResizeStart,
    resizedMinute,
    resizeRef,
    resizedRef,
    setPreview,
    showResize,
    resizeTo,
  } = agenda;
  const separatePlans = "separatePlans" in span;
  const id = separatePlans ? span.separatePlans.id : span.item.id;
  const title = separatePlans ? "separate plans" : itemTitle(span.item);
  const shift = separatePlans ? 0 : (span.shift ?? 0);
  const limits = resizeLimits(agenda, span, edge);
  const grip = { id, edge, start: span.start, end: span.end, ...limits };
  function save(minute: number) {
    if (minute === span[edge]) return;
    if (separatePlans) onResizeSeparatePlans?.(span.separatePlans.id, minuteTime(minute + span.offset), edge);
    else if (edge === "start") onResizeStart?.(span.item.id, minuteTime(minute - shift));
    else onResize?.(span.item.id, minuteTime(minute - shift));
  }
  const { around, inside } = cardsEndingTogether(agenda, span);
  const edit = () => (separatePlans ? onEditSeparatePlans?.(span.separatePlans.id) : onEdit?.(span.item.id));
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
        if (!resizedRef.current) edit();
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
