import type { DragEvent } from "react";

export const ACTIVITY_DRAG_TYPE = "application/x-itinit-activity";
export const ENTRY_DRAG_TYPE = "application/x-itinit-entry";

let activityGrabOffset = 0;

export function dragGrabOffset(event: DragEvent) {
  return event.clientY - event.currentTarget.getBoundingClientRect().top;
}

export function startActivityDrag(event: DragEvent<HTMLElement>, id: string) {
  activityGrabOffset = dragGrabOffset(event);
  event.dataTransfer.setData("text/plain", id);
  event.dataTransfer.setData(ACTIVITY_DRAG_TYPE, id);
  event.dataTransfer.effectAllowed = "copyMove";
}

export function endActivityDrag() {
  activityGrabOffset = 0;
}

export function getActivityGrabOffset() {
  return activityGrabOffset;
}
