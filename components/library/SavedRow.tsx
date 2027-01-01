"use client";

import { memo, type ReactNode, type RefObject } from "react";
import { flushSync } from "react-dom";
import { CalendarDays, CalendarPlus, Pencil, Square, SquareCheck } from "lucide-react";
import { asId, type ActivityId, type SavedActivity, type Trip } from "@/lib/model";
import { BookingMark } from "../ui/marks/BookingMark";
import { categoryColor, colorStyle, type Palette } from "../ui/marks/CategoryColors";
import { ItemIcon } from "../ui/marks/ItemIcon";
import { iconLabel } from "../ui/items";
import type { Selection } from "../selection/selection";
import { ActivityField, type FieldSource } from "./ActivityFields";
import { areaPrompts, missingArea } from "./areaPrompt";
import { InterestButton } from "./InterestButton";
import {
  type ActivityGroup,
  type ActivityRow,
  type Column,
  durationLabel,
  isOption,
  mismatchedActivity,
  placementLabel,
} from "./activityRows";
import { focusDetails, focusRow } from "./listEffects";
import { type Field, labels } from "./activityValues";
import type { ActivityEdits } from "./useActivityEdits";
import { firstOf, sure } from "@/lib/sure";

export type InlineEdit = { id: ActivityId; field: Field; original: string };

export type RowActions = {
  details: (id: ActivityId, visits?: boolean) => void;
  schedule: (activity: SavedActivity) => void;
  edit: (activity: SavedActivity, field: Field) => void;
  stopEditing: () => void;
  toggle: (id: ActivityId) => void;
  pick: Selection["pick"];
  order: () => ActivityId[];
};

type InlineEditing = InlineEdit & { edits: FieldSource };
type Draft = ReturnType<ActivityEdits["draft"]>;
type Scroller = RefObject<HTMLDivElement | null>;

function InlineValue({
  row,
  field,
  value,
  trip,
  actions: { edit, stopEditing },
  selecting,
  draft,
  editing,
  scroller,
}: {
  row: ActivityRow;
  field: Field;
  value?: string;
  trip: Trip;
  actions: RowActions;
  selecting: boolean;
  draft: Draft;
  editing?: InlineEditing;
  scroller: Scroller;
}) {
  const { a } = row;
  const missing = missingArea(row.region, row.subRegion);
  const area = field === "region" || field === "subRegion";
  const prompt = area ? (field === missing ? areaPrompts[field] : "") : "—";
  return editing?.field === field ? (
    <span
      className="editing-cell"
      ref={(el) => {
        if (el && !el.contains(document.activeElement))
          el.querySelector<HTMLElement>("input,select")?.focus();
      }}
      onBlur={stopEditing}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Escape") {
          e.preventDefault();
          if (e.key === "Escape" && editing.edits.values(a)[field] !== editing.original)
            editing.edits.change(a, field, editing.original, true);
          flushSync(stopEditing);
          focusRow(scroller, a.id);
        }
      }}
    >
      <ActivityField field={field} activity={a} edits={editing.edits} trip={trip} inline />
    </span>
  ) : (
    <button
      tabIndex={selecting ? -1 : undefined}
      className="inline-value"
      disabled={field === "subRegion" && !(draft?.changes.region ?? a.region)}
      aria-label={"Edit " + labels[field].toLowerCase() + " for " + a.name}
      aria-description={value || "Empty"}
      data-prompt={(area && !value) || undefined}
      onClick={() => edit(a, field)}
    >
      {value || prompt}
    </button>
  );
}

function SavedName({
  activity: a,
  actions: { details, edit, order, pick },
  colors,
  selecting,
  active,
  scroller,
  notes,
}: {
  activity: SavedActivity;
  actions: RowActions;
  colors: Palette;
  selecting: boolean;
  active: boolean;
  scroller: Scroller;
  notes: ReactNode;
}) {
  const Check = active ? SquareCheck : Square;
  return (
    <>
      <button
        className="activity-title idea-card"
        aria-pressed={active}
        onClick={() => details(a.id)}
        onKeyDown={(e) => {
          if (selecting || e.shiftKey || e.ctrlKey || e.metaKey) {
            if (e.key === " " || e.key === "Enter") {
              e.preventDefault();
              pick(a.id, e, order());
              return;
            }
            if (e.key === "F2") return;
          }
          if (e.key === "Enter") {
            e.preventDefault();
            flushSync(() => details(a.id));
            focusDetails();
          }
          if (e.key === "F2") {
            e.preventDefault();
            edit(a, "title");
          }
          if (!["ArrowUp", "ArrowDown"].includes(e.key)) return;
          e.preventDefault();
          const buttons = [...sure(scroller.current).querySelectorAll<HTMLButtonElement>(".activity-title")];
          const target = buttons[buttons.indexOf(e.currentTarget) + (e.key === "ArrowUp" ? -1 : 1)];
          target?.focus();
          const next = target?.closest<HTMLElement>("[data-activity]")?.dataset.activity;
          if (next && !selecting) details(asId(next));
        }}
      >
        <span
          className={"category-icon library-swatch" + (selecting ? " group-check" : "")}
          role="img"
          aria-label={iconLabel(a.kind, a.subcategory)}
          style={colorStyle(categoryColor(a.kind, colors))}
        >
          {selecting ? <Check size={18} /> : <ItemIcon kind={a.kind} subcategory={a.subcategory} size={16} />}
        </span>
        <span>
          <strong>{a.name}</strong>
          {notes}
        </span>
      </button>
      <button
        className="icon rename"
        aria-label={"Rename " + a.name}
        data-hint="Rename · F2"
        onClick={() => edit(a, "title")}
      >
        <Pencil size={14} />
      </button>
    </>
  );
}

function VisitStatus({ row, actions: { details, schedule } }: { row: ActivityRow; actions: RowActions }) {
  const { a, visits, booked } = row;
  const mismatch = booked.some((v) => mismatchedActivity(v, a.id));
  return (
    <button
      className="placement"
      data-planned={visits.length > 0}
      onClick={() => (visits.length ? details(a.id, true) : schedule(a))}
    >
      {visits.length > 0 && <CalendarDays size={14} aria-hidden="true" data-hint="Planned" />}
      {visits.length > 1
        ? visits.length + " visits"
        : visits.length
          ? placementLabel(firstOf(visits))
          : "Unplanned"}
      {visits.some(isOption) && <small>Option</small>}
      {booked.length > 0 && (
        <small className={mismatch ? "booking-warning" : "is-booked"}>
          <BookingMark mismatch={mismatch} />
          {mismatch ? "Check booking" : visits.length > 1 ? booked.length + " booked" : "Booked"}
        </small>
      )}
    </button>
  );
}

export const SavedRow = memo(function SavedRow({
  row,
  trip,
  actions,
  colors,
  viewer,
  disabled,
  waiting,
  visible,
  groupedBy,
  selecting,
  active,
  outside,
  draft,
  editing,
  handlers,
  scroller,
}: {
  row: ActivityRow;
  trip: Trip;
  actions: RowActions;
  colors: Palette;
  viewer: string;
  disabled: boolean;
  waiting: boolean;
  visible: Column[];
  groupedBy: ActivityGroup;
  selecting: boolean;
  active: boolean;
  outside: boolean;
  draft: Draft;
  editing?: InlineEditing;
  handlers: Selection["handlers"];
  scroller: Scroller;
}) {
  const scheduleAction = row.visits.length ? "Add another visit" : "Schedule";
  const scheduleLabel = (row.visits.length ? "Add another visit to " : "Schedule ") + row.a.name;
  const inline = (field: Field, value?: string) => (
    <InlineValue
      row={row}
      field={field}
      value={value}
      trip={trip}
      actions={actions}
      selecting={selecting}
      draft={draft}
      editing={editing}
      scroller={scroller}
    />
  );
  const cells: Record<Column, ReactNode> = {
    name: (
      <div className="activity-name">
        {editing?.field === "title" ? (
          inline("title", row.a.name)
        ) : (
          <SavedName
            activity={row.a}
            actions={actions}
            colors={colors}
            selecting={selecting}
            active={active}
            scroller={scroller}
            notes={
              <>
                {outside && <small>Outside current filters</small>}
                {draft?.error && <small className="activity-error">Not saved</small>}
              </>
            }
          />
        )}
      </div>
    ),
    region: (
      <div className="location-cell">
        {(groupedBy !== "region" || !row.region) && inline("region", row.region)}
        {(groupedBy !== "subRegion" || !row.subRegion) && inline("subRegion", row.subRegion)}
      </div>
    ),
    category: (
      <div>
        {groupedBy !== "category" && inline("category", row.category)}
        {inline("subcategory", row.a.subcategory)}
      </div>
    ),
    duration: inline("duration", durationLabel(row.duration)),
    interest: (
      <InterestButton
        people={row.people}
        viewer={viewer}
        name={row.a.name}
        disabled={disabled || waiting}
        onToggle={() => actions.toggle(row.a.id)}
      />
    ),
    status: <VisitStatus row={row} actions={actions} />,
  };
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- The name is a button that does the same.
    <div
      className="activity-row library-item"
      data-activity={row.a.id}
      data-selected={active}
      data-selecting={selecting}
      {...(!disabled ? handlers(row.a.id, actions.order) : {})}
      onClick={(e) => {
        if (!(e.target as Element).closest("button,input,select,.editing-cell,.interest-tooltip"))
          actions.details(row.a.id);
      }}
    >
      {visible.map((k) => (
        <div key={k} inert={selecting && k !== "name"} className={"cell activity-col-" + k}>
          {cells[k]}
        </div>
      ))}
      <button
        className="icon schedule"
        data-hint={scheduleAction}
        aria-label={scheduleLabel}
        aria-description={
          [row.region, row.subRegion, row.a.subcategory, row.a.address].filter(Boolean).join(" · ") ||
          undefined
        }
        disabled={disabled}
        onClick={() => actions.schedule(row.a)}
      >
        <CalendarPlus size={16} />
      </button>
    </div>
  );
});
