"use client";

import { CircleDot, GripVertical } from "lucide-react";
import { QUICK_ITEM } from "../agenda/agendaDrag";
import { useSidebarDrag } from "../agenda/useSidebarDrag";

/** Adds something that is only on the itinerary: dragged to its time, or pressed. */
export function QuickItemRow({ disabled, open }: { disabled: boolean; open: () => void }) {
  const sidebarDrag = useSidebarDrag("activity");
  return (
    <button
      type="button"
      className="quick-item-row"
      disabled={disabled}
      onClick={open}
      {...sidebarDrag(QUICK_ITEM, !disabled)}
    >
      <GripVertical className="library-grip" size={14} aria-hidden="true" data-hint="Drag to a time" />
      <CircleDot size={16} aria-hidden="true" />
      Quick item
    </button>
  );
}
