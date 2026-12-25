import { type PointerEvent, useRef, useState } from "react";
import { useEscapeFirst } from "../../ui/hooks/useListener";

type Grip = { id: string; edge: "start" | "end"; start: number; end: number; min: number; max: number };
type Resize = Grip & { pointerId: number; origin: number; moved: boolean };

export function useAgendaResize(hourHeight: number) {
  const resizeRef = useRef<Resize | null>(null);
  const resizedRef = useRef(false);
  const [preview, setPreview] = useState<{ id: string; start?: number; end: number } | null>(null);

  // Escape puts the edge back, as it does for a plan being moved. Nothing else may use that key press.
  useEscapeFirst(() => {
    resizeRef.current = null;
    // Letting go is no click on the plan.
    resizedRef.current = true;
    setPreview(null);
  }, !!preview);

  const resizeTo = ({ min, max }: Pick<Grip, "min" | "max">, minute: number) =>
    Math.min(max, Math.max(min, minute));

  function showResize({ id, edge, end }: Grip, minute: number) {
    setPreview(edge === "start" ? { id, start: minute, end } : { id, end: minute });
  }

  function beginResize(event: PointerEvent<HTMLButtonElement>, grip: Grip) {
    if (event.button !== 0) return;
    event.stopPropagation();
    resizedRef.current = false;
    resizeRef.current = { ...grip, pointerId: event.pointerId, origin: event.clientY, moved: false };
    showResize(grip, grip[grip.edge]);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function resizedMinute(event: PointerEvent<HTMLButtonElement>) {
    const current = resizeRef.current;
    if (!current || current.pointerId !== event.pointerId) return null;
    const moved = Math.round(((event.clientY - current.origin) / hourHeight) * 4) * 15;
    return resizeTo(current, current[current.edge] + moved);
  }

  return { preview, setPreview, resizeRef, resizedRef, resizeTo, showResize, beginResize, resizedMinute };
}
export type AgendaResize = ReturnType<typeof useAgendaResize>;
