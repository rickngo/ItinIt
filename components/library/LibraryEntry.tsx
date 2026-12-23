"use client";

import { CalendarPlus, ChevronRight, CopyPlus, GripVertical } from "lucide-react";
import type { ActivityInterest } from "@/lib/cloud";
import { formatDate, type HotelStay, type SavedActivity, stayStatus, type Trip } from "@/lib/model";
import { endActivityDrag, startActivityDrag } from "../agenda/agendaDrag";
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
  trip,
  actions,
  section,
  full,
  desktop,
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
  trip: Trip;
  actions: ActivityActions;
  section: Exclude<LibrarySection, "transport">;
  full?: boolean;
  desktop: boolean;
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
  const groupActivities = section === "activity";
  const showInterest = a.kind !== "hotel" && (!reusable || saved);
  const categories = [
    iconLabel(a.kind, a.subcategory),
    ...trip.categories.filter((c) => a.categoryIds.includes(c.id)).map((c) => c.name),
  ].join(" · ");
  const people = interestByActivity.get(a.id) ?? [];
  const stay = stays[0];
  const detail = occurrence
    ? formatDate(occurrence.day, { weekday: "short", month: "short", day: "numeric" })
    : stay
      ? formatDate(stay.checkIn) +
        " · " +
        (stay.comparing ? "Option" : stay.activityId === a.id ? stayStatus(stay) : "Backup")
      : [regionName, a.subRegion, !regionName && !a.subRegion && categories].filter(Boolean).join(" · ");
  const repeat = a.kind !== "hotel" && (occurrence || scheduled);
  const scheduleLabel =
    (a.kind === "hotel" ? "Add stay at " : repeat ? "Add another visit to " : "Schedule ") + a.name;
  const editButton = (
    <button
      className="idea-card"
      aria-label={occurrence ? "Edit " + a.name + " · " + detail : undefined}
      onClick={() => {
        if (occurrence) onEdit(occurrence.id);
        else if (desktop) actions.details(a.id);
        else if (reusable) onUseReusable(a.id);
        else if (groupActivities) actions.schedule(a);
        else if (!full && section === "hotel") onAddStay(a.id);
        else onEdit(a.id);
      }}
      disabled={disabled}
      draggable={!disabled && !occurrence}
      onDragStart={(e) => startActivityDrag(e, a.id)}
      onDragEnd={endActivityDrag}
    >
      {desktop && !occurrence && (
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
        aria-label={iconLabel(a.kind, a.subcategory)}
        style={colorStyle(categoryColor(a.kind, a.categoryIds, colors))}
      >
        <ItemIcon kind={a.kind} subcategory={a.subcategory} size={16} />
      </span>
      <span className="library-name">
        <strong>{a.name}</strong>
        <small className="compact-meta">
          {desktop ? detail : [regionName, a.subRegion, categories].filter(Boolean).join(" · ")}
        </small>
      </span>
      {occurrence && <ChevronRight size={16} aria-hidden="true" />}
      {full && groupActivities && view === "list" && (
        <>
          <span className="column-region">{regionName || "—"}</span>
          <span className="column-subregion">{a.subRegion || "—"}</span>
          <span className="column-category">{categories}</span>
        </>
      )}
    </button>
  );
  if (!desktop && !showInterest) return editButton;
  return (
    <div className="library-entry" data-activity={a.id} data-occurrence={occurrence?.id}>
      <div className="interest-row">
        {editButton}
        {desktop && (
          <button
            className="icon library-schedule"
            aria-label={scheduleLabel}
            aria-description={detail}
            data-hint={repeat ? "Add another visit" : a.kind === "hotel" ? "Add stay" : "Schedule"}
            disabled={disabled}
            onClick={() => actions.schedule(a)}
          >
            {repeat ? (
              <CopyPlus size={16} aria-hidden="true" />
            ) : (
              <CalendarPlus size={16} aria-hidden="true" />
            )}
          </button>
        )}
        {showInterest && !occurrence && (
          <InterestButton
            people={people}
            viewer={viewer}
            name={a.name}
            disabled={interestDisabled}
            onToggle={() => onToggleInterest(a.id)}
          />
        )}
      </div>
    </div>
  );
}
