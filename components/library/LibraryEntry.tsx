"use client";

import { useState } from "react";
import { CalendarPlus, ChevronRight, GripVertical } from "lucide-react";
import type { ActivityInterest } from "@/lib/cloud";
import { areaLabel, formatDate, type HotelStay, type SavedActivity, stayStatus } from "@/lib/model";
import { useSidebarDrag } from "../agenda/useSidebarDrag";
import { categoryColor, colorStyle, type Palette } from "../ui/CategoryColors";
import { ItemIcon } from "../ui/ItemIcon";
import { iconLabel } from "../ui/items";
import type { ActivityActions } from "./activityActions";
import { InterestButton } from "./ActivityInterest";
import type { LibrarySection } from "./Library";

export type LibraryRow = {
  a: SavedActivity;
  stays: HotelStay[];
  scheduled: boolean;
  regionName: string;
};

/** A day an activity is planned for without a time. */
export type Occurrence = { id: string; day: string };

/** One saved activity or hotel in the Library, or one of its anytime days. */
export function LibraryEntry({
  a,
  regionName,
  stays,
  scheduled,
  occurrence,
  reusable,
  saved,
  actions,
  section,
  full,
  view,
  colors,
  disabled,
  viewer,
  interestByActivity,
  interestDisabled,
  onToggleInterest,
  onEdit,
  onUseReusable,
  onAddStay,
}: LibraryRow & {
  occurrence?: Occurrence;
  /** A routine, such as a break, that every trip offers. */
  reusable: boolean;
  /** Whether the trip itself holds the activity, as it does once a routine is changed. */
  saved: boolean;
  actions: ActivityActions;
  section: Exclude<LibrarySection, "transport">;
  full?: boolean;
  view: "list" | "cards";
  colors: Palette;
  disabled: boolean;
  viewer: string;
  interestByActivity: Map<string, ActivityInterest[]>;
  interestDisabled: boolean;
  onToggleInterest: (id: string) => void;
  onEdit: (id: string) => void;
  onUseReusable: (id: string) => void;
  onAddStay: (id?: string) => void;
}) {
  const sidebarDrag = useSidebarDrag("activity");
  // A heart that was just taken away stays until the pointer or keyboard leaves its row, so nothing moves.
  const [pressed, setPressed] = useState(false);
  const groupActivities = section === "activity";
  const canLike = a.kind !== "hotel" && (!reusable || saved);
  const category = iconLabel(a.kind, a.subcategory);
  const people = interestByActivity.get(a.id) ?? [];
  const showInterest = canLike && (full || !!people.length || pressed);
  const stay = stays[0];
  const detail = occurrence
    ? formatDate(occurrence.day, { weekday: "short", month: "short", day: "numeric" })
    : stay
      ? formatDate(stay.checkIn) +
        " · " +
        (stay.comparing ? "Option" : stay.activityId === a.id ? stayStatus(stay) : "Backup")
      : areaLabel(regionName, a.subRegion);
  const line = !full ? detail : areaLabel(regionName, a.subRegion);
  const repeat = a.kind !== "hotel" && (occurrence || scheduled);
  const scheduleLabel =
    (a.kind === "hotel" ? "Add stay at " : repeat ? "Add another visit to " : "Schedule ") + a.name;
  const editButton = (
    <button
      className="idea-card"
      aria-label={occurrence ? "Edit " + a.name + " · " + detail : undefined}
      onClick={() => {
        if (occurrence) onEdit(occurrence.id);
        else if (!full) actions.details(a.id);
        else if (reusable) onUseReusable(a.id);
        else if (groupActivities) actions.schedule(a);
        else if (!full && section === "hotel") onAddStay(a.id);
        else onEdit(a.id);
      }}
      disabled={disabled}
      {...sidebarDrag(a.id, !disabled && !occurrence)}
    >
      {!full && !occurrence && (
        <GripVertical
          className="library-grip"
          size={14}
          aria-hidden="true"
          data-hint={a.kind === "hotel" ? "Drag to a night" : "Drag to a time"}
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
        {line && <small className="compact-meta">{line}</small>}
      </span>
      {occurrence && <ChevronRight size={16} aria-hidden="true" />}
      {full && groupActivities && view === "list" && (
        <>
          <span className="column-region">{regionName || "—"}</span>
          <span className="column-subregion">{a.subRegion || "—"}</span>
          <span className="column-category">{category}</span>
        </>
      )}
    </button>
  );
  if (full && !showInterest) return editButton;
  return (
    <div className="library-entry" data-activity={a.id} data-occurrence={occurrence?.id}>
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
            people={people}
            viewer={viewer}
            name={a.name}
            disabled={interestDisabled}
            onToggle={() => {
              setPressed(true);
              onToggleInterest(a.id);
            }}
          />
        )}
        {!full && (
          <button
            className="icon library-schedule"
            aria-label={scheduleLabel}
            aria-description={detail || undefined}
            data-hint={repeat ? "Add another visit" : a.kind === "hotel" ? "Add stay" : "Schedule"}
            disabled={disabled}
            onClick={() => actions.schedule(a)}
          >
            <CalendarPlus size={18} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
