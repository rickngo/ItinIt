import type { DragEvent } from "react";
import { useTouchOnly } from "../../ui/hooks/useMedia";
import {
  type DraggedId,
  endActivityDrag,
  TRANSPORT_DRAG_TYPE,
  startActivityDrag,
  startDraftDrag,
} from "../agendaDrag";

export function useSidebarDrag(kind: "activity" | "transport") {
  const touchOnly = useTouchOnly();
  return (id: DraggedId, enabled: boolean) => ({
    draggable: enabled && !touchOnly,
    "data-lift": enabled ? kind : undefined,
    "data-lift-id": enabled ? id : undefined,
    onDragStart: (event: DragEvent<HTMLButtonElement>) => {
      if (kind === "activity") return startActivityDrag(event, id);
      startDraftDrag(event, "transport");
      event.dataTransfer.setData(TRANSPORT_DRAG_TYPE, id);
    },
    onDragEnd: endActivityDrag,
  });
}
