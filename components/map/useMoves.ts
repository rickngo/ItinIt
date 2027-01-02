import { useEffect, useEffectEvent, useRef } from "react";
import type { Point } from "./arrange";

type Move = (by: Point) => void;

const step = 10;
const steps = new Map<string, Point>([
  ["ArrowLeft", { x: -step, y: 0 }],
  ["ArrowRight", { x: step, y: 0 }],
  ["ArrowUp", { x: 0, y: -step }],
  ["ArrowDown", { x: 0, y: step }],
]);

function listenForMoves(button: HTMLElement, begin: () => Move) {
  const stop = new AbortController();
  const { signal } = stop;
  for (const press of ["pointerdown", "mousedown", "touchstart"])
    button.addEventListener(press, (event) => event.stopPropagation(), { signal, passive: true });
  google.maps.OverlayView.preventMapHitsFrom(button);
  button.addEventListener(
    "pointerdown",
    (down) => {
      if (down.button !== 0) return;
      const move = begin();
      const drag = new AbortController();
      const during = { signal: AbortSignal.any([signal, drag.signal]) };
      button.setPointerCapture(down.pointerId);
      button.addEventListener(
        "pointermove",
        ({ clientX, clientY }) => move({ x: clientX - down.clientX, y: clientY - down.clientY }),
        during,
      );
      button.addEventListener("lostpointercapture", () => drag.abort(), during);
    },
    { signal },
  );
  button.addEventListener(
    "keydown",
    (event) => {
      const by = steps.get(event.key);
      if (!by) return;
      event.preventDefault();
      event.stopPropagation();
      begin()(by);
    },
    { signal },
  );
  return () => stop.abort();
}

export function useMoves(begin: () => Move) {
  const button = useRef<HTMLButtonElement>(null);
  const started = useEffectEvent(begin);
  useEffect(() => {
    if (!button.current) return;
    return listenForMoves(button.current, () => started());
  }, []);
  return button;
}
