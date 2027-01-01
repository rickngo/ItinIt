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
import { InterestButton } from "./ActivityInterest";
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
import { type ActivityEdits, type Field, labels } from "./useActivityEdits";
import { firstOf, sure } from "@/lib/sure";

export type InlineEdit = { id: ActivityId; field: Field; original: string };

/** Without an activity, `edit` closes the field that is open. */
export type RowActions = {
  details: (id: ActivityId, visits?: boolean) => void;
  schedule: (activity: SavedActivity) => void;
  edit: (activity?: SavedActivity, field?: Field) => void;
  toggle: (id: ActivityId) => void;
  pick: Selection["pick"];
  order: () => ActivityId[];
};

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
  /** An interest is being saved. */
  waiting: boolean;
  visible: Column[];
  groupedBy: ActivityGroup;
  selecting: boolean;
  active: boolean;
  outside: boolean;
  draft: ReturnType<ActivityEdits["draft"]>;
  editing?: InlineEdit & { edits: FieldSource };
  handlers: Selection["handlers"];
  scroller: RefObject<HTMLDivElement | null>;
}) {
  const { details, edit, order, pick, schedule } = actions;
  const { a, visits, booked, people } = row;
  const scheduleAction = visits.length ? "Add another visit" : "Schedule";
  const scheduleLabel = (visits.length ? "Add another visit to " : "Schedule ") + a.name;
  const mismatch = booked.some((v) => mismatchedActivity(v, a.id));
  const Check = active ? SquareCheck : Square;
  const start = (field: Field) => edit(a, field);
  const missing = missingArea(row.region, row.subRegion);
  function inline(field: Field, value?: string) {
    const area = field === "region" || field === "subRegion";
    const prompt = area ? (field === missing ? areaPrompts[field] : "") : "—";
    return editing?.field === field ? (
      <span
        className="editing-cell"
        ref={(el) => {
          if (el && !el.contains(document.activeElement))
            el.querySelector<HTMLElement>("input,select")?.focus();
        }}
        onBlur={() => edit()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === "Escape") {
            e.preventDefault();
            if (e.key === "Escape" && editing.edits.values(a)[field] !== editing.original)
              editing.edits.change(a, field, editing.original, true);
            flushSync(() => edit());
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
        onClick={() => start(field)}
      >
        {value || prompt}
      </button>
    );
  }
  const cells: Record<Column, ReactNode> = {
    name: (
      <div className="activity-name">
        {editing?.field === "title" ? (
          inline("title", a.name)
        ) : (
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
                  start("title");
                }
                if (!["ArrowUp", "ArrowDown"].includes(e.key)) return;
                e.preventDefault();
                const buttons = [
                  ...sure(scroller.current).querySelectorAll<HTMLButtonElement>(".activity-title"),
                ];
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
                {selecting ? (
                  <Check size={18} />
                ) : (
                  <ItemIcon kind={a.kind} subcategory={a.subcategory} size={16} />
                )}
              </span>
              <span>
                <strong>{a.name}</strong>
                {outside && <small>Outside current filters</small>}
                {draft?.error && <small className="activity-error">Not saved</small>}
              </span>
            </button>
            <button
              className="icon rename"
              aria-label={"Rename " + a.name}
              data-hint="Rename · F2"
              onClick={() => start("title")}
            >
              <Pencil size={14} />
            </button>
          </>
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
        {inline("subcategory", a.subcategory)}
      </div>
    ),
    duration: inline("duration", durationLabel(row.duration)),
    interest: (
      <InterestButton
        people={people}
        viewer={viewer}
        name={a.name}
        disabled={disabled || waiting}
        onToggle={() => actions.toggle(a.id)}
      />
    ),
    status: (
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
    ),
  };
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- The name is a button that does the same.
    <div
      className="activity-row library-item"
      data-activity={a.id}
      data-selected={active}
      data-selecting={selecting}
      {...(!disabled ? handlers(a.id, order) : {})}
      onClick={(e) => {
        if (!(e.target as Element).closest("button,input,select,.editing-cell,.interest-tooltip"))
          details(a.id);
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
          [row.region, row.subRegion, a.subcategory, a.address].filter(Boolean).join(" · ") || undefined
        }
        disabled={disabled}
        onClick={() => schedule(a)}
      >
        <CalendarPlus size={16} />
      </button>
    </div>
  );
});
