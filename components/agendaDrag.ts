import type { DragEvent } from "react";

export const ACTIVITY_DRAG_TYPE = "application/x-itinit-activity";
export const ENTRY_DRAG_TYPE = "application/x-itinit-entry";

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
