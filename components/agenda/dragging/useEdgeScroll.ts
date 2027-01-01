import { type DragEvent, useRef } from "react";
import { ACTIVITY_DRAG_TYPE, DRAFT_DRAG_TYPE, ITEM_DRAG_TYPE } from "../agendaDrag";
import { eachFrame } from "../../ui/timers";
import { panelCover } from "../scrolling/agendaViewport";
import { nextStep, type ScrollPace, startPace } from "./scrollPace";

export function useEdgeScroll(canMove: boolean) {
  const edgeScroll = useRef<{ stop?: () => void; speed: number; pace: ScrollPace }>({
    speed: 0,
    pace: startPace(0),
  });

  function stopEdgeScroll() {
    const state = edgeScroll.current;
    state.stop?.();
    state.stop = undefined;
    state.speed = 0;
  }

  function scrollWhileDragging(event: DragEvent<HTMLDivElement>) {
    const { types } = event.dataTransfer;
    const moving = types.includes(ACTIVITY_DRAG_TYPE) || types.includes(ITEM_DRAG_TYPE);
    if (!types.includes(DRAFT_DRAG_TYPE) && !(canMove && moving)) return;
    const box = event.currentTarget;
    const bounds = box.getBoundingClientRect();
    const left = bounds.left + box.clientLeft + (box.querySelector(".ag-pager")?.clientWidth ?? 0);
    const right = bounds.left + box.clientLeft + box.clientWidth - panelCover(box);
    const edge = Math.min(72, (right - left) / 3);
    const state = edgeScroll.current;
    const direction = event.clientX < left + edge ? -1 : 1;
    const distance = direction < 0 ? event.clientX - left : right - event.clientX;
    const strength = edge > 0 ? Math.max(0, Math.min(1, 1 - distance / edge)) : 0;
    const speed = direction * 780 * strength;
    if (!speed) {
      stopEdgeScroll();
      return;
    }
    state.speed = speed;
    if (state.stop) return;

    function pan(now: number) {
      if (!box.isConnected) return stopEdgeScroll();
      const step = nextStep(state.pace, state.speed, now);
      if (step) box.scrollLeft += step;
      if (state.speed < 0 ? box.scrollLeft <= 0 : box.scrollLeft + box.clientWidth >= box.scrollWidth - 1)
        stopEdgeScroll();
    }
    state.pace = startPace(performance.now());
    state.stop = eachFrame(pan);
  }

  return { scrollWhileDragging, stopEdgeScroll };
}
