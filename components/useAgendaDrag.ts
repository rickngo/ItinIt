import type { DragEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { addDays, daysBetween, timeMinutes } from "@/lib/model";
import type { Item } from "@/lib/model";
import {
  ACTIVITY_DRAG_TYPE,
  DRAFT_DRAG_TYPE,
  ENTRY_DRAG_TYPE,
  dragGrabOffset,
  draggedActivity,
  getActivityGrabOffset,
} from "./agendaDrag";
import { minuteTime } from "./agendaLayout";
import type { AgendaPlan } from "./useAgendaPlan";
import type { AgendaResize } from "./useAgendaResize";
import { useEdgeScroll } from "./useEdgeScroll";

export type DropTarget = {
  day: string;
  minute?: number;
  blockId?: string;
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
    planningStart,
    readOnly,
    selecting,
    trip,
    until,
  } = plan;
  const { scrollWhileDragging, stopEdgeScroll } = useEdgeScroll(canMove);
  const dragEntryRef = useRef<{
    item: Item;
    night?: string;
    grabOffset: number;
  } | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);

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

  function dragProps(item: Item, night?: string) {
    return {
      draggable: canMove && !preview,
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

  function draggingStay() {
    const source = dragEntryRef.current?.item;
    return source
      ? source.kind === "stay"
      : trip.activities.some((a) => a.id === draggedActivity() && a.kind === "hotel");
  }

  function acceptsDrop(event: DragEvent, target: DropTarget) {
    if (selecting || readOnly || target.day < trip.startDate || target.day > trip.endDate) return false;
    if (event.dataTransfer.types.includes(DRAFT_DRAG_TYPE)) {
      return Boolean(onAddDraft && target.minute !== undefined && !target.strip && !target.blockId);
    }
    const source = dragEntryRef.current?.item;
    if (source?.departure && (target.strip || target.blockId)) return false;
    if (draggingStay()) return canMove && !target.blockId && target.strip !== "idea";
    if (target.strip === "stay") return false;
    return (
      canMove &&
      (event.dataTransfer.types.includes(ACTIVITY_DRAG_TYPE) ||
        event.dataTransfer.types.includes(ENTRY_DRAG_TYPE)) &&
      !(target.blockId && source?.kind === "block")
    );
  }

  function allowDrop(event: DragEvent, target: DropTarget) {
    const types = event.dataTransfer.types;
    if (!acceptsDrop(event, target)) {
      if (target.strip && types.includes(DRAFT_DRAG_TYPE)) setDropTarget(null);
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
    setDropTarget((previous) =>
      previous?.day === target.day &&
      previous.minute === target.minute &&
      previous.blockId === target.blockId &&
      previous.strip === target.strip
        ? previous
        : target,
    );
    return true;
  }

  function drop(event: DragEvent, target: DropTarget) {
    if (!acceptsDrop(event, target)) return false;
    event.preventDefault();
    event.stopPropagation();
    setDropTarget(null);
    const draft = event.dataTransfer.getData(DRAFT_DRAG_TYPE);
    if (draft === "split" || draft === "transport") {
      if (target.minute === undefined || !onAddDraft) return false;
      onAddDraft(
        draft,
        target.day,
        minuteTime(target.minute),
        event.dataTransfer.getData("application/x-itinit-journey"),
      );
      return true;
    }
    const id = event.dataTransfer.getData(ACTIVITY_DRAG_TYPE) || event.dataTransfer.getData(ENTRY_DRAG_TYPE);
    if (!id) return false;
    const entry = items.find((item) => item.id === id);
    const isStay = entry
      ? entry.kind === "stay"
      : trip.activities.some((activity) => activity.id === id && activity.kind === "hotel");
    if (
      (target.strip === "stay" && !isStay) ||
      (target.strip === "idea" && isStay) ||
      (target.blockId && isStay)
    )
      return false;
    const originalNight = dragEntryRef.current?.night;
    const day =
      isStay && originalNight && entry?.date
        ? addDays(target.day, -daysBetween(entry.date, originalNight))
        : target.day;
    const blockId = target.blockId;
    const minute =
      target.strip === "idea" || isStay
        ? undefined
        : (target.minute ?? (entry?.time ? timeMinutes(entry.time) : undefined));
    dragEntryRef.current = null;
    onMove?.(id, day, minute === undefined ? undefined : minuteTime(minute), blockId, "drag");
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
    setDropTarget,
    scrollWhileDragging,
    stopEdgeScroll,
    dragProps,
    allowDrop,
    drop,
    timeAtY,
    timeAtDrag,
  };
}
