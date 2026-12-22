"use client";

import { clockFields, itemTitle, timeMinutes } from "@/lib/model";
import { minuteTime } from "./agendaLayout";
import type { Span, SplitSpan } from "./agendaLayout";
import type { AgendaState } from "./useAgenda";

/** The lower edge of a plan, for changing when it ends. */
export function ResizeHandle({ agenda, span }: { agenda: AgendaState; span: Span | SplitSpan }) {
  const {
    beginResize,
    onEdit,
    onEditSplit,
    onResize,
    onResizeSplit,
    resizeEnd,
    resizeRef,
    resizedRef,
    setPreview,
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
  const offset = split ? span.offset : 0;
  const save = (id: string, end: string) =>
    split ? onResizeSplit?.(id, minuteTime(timeMinutes(end) + offset)) : onResize?.(id, end);
  const edit = split ? onEditSplit : onEdit;
  return (
    <button
      className="ag-resize"
      type="button"
      aria-label={`Resize ${title}`}
      onDragStart={(event) => event.preventDefault()}
      onPointerDown={(event) => beginResize(event, id, span.end, minimumEnd)}
      onPointerMove={(event) => {
        const end = resizeEnd(event);
        const current = resizeRef.current;
        if (end == null || !current || (!current.moved && Math.abs(event.clientY - current.origin) < 3))
          return;
        current.moved = true;
        setPreview({ id: current.id, end });
      }}
      onPointerUp={(event) => {
        const current = resizeRef.current;
        const end = resizeEnd(event);
        resizeRef.current = null;
        setPreview(null);
        if (current?.moved && end != null) {
          resizedRef.current = true;
          if (end !== current.end) save?.(id, minuteTime(end));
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
        const end = resizeTo(minimumEnd, span.end + (event.key === "ArrowDown" ? 15 : -15));
        if (end !== span.end) save?.(id, minuteTime(end));
      }}
    >
      <span aria-hidden="true" />
    </button>
  );
}
