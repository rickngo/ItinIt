"use client";

import { memo, useState } from "react";
import { CalendarPlus, ChevronRight, GripVertical } from "lucide-react";
import {
  type ItemId,
  type ActivityId,
  areaLabel,
  formatDate,
  type Stay,
  type SavedActivity,
  stayStatus,
} from "@/lib/model";
import { useSidebarDrag } from "../agenda/dragging/useSidebarDrag";
import { categoryColor, colorStyle, type Palette } from "../ui/marks/CategoryColors";
import { ItemIcon } from "../ui/marks/ItemIcon";
import { iconLabel } from "../ui/items";
import type { ActivityInterest } from "@/lib/cloud";
import { InterestButton } from "./ActivityInterest";

export type LibraryRow = {
  a: SavedActivity;
  stays: Stay[];
  scheduled: boolean;
  regionName: string;
};

export type SidebarActions = {
  details: (id: ActivityId) => void;
  edit: (id: ItemId) => void;
  schedule: (activity: SavedActivity) => void;
  toggle: (id: ActivityId) => void;
};

export type Occurrence = { id: ItemId; day: string };

export const SidebarRow = memo(function SidebarRow({
  a,
  regionName,
  stays,
  scheduled,
  occurrence,
  actions,
  colors,
  disabled,
  people,
  viewer,
  waiting,
}: LibraryRow & {
  occurrence?: Occurrence;
  actions: SidebarActions;
  colors: Palette;
  disabled: boolean;
  people?: ActivityInterest[];
  viewer: string;
  /** An interest is being saved. */
  waiting: boolean;
}) {
  const sidebarDrag = useSidebarDrag("activity");
  const [pressed, setPressed] = useState(false);
  const category = iconLabel(a.kind, a.subcategory);
  const showInterest = a.kind !== "stay" && (!!people?.length || pressed);
  const stay = stays[0];
  const detail = occurrence
    ? formatDate(occurrence.day, { weekday: "short", month: "short", day: "numeric" })
    : stay
      ? formatDate(stay.checkIn) +
        " · " +
        (!stay.primaryActivityId ? "Option" : stay.primaryActivityId === a.id ? stayStatus(stay) : "Backup")
      : areaLabel(regionName, a.subRegion);
  const repeat = a.kind !== "stay" && (occurrence || scheduled);
  const scheduleLabel =
    (a.kind === "stay" ? "Add stay at " : repeat ? "Add another visit to " : "Schedule ") + a.name;
  const editButton = (
    <button
      className="idea-card"
      aria-label={occurrence ? "Edit " + a.name + " · " + detail : undefined}
      onClick={() => {
        if (occurrence) actions.edit(occurrence.id);
        else actions.details(a.id);
      }}
      disabled={disabled}
      {...sidebarDrag(a.id, !disabled && !occurrence)}
    >
      {!occurrence && (
        <GripVertical
          className="library-grip"
          size={14}
          aria-hidden="true"
          data-hint={a.kind === "stay" ? "Drag to a night" : "Drag to a time"}
        />
      )}
      <span
        className="category-icon library-swatch"
        role="img"
        aria-label={category}
        style={colorStyle(categoryColor(a.kind, colors))}
      >
        <ItemIcon kind={a.kind} subcategory={a.subcategory} size={16} />
      </span>
      <span className="library-name">
        <strong>{a.name}</strong>
        {detail && <small className="compact-meta">{detail}</small>}
      </span>
      {occurrence && <ChevronRight size={16} aria-hidden="true" />}
    </button>
  );
  return (
    <div className="library-item" data-activity={a.id} data-occurrence={occurrence?.id}>
      <div
        className="interest-row"
        onPointerLeave={() => setPressed(false)}
        onBlur={(event) => {
          // Saving disables the heart, which also takes the focus from it.
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setPressed(false);
        }}
      >
        {editButton}
        {showInterest && !occurrence && (
          <InterestButton
            people={people ?? []}
            viewer={viewer}
            name={a.name}
            disabled={disabled || waiting}
            onToggle={() => {
              setPressed(true);
              actions.toggle(a.id);
            }}
          />
        )}
        <button
          className="icon library-schedule"
          aria-label={scheduleLabel}
          aria-description={detail || undefined}
          data-hint={repeat ? "Add another visit" : a.kind === "stay" ? "Add stay" : "Schedule"}
          disabled={disabled}
          onClick={() => actions.schedule(a)}
        >
          <CalendarPlus size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
});
