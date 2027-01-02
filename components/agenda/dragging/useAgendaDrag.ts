import { type DragEvent, useRef } from "react";
import { asId } from "@/lib/model";
import {
  ACTIVITY_DRAG_TYPE,
  DRAFT_DRAG_TYPE,
  draggedActivity,
  dragGrabOffset,
  ITEM_DRAG_TYPE,
  TRANSPORT_DRAG_TYPE,
} from "../agendaDrag";
import { useTouchOnly } from "../../ui/hooks/useMedia";
import type { AgendaPlan } from "../useAgendaPlan";
import type { AgendaResize } from "./useAgendaResize";
import { showDragged, separatePlansCard } from "./cardCopy";
import { type Dragged, type DropTarget, isSeparatePlans, staysPut } from "./landing";
import { useDropTarget } from "./useDropTarget";
import { useLanding } from "./useLanding";

export function useAgendaDrag(plan: AgendaPlan, { preview, resizeRef }: AgendaResize) {
  const { canMove, dayStart, hourHeight, list, planningStart, until } = plan;
  const touchOnly = useTouchOnly();
  const landing = useLanding(plan);
  const dropping = useDropTarget(canMove);
  const { aim } = dropping;
  const { canLand, canStart, isPlaceToStay, place, start } = landing;
  const dragged = useRef<{
    item: Dragged;
    night?: string;
    grabOffset: number;
  } | null>(null);

  function dragProps(item: Dragged, night?: string) {
    return {
      draggable: canMove && !staysPut(item) && !preview && !touchOnly,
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
        aim(null);
      },
    };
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
      const from = landing.firstMinute(column.getAttribute("data-ag-day") ?? "");
      return line ? Number(line.dataset.minute) : Math.max(planningStart, from);
    }
    const grabOffset = event.dataTransfer.types.includes(ACTIVITY_DRAG_TYPE)
      ? (draggedActivity()?.grabOffset ?? 0)
      : (dragged.current?.grabOffset ?? 0);
    return timeAtY(column, event.clientY - grabOffset);
  }

  return {
    ...dropping,
    canLand,
    canStart,
    isPlaceToStay,
    place,
    start,
    dragProps,
    allowDrop,
    drop,
    timeAtY,
    timeAtDrag,
  };
}
export type AgendaDrag = ReturnType<typeof useAgendaDrag>;
