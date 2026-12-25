import { type DragEvent, useRef, useState } from "react";
import { addDays, daysBetween, type AgendaItem, type Split, timeMinutes } from "@/lib/model";
import {
  ACTIVITY_DRAG_TYPE,
  DRAFT_DRAG_TYPE,
  draggedActivity,
  dragGrabOffset,
  ENTRY_DRAG_TYPE,
  JOURNEY_DRAG_TYPE,
  QUICK_ITEM,
  type DraftKind,
} from "../agendaDrag";
import { useListener } from "../../ui/hooks/useListener";
import { useTouchOnly } from "../../ui/hooks/useMedia";
import { minuteTime } from "../agendaLayout";
import type { AgendaPlan } from "../useAgendaPlan";
import type { AgendaResize } from "./useAgendaResize";
import { showDragged, splitCard } from "./cardCopy";
import { useEdgeScroll } from "./useEdgeScroll";

export type DropTarget = {
  day: string;
  minute?: number;
  parentId?: string;
  sourceId?: string;
  strip?: "stay" | "idea";
};

export type Dragged = AgendaItem | Split;
export const isSplit = (dragged: Dragged): dragged is Split => "paths" in dragged;

export function useAgendaDrag(plan: AgendaPlan, { preview, resizeRef }: AgendaResize) {
  const {
    canMove,
    from,
    hourHeight,
    items,
    list,
    onAddDraft,
    onMove,
    onMoveSplit,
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
    item: Dragged;
    night?: string;
    grabOffset: number;
  } | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const aimed = useRef<DropTarget | null>(null);

  function clearDropTarget() {
    stopEdgeScroll();
    setDropTarget(null);
  }
  useListener("window", "dragend", clearDropTarget);
  useListener("window", "drop", clearDropTarget, { capture: true });

  function dragProps(item: Dragged, night?: string) {
    return {
      draggable: canMove && !preview && !touchOnly,
      onDragStart: (event: DragEvent<HTMLElement>) => {
        if (!canMove || resizeRef.current) {
          event.preventDefault();
          return;
        }
        event.stopPropagation();
        const card = isSplit(item) ? splitCard(event.currentTarget, item.id) : undefined;
        dragEntryRef.current = { item, night, grabOffset: dragGrabOffset(event, card) };
        if (card && !list) showDragged(event, card);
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

  function canLand(target: DropTarget, source?: Dragged, hotel?: boolean) {
    if (!canMove || readOnly || target.day < trip.startDate || target.day > trip.endDate) return false;
    if (source && isSplit(source))
      return !!onMoveSplit && target.minute !== undefined && !target.strip && !target.parentId;
    hotel ??= source?.kind === "stay";
    if (source?.kind === "visit" && source.departure && (target.strip || target.parentId)) return false;
    if (source?.kind === "visit" && source.holds && (target.strip || target.parentId)) return false;
    return hotel ? !target.parentId && target.strip !== "idea" : target.strip !== "stay";
  }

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
    return source ? !isSplit(source) && source.kind === "stay" : isHotel(draggedActivity()?.id);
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
    const sourceId = dragEntryRef.current?.item.id ?? draggedActivity()?.id;
    aim({ ...target, sourceId, ...(draggingStay() && { strip: "stay", minute: undefined }) });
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

  function place(id: string, target: DropTarget, night?: string) {
    if (trip.splits.some((split) => split.id === id)) {
      if (target.minute === undefined) return false;
      onMoveSplit?.(id, target.day, minuteTime(target.minute));
      return true;
    }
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
      ? (draggedActivity()?.grabOffset ?? 0)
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
