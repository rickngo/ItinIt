import { type DragEvent, useRef, useState } from "react";
import {
  asId,
  type AnyId,
  type VisitId,
  type TransportId,
  addDays,
  dateOf,
  daysBetween,
  duringTrip,
  type AgendaItem,
  type SeparatePlans,
  timeMinutes,
  minuteTime,
} from "@/lib/model";
import {
  ACTIVITY_DRAG_TYPE,
  DRAFT_DRAG_TYPE,
  draggedActivity,
  dragGrabOffset,
  ITEM_DRAG_TYPE,
  TRANSPORT_DRAG_TYPE,
  QUICK_ITEM,
  type DraftKind,
  type DraggedId,
} from "../agendaDrag";
import { useListener } from "../../ui/hooks/useListener";
import { useTouchOnly } from "../../ui/hooks/useMedia";
import type { AgendaPlan } from "../useAgendaPlan";
import type { AgendaResize } from "./useAgendaResize";
import { showDragged, separatePlansCard } from "./cardCopy";
import { useEdgeScroll } from "./useEdgeScroll";

export type DropTarget = {
  day: string;
  minute?: number;
  parentId?: VisitId;
  sourceId?: DraggedId;
  strip?: "stay" | "idea";
};

export type Dragged = AgendaItem | SeparatePlans;
export const isSeparatePlans = (dragged: Dragged): dragged is SeparatePlans => "paths" in dragged;

export function useAgendaDrag(plan: AgendaPlan, { preview, resizeRef }: AgendaResize) {
  const {
    canMove,
    dates,
    dayStart,
    hourHeight,
    items,
    list,
    onAddDraft,
    onMove,
    onMoveSeparatePlans,
    onQuick,
    planningStart,
    readOnly,
    selecting,
    trip,
    until,
  } = plan;
  const touchOnly = useTouchOnly();
  const { scrollWhileDragging, stopEdgeScroll } = useEdgeScroll(canMove);
  const dragged = useRef<{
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
        const card = isSeparatePlans(item) ? separatePlansCard(event.currentTarget, item.id) : undefined;
        dragged.current = { item, night, grabOffset: dragGrabOffset(event, card) };
        if (card && !list) showDragged(event, card);
        event.dataTransfer.setData(ITEM_DRAG_TYPE, item.id);
        event.dataTransfer.setData("text/plain", item.id);
        event.dataTransfer.effectAllowed = "move";
      },
      onDragEnd: () => {
        dragged.current = null;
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

  const isPlaceToStay = (id?: DraggedId) => trip.activities.some((a) => a.id === id && a.kind === "stay");

  const shownDay = (day: string) => dates.find((date) => date.day === day);
  const endsWithFlight = (day: string) => shownDay(day)?.until !== undefined;

  function open({ day, minute }: DropTarget) {
    const { from = 0, until = Infinity } = shownDay(day) ?? {};
    return duringTrip(trip, day) && (minute === undefined || (minute >= from && minute < until));
  }

  function canLand(target: DropTarget, source?: Dragged, placeToStay?: boolean) {
    if (!canMove || readOnly || !open(target)) return false;
    if (source && isSeparatePlans(source))
      return !!onMoveSeparatePlans && target.minute !== undefined && !target.strip && !target.parentId;
    const timedOnly = source?.kind === "leg" || (source?.kind === "visit" && source.holds);
    if (timedOnly && (target.strip || target.parentId)) return false;
    return (placeToStay ?? source?.kind === "stay")
      ? !target.parentId && target.strip !== "idea" && !endsWithFlight(target.day)
      : target.strip !== "stay";
  }

  function canStart(target: DropTarget) {
    return (
      !selecting &&
      !readOnly &&
      open(target) &&
      Boolean(onAddDraft && target.minute !== undefined && !target.strip && !target.parentId)
    );
  }

  function start(draft: DraftKind, target: DropTarget, transportId?: TransportId) {
    if (target.minute === undefined || !onAddDraft) return false;
    onAddDraft(draft, target.day, minuteTime(target.minute), transportId);
    return true;
  }

  function draggingStay() {
    const source = dragged.current?.item;
    return source ? !isSeparatePlans(source) && source.kind === "stay" : isPlaceToStay(draggedActivity()?.id);
  }

  function acceptsDrop(event: DragEvent, target: DropTarget) {
    const { types } = event.dataTransfer;
    if (types.includes(DRAFT_DRAG_TYPE)) return canStart(target);
    return (
      (types.includes(ACTIVITY_DRAG_TYPE) || types.includes(ITEM_DRAG_TYPE)) &&
      canLand(target, dragged.current?.item, draggingStay())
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
    event.dataTransfer.dropEffect = types.includes(ITEM_DRAG_TYPE) ? "move" : "copy";
    const sourceId = dragged.current?.item.id ?? draggedActivity()?.id;
    aim({ ...target, sourceId, ...(draggingStay() && { strip: "stay", minute: undefined }) });
    return true;
  }

  function place(id: AnyId | DraggedId, target: DropTarget, night?: string) {
    const separatePlans = trip.separatePlans.find((row) => row.id === id);
    if (separatePlans) {
      if (target.minute === undefined) return false;
      onMoveSeparatePlans?.(separatePlans.id, target.day, minuteTime(target.minute));
      return true;
    }
    const planned = items.find((item) => item.id === id);
    const isStay = planned ? planned.kind === "stay" : isPlaceToStay(id);
    if (
      (target.strip === "stay" && !isStay) ||
      (target.strip === "idea" && isStay) ||
      (target.parentId && isStay)
    )
      return false;
    const day =
      isStay && night && planned?.date
        ? addDays(dateOf(target.day), -daysBetween(planned.date, night))
        : target.day;
    const minute =
      target.strip === "idea" || isStay
        ? undefined
        : (target.minute ?? (planned?.time ? timeMinutes(planned.time) : undefined));
    const time = minute === undefined ? undefined : minuteTime(minute);
    if (id === QUICK_ITEM) onQuick?.(day, time, undefined, target.parentId);
    else onMove?.(asId(id), day, time, target.parentId, "drag");
    return true;
  }

  function drop(event: DragEvent, target: DropTarget) {
    if (!acceptsDrop(event, target)) return false;
    event.preventDefault();
    event.stopPropagation();
    aim(null);
    const draft = event.dataTransfer.getData(DRAFT_DRAG_TYPE);
    if (draft === "separatePlans" || draft === "transport")
      return start(draft, target, asId(event.dataTransfer.getData(TRANSPORT_DRAG_TYPE)));
    const id = event.dataTransfer.getData(ACTIVITY_DRAG_TYPE) || event.dataTransfer.getData(ITEM_DRAG_TYPE);
    if (!id) return false;
    const night = dragged.current?.night;
    dragged.current = null;
    return place(asId(id), target, night);
  }

  function timeAtY(element: Element, clientY: number) {
    const elapsed = Math.floor(((clientY - element.getBoundingClientRect().top) / hourHeight) * 4) * 15;
    return Math.max(dayStart, Math.min(until * 60 - 15, dayStart + elapsed));
  }

  function timeAtDrag(event: DragEvent, column: Element) {
    if (list) {
      const line = (event.target as Element).closest<HTMLElement>("[data-minute]");
      const { from = 0 } = shownDay(column.getAttribute("data-ag-day") ?? "") ?? {};
      return line ? Number(line.dataset.minute) : Math.max(planningStart, from);
    }
    const grabOffset = event.dataTransfer.types.includes(ACTIVITY_DRAG_TYPE)
      ? (draggedActivity()?.grabOffset ?? 0)
      : (dragged.current?.grabOffset ?? 0);
    return timeAtY(column, event.clientY - grabOffset);
  }

  return {
    dropTarget,
    aim,
    landing: () => aimed.current,
    isPlaceToStay,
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
