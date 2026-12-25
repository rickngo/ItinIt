import { type DragEvent, useRef } from "react";
import { ACTIVITY_DRAG_TYPE, ENTRY_DRAG_TYPE } from "../agendaDrag";
import { panelCover } from "../scrolling/agendaViewport";

export function useEdgeScroll(canMove: boolean) {
  const edgeScroll = useRef({ frame: 0, speed: 0, lastTime: 0, remainder: 0 });

  function stopEdgeScroll() {
    const state = edgeScroll.current;
    cancelAnimationFrame(state.frame);
    state.frame = 0;
    state.speed = 0;
    state.remainder = 0;
  }

  function scrollWhileDragging(event: DragEvent<HTMLDivElement>) {
    const types = event.dataTransfer.types;
    if (!canMove || !(types.includes(ACTIVITY_DRAG_TYPE) || types.includes(ENTRY_DRAG_TYPE))) return;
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
    if (Math.sign(speed) !== Math.sign(state.speed)) state.remainder = 0;
    state.speed = speed;
    if (state.frame) return;

    function pan(now: number) {
      if (!box.isConnected) return stopEdgeScroll();
      // A frame can carry a time from just before the pan began. Never step backward for it.
      const elapsed = Math.max(0, Math.min(now - state.lastTime, 32));
      state.lastTime = now;
      const distance = state.remainder + (state.speed * elapsed) / 1000;
      const step = Math.trunc(distance);
      state.remainder = distance - step;
      if (step) box.scrollLeft += step;
      if (state.speed < 0 ? box.scrollLeft <= 0 : box.scrollLeft + box.clientWidth >= box.scrollWidth - 1) {
        stopEdgeScroll();
        return;
      }
      // eslint-disable-next-line no-restricted-globals -- The calendar scrolls a little in each frame.
      state.frame = requestAnimationFrame(pan);
    }
    state.lastTime = performance.now();
    // eslint-disable-next-line no-restricted-globals -- The calendar scrolls a little in each frame.
    state.frame = requestAnimationFrame(pan);
  }

  return { scrollWhileDragging, stopEdgeScroll };
}
