import type { DragEvent } from "react";

export const ACTIVITY_DRAG_TYPE = "application/x-itinit-activity";
export const ENTRY_DRAG_TYPE = "application/x-itinit-entry";
export const DRAFT_DRAG_TYPE = "application/x-itinit-draft";
export type DraftKind = "split" | "transport";

export function startDraftDrag(
  event: DragEvent<HTMLButtonElement>,
  kind: DraftKind,
) {
  event.dataTransfer.setData(DRAFT_DRAG_TYPE, kind);
  event.dataTransfer.effectAllowed = "copy";
}

let activityGrabOffset = 0;
let activityDuration: number | undefined;

export function dragGrabOffset(event: DragEvent) {
  return event.clientY - event.currentTarget.getBoundingClientRect().top;
}

export function startActivityDrag(
  event: DragEvent<HTMLElement>,
  id: string,
  suggestedDuration?: number,
) {
  activityGrabOffset = dragGrabOffset(event);
  activityDuration = suggestedDuration;
  event.dataTransfer.setData("text/plain", id);
  event.dataTransfer.setData(ACTIVITY_DRAG_TYPE, id);
  event.dataTransfer.effectAllowed = "copyMove";
}

export function endActivityDrag() {
  activityGrabOffset = 0;
  activityDuration = undefined;
}

export function getActivityGrabOffset() {
  return activityGrabOffset;
}

export function getActivityDuration() {
  return activityDuration;
}
