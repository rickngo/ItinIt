import type { SelectedId, TransportId } from "@/lib/model";
import type { DragEvent } from "react";

export const ACTIVITY_DRAG_TYPE = "application/x-itinit-activity";
export const ITEM_DRAG_TYPE = "application/x-itinit-item";
export const DRAFT_DRAG_TYPE = "application/x-itinit-draft";
export const TRANSPORT_DRAG_TYPE = "application/x-itinit-transport";
export const QUICK_ITEM = "quick-item";
export type DraggedId = SelectedId | TransportId | typeof QUICK_ITEM;
export type DraftKind = "separatePlans" | "transport";

export function startDraftDrag(event: DragEvent<HTMLButtonElement>, kind: DraftKind) {
  event.dataTransfer.setData(DRAFT_DRAG_TYPE, kind);
  event.dataTransfer.effectAllowed = "copy";
}

export function dragGrabOffset(event: DragEvent, card: Element = event.currentTarget) {
  return event.clientY - card.getBoundingClientRect().top;
}

// The browser hides what is dragged until it is dropped. This is only for showing where it would
// land. The drop still reads and checks what the event carries.
let dragged: { id: DraggedId; grabOffset: number } | undefined;

export const draggedActivity = () => dragged;

export function startActivityDrag(event: DragEvent<HTMLElement>, id: DraggedId) {
  dragged = { id, grabOffset: dragGrabOffset(event) };
  event.dataTransfer.setData("text/plain", id);
  event.dataTransfer.setData(ACTIVITY_DRAG_TYPE, id);
  event.dataTransfer.effectAllowed = "copyMove";
}

export function endActivityDrag() {
  dragged = undefined;
}
