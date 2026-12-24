import { type PointerEvent, useEffect, useRef, useState } from "react";

type Resize = {
  id: string;
  pointerId: number;
  minimumEnd: number;
  end: number;
  origin: number;
  moved: boolean;
};

/** Dragging the lower edge of a plan to change when it ends. */
export function useAgendaResize(hourHeight: number) {
  const resizeRef = useRef<Resize | null>(null);
  const resizedRef = useRef(false);
  const [preview, setPreview] = useState<{ id: string; end: number } | null>(null);

  // Escape puts the end back, as it does for a plan being moved. Nothing else may use that key press.
  const resizing = !!preview;
  useEffect(() => {
    if (!resizing) return;
    function cancel(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      resizeRef.current = null;
      // Letting go is no click on the plan.
      resizedRef.current = true;
      setPreview(null);
    }
    window.addEventListener("keydown", cancel, true);
    return () => window.removeEventListener("keydown", cancel, true);
  }, [resizing]);

  function resizeTo(minimumEnd: number, end: number) {
    return Math.min(47 * 60 + 59, Math.max(minimumEnd, end));
  }

  function beginResize(event: PointerEvent<HTMLButtonElement>, id: string, end: number, minimumEnd: number) {
    if (event.button !== 0) return;
    event.stopPropagation();
    resizedRef.current = false;
    resizeRef.current = {
      id,
      pointerId: event.pointerId,
      minimumEnd,
      end,
      origin: event.clientY,
      moved: false,
    };
    setPreview({ id, end });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function resizeEnd(event: PointerEvent<HTMLButtonElement>) {
    const current = resizeRef.current;
    if (!current || current.pointerId !== event.pointerId) return null;
    return resizeTo(
      current.minimumEnd,
      current.end + Math.round(((event.clientY - current.origin) / hourHeight) * 4) * 15,
    );
  }

  return { preview, setPreview, resizeRef, resizedRef, resizeTo, beginResize, resizeEnd };
}
export type AgendaResize = ReturnType<typeof useAgendaResize>;
