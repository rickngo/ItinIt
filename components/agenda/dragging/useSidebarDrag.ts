import type { DragEvent } from "react";
import { useTouchOnly } from "../../ui/hooks/useMedia";
import { endActivityDrag, JOURNEY_DRAG_TYPE, startActivityDrag, startDraftDrag } from "../agendaDrag";

export function useSidebarDrag(kind: "activity" | "journey") {
  const touchOnly = useTouchOnly();
  return (id: string, enabled: boolean) => ({
    // A touch screen lifts it by holding it instead. See useTouchDrag.
    draggable: enabled && !touchOnly,
    "data-lift": enabled ? kind : undefined,
    "data-lift-id": enabled ? id : undefined,
    onDragStart: (event: DragEvent<HTMLButtonElement>) => {
      if (kind === "activity") return startActivityDrag(event, id);
      startDraftDrag(event, "transport");
      event.dataTransfer.setData(JOURNEY_DRAG_TYPE, id);
    },
    onDragEnd: endActivityDrag,
  });
}
