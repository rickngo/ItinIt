"use client";

import { GripVertical } from "lucide-react";
import type { SavedActivity } from "@/lib/model";
import { endActivityDrag, startActivityDrag } from "../agenda/agendaDrag";

/** Routines such as a break, to drag onto the calendar. */
export function ReusableActivities({
  activities,
  disabled,
  onUse,
  onManage,
}: {
  activities: SavedActivity[];
  disabled: boolean;
  onUse: (id: string) => void;
  onManage: () => void;
}) {
  return (
    <details className="activity-submenu general">
      <summary>
        Reusable <span className="count">{activities.length}</span>
      </summary>
      <div className="activity-submenu-items" role="group" aria-label="Reusable activities">
        {activities.map((a) => (
          <button
            key={a.id}
            disabled={disabled}
            draggable={!disabled}
            onDragStart={(event) => startActivityDrag(event, a.id)}
            onDragEnd={endActivityDrag}
            onClick={() => onUse(a.id)}
          >
            <GripVertical size={14} aria-hidden="true" data-hint="Drag to a time" />
            {a.name}
            <small>{a.suggestedDuration} min</small>
          </button>
        ))}
        <button className="manage-general" onClick={onManage}>
          Manage
        </button>
      </div>
    </details>
  );
}
