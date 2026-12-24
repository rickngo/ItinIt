import { type DragEvent, useEffect, useRef, useState } from "react";
import { addDays, daysBetween, type AgendaItem, timeMinutes } from "@/lib/model";
import {
  ACTIVITY_DRAG_TYPE,
  DRAFT_DRAG_TYPE,
  draggedActivity,
  dragGrabOffset,
  ENTRY_DRAG_TYPE,
  JOURNEY_DRAG_TYPE,
  QUICK_ITEM,
  type DraftKind,
  getActivityGrabOffset,
} from "./agendaDrag";
import { useTouchOnly } from "../ui/useMedia";
import { minuteTime } from "./agendaLayout";
import type { AgendaPlan } from "./useAgendaPlan";
import type { AgendaResize } from "./useAgendaResize";
import { useEdgeScroll } from "./useEdgeScroll";

export type DropTarget = {
  day: string;
  minute?: number;
  parentId?: string;
  sourceId?: string;
  strip?: "stay" | "idea";
};

/** Dragging plans, saved activities and new drafts onto the calendar. */
export function useAgendaDrag(plan: AgendaPlan, { preview, resizeRef }: AgendaResize) {
  const {
    canMove,
    from,
    hourHeight,
    items,
    list,
    onAddDraft,
    onMove,
    onQuick,
    planningStart,
    readOnly,
    selecting,
    trip,
    until,
  } = plan;
  const touchOnly = useTouchOnly();
  const { scrollWhileDragging, stopEdgeScroll } = useEdgeScroll(canMove);
  const dragEntryRef = useRef<{
    item: AgendaItem;
    night?: string;
    grabOffset: number;
  } | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const aimed = useRef<DropTarget | null>(null);

  useEffect(() => {
    function clearDropTarget() {
      stopEdgeScroll();
      setDropTarget(null);
    }
    window.addEventListener("dragend", clearDropTarget);
    window.addEventListener("drop", clearDropTarget, true);
    return () => {
      stopEdgeScroll();
      window.removeEventListener("dragend", clearDropTarget);
      window.removeEventListener("drop", clearDropTarget, true);
    };
  }, [stopEdgeScroll]);

  function dragProps(item: AgendaItem, night?: string) {
    return {
      // A touch screen lifts plans by holding them instead.
      draggable: canMove && !preview && !touchOnly,
      onDragStart: (event: DragEvent) => {
        if (!canMove || resizeRef.current) {
          event.preventDefault();
          return;
        }
        event.stopPropagation();
        dragEntryRef.current = {
          item,
          night,
          grabOffset: dragGrabOffset(event),
        };
        event.dataTransfer.setData(ENTRY_DRAG_TYPE, item.id);
        event.dataTransfer.setData("text/plain", item.id);
        event.dataTransfer.effectAllowed = "move";
      },
      onDragEnd: () => {
        dragEntryRef.current = null;
        setDropTarget(null);
      },
    };
  }

  /** Shows where the dragged plan would land. */
  function aim(target: DropTarget | null) {
    aimed.current = target;
    setDropTarget((previous) =>
      previous &&
      target &&
      previous.day === target.day &&
      previous.minute === target.minute &&
      previous.parentId === target.parentId &&
      previous.strip === target.strip
        ? previous
        : target,
    );
  }

  const isHotel = (id?: string) => trip.activities.some((a) => a.id === id && a.kind === "hotel");

  /** Whether a plan, or a saved activity that is no plan yet, may go there. */
  function canLand(target: DropTarget, source?: AgendaItem, hotel = source?.kind === "stay") {
    if (!canMove || readOnly || target.day < trip.startDate || target.day > trip.endDate) return false;
    if (source?.kind === "visit" && source.departure && (target.strip || target.parentId)) return false;
    if (source?.kind === "visit" && source.holds && (target.strip || target.parentId)) return false;
    return hotel ? !target.parentId && target.strip !== "idea" : target.strip !== "stay";
  }

  /** Whether transport or separate plans may start there. */
  function canStart(target: DropTarget) {
    return (
      !selecting &&
      !readOnly &&
      target.day >= trip.startDate &&
      target.day <= trip.endDate &&
      Boolean(onAddDraft && target.minute !== undefined && !target.strip && !target.parentId)
    );
  }

  function start(draft: DraftKind, target: DropTarget, journeyId?: string) {
    if (target.minute === undefined || !onAddDraft) return false;
    onAddDraft(draft, target.day, minuteTime(target.minute), journeyId);
    return true;
  }

  function draggingStay() {
    const source = dragEntryRef.current?.item;
    return source ? source.kind === "stay" : isHotel(draggedActivity());
  }

  function acceptsDrop(event: DragEvent, target: DropTarget) {
    const { types } = event.dataTransfer;
    if (types.includes(DRAFT_DRAG_TYPE)) return canStart(target);
    return (
      (types.includes(ACTIVITY_DRAG_TYPE) || types.includes(ENTRY_DRAG_TYPE)) &&
      canLand(target, dragEntryRef.current?.item, draggingStay())
    );
  }

  function allowDrop(event: DragEvent, target: DropTarget) {
    const types = event.dataTransfer.types;
    if (!acceptsDrop(event, target)) {
      if (target.strip && types.includes(DRAFT_DRAG_TYPE)) aim(null);
      return false;
    }
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = types.includes(ENTRY_DRAG_TYPE) ? "move" : "copy";
    target.sourceId = dragEntryRef.current?.item.id ?? draggedActivity();
    // Dropping a hotel anywhere on the day targets the overnight row.
    if (draggingStay()) {
      target.strip = "stay";
      target.minute = undefined;
    }
    aim(target);
    return true;
  }

  function drop(event: DragEvent, target: DropTarget) {
    if (!acceptsDrop(event, target)) return false;
    event.preventDefault();
    event.stopPropagation();
    aim(null);
    const draft = event.dataTransfer.getData(DRAFT_DRAG_TYPE);
    if (draft === "split" || draft === "transport")
      return start(draft, target, event.dataTransfer.getData(JOURNEY_DRAG_TYPE));
    const id = event.dataTransfer.getData(ACTIVITY_DRAG_TYPE) || event.dataTransfer.getData(ENTRY_DRAG_TYPE);
    if (!id) return false;
    const night = dragEntryRef.current?.night;
    dragEntryRef.current = null;
    return place(id, target, night);
  }

  /** Moves a plan, or plans a saved activity, there. `night` is the one a stay was picked up by. */
  function place(id: string, target: DropTarget, night?: string) {
    const entry = items.find((item) => item.id === id);
    const isStay = entry ? entry.kind === "stay" : isHotel(id);
    if (
      (target.strip === "stay" && !isStay) ||
      (target.strip === "idea" && isStay) ||
      (target.parentId && isStay)
    )
      return false;
    const day =
      isStay && night && entry?.date ? addDays(target.day, -daysBetween(entry.date, night)) : target.day;
    const minute =
      target.strip === "idea" || isStay
        ? undefined
        : (target.minute ?? (entry?.time ? timeMinutes(entry.time) : undefined));
    const time = minute === undefined ? undefined : minuteTime(minute);
    if (id === QUICK_ITEM) onQuick?.(day, time, undefined, target.parentId);
    else onMove?.(id, day, time, target.parentId, "drag");
    return true;
  }

  function timeAtY(element: Element, clientY: number) {
    const elapsed = Math.floor(((clientY - element.getBoundingClientRect().top) / hourHeight) * 4) * 15;
    return Math.max(from * 60, Math.min(until * 60 - 15, elapsed + from * 60));
  }

  function timeAtDrag(event: DragEvent, column: Element) {
    if (list) {
      const line = (event.target as Element).closest<HTMLElement>("[data-minute]");
      return line ? Number(line.dataset.minute) : planningStart;
    }
    const grabOffset = event.dataTransfer.types.includes(ACTIVITY_DRAG_TYPE)
      ? getActivityGrabOffset()
      : (dragEntryRef.current?.grabOffset ?? 0);
    return timeAtY(column, event.clientY - grabOffset);
  }

  return {
    dropTarget,
    aim,
    landing: () => aimed.current,
    isHotel,
    canLand,
    canStart,
    place,
    start,
    scrollWhileDragging,
    stopEdgeScroll,
    dragProps,
    allowDrop,
    drop,
    timeAtY,
    timeAtDrag,
  };
}
export type AgendaDrag = ReturnType<typeof useAgendaDrag>;
