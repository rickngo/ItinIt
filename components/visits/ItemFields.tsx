"use client";

import { Square, SquareSquare } from "lucide-react";
import type { Category } from "@/lib/model";
import { RequiredLabel } from "../ui/RequiredLabel";
import { WebsiteLink } from "../ui/WebsiteLink";
import { categoryNames } from "../ui/items";
import type { ItemFormState, PlanType } from "./useItemForm";

/** What it is: a name, a type and a region, or the saved activity it belongs to. */
export function IdentityFields({ form }: { form: ItemFormState }) {
  const {
    change,
    changeHolds,
    changeType,
    choice,
    date,
    holds,
    inPlan,
    initial,
    isNew,
    item,
    nameField,
    onStay,
    onTransport,
    ordinaryActivity,
    panel,
    renderInterest,
    savedActivity,
    startWithOffset,
    timed,
    trip,
    type,
  } = form;
  // Something inside another activity, or in a separate plan, can't hold others.
  const alone = !!item.parentId || !!item.pathId;
  const holding = inPlan && ordinaryActivity && !choice && (
    <div className="toggle" role="group" aria-label="Kind of activity">
      <button type="button" aria-pressed={!holds} onClick={() => changeHolds(false)}>
        <Square size={16} aria-hidden="true" />
        Single activity
      </button>
      <button type="button" aria-pressed={holds} disabled={alone} onClick={() => changeHolds(true)}>
        <SquareSquare size={16} aria-hidden="true" />
        Parent activity
      </button>
    </div>
  );
  return (
    <>
      {savedActivity && (
        <div className="visit-identity">
          <h3>{panel?.title || item.title}</h3>
          {panel?.details && (
            <button type="button" className="activity-link" onClick={panel.details}>
              Activity details
            </button>
          )}
          {ordinaryActivity && <WebsiteLink url={item.url} />}
        </div>
      )}
      {savedActivity && holding}
      {!savedActivity && (
        <label>
          <RequiredLabel>Name</RequiredLabel>
          <input
            ref={nameField}
            data-field="title"
            aria-label="Name"
            autoFocus
            data-autofocus
            required
            value={item.title}
            onChange={(event) => change("title", event.target.value)}
            placeholder={
              choice ? "Group lunch" : item.category === "hotel" ? "Hotel or place to stay" : "Activity name"
            }
          />
        </label>
      )}
      {!choice &&
        ordinaryActivity &&
        item.activityId &&
        trip.activities.some((a) => a.id === item.activityId) &&
        renderInterest(item.activityId)}
      {isNew && inPlan && initial.category === "activity" && !initial.activityId && (
        <label>
          Type
          <select
            value={type}
            onChange={(event) => {
              const next = event.target.value;
              if (next === "transport" && onTransport)
                return onTransport(
                  date,
                  timed ? startWithOffset || undefined : undefined,
                  Boolean(item.title.trim() || item.notes?.trim()),
                );
              if (next === "hotel" && onStay) return onStay(date, item.title.trim());
              change("category", "activity");
              change("activityId", undefined);
              change("subcategory", undefined);
              changeType(next as PlanType);
            }}
          >
            <option value="activity">Activity</option>
            {onStay && <option value="hotel">Stay</option>}
            {onTransport && <option value="transport">Transport</option>}
            <option value="choice">Options</option>
          </select>
        </label>
      )}
      {!savedActivity && holding}
      {choice && (
        <label>
          Category
          <select
            value={item.category === "food" ? "food" : "activity"}
            onChange={(event) => {
              change("category", event.target.value as Category);
              change("subcategory", undefined);
            }}
          >
            <option value="activity">{categoryNames.activity}</option>
            <option value="food">{categoryNames.food}</option>
          </select>
        </label>
      )}
    </>
  );
}

/** Who it is for, while the group has separate plans. */
export function AttendanceFields({ form }: { form: ItemFormState }) {
  const {
    audience,
    busy,
    change,
    dirty,
    holds,
    initial,
    item,
    occurrenceTime,
    onSeparate,
    ordinaryActivity,
    outside,
    period,
    selectedPath,
    timed,
  } = form;
  const separate = (mode: "new" | "attendance") => (
    <button
      type="button"
      className="activity-link"
      disabled={dirty || busy || holds}
      onClick={() => onSeparate?.(mode)}
    >
      {mode === "new" ? "Plan separately" : "Customize"}
    </button>
  );

  return (
    <>
      {onSeparate && timed && ordinaryActivity && !item.parentId && occurrenceTime && (
        <div className="visit-attendance">
          {period && (
            <>
              <strong>Attending · {item.pathId === null ? "Everyone" : audience}</strong>
              {outside && !holds && (
                <small>
                  Crosses the split. Customize attendance for the entire visit or adjust the split.
                </small>
              )}
              {initial.unusualAttendance && <small>Edits update this visit for all attendees.</small>}
              {separate("attendance")}
              {initial.pathId && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={item.pathId === null}
                    onChange={(e) => change("pathId", e.target.checked ? null : initial.pathId)}
                  />
                  Share with everyone
                </label>
              )}
            </>
          )}
          {(!period || (selectedPath && selectedPath.travelerIds.length > 1)) && separate("new")}
        </div>
      )}
    </>
  );
}

/** The visit’s notes and its booking. */
export function BookingFields({ form }: { form: ItemFormState }) {
  const { booked, change, choice, chooseBooked, item, savedActivity, timed } = form;
  return (
    <>
      {savedActivity && (
        <label>
          Visit notes
          <textarea
            rows={2}
            placeholder="Only for this visit"
            value={item.notes}
            onChange={(e) => change("notes", e.target.value)}
          />
        </label>
      )}
      {timed && (
        <details>
          <summary>{savedActivity ? "Booking details" : "Notes & booking"}</summary>
          <div className="extra">
            {!savedActivity && (
              <label>
                Visit notes
                <textarea value={item.notes} onChange={(event) => change("notes", event.target.value)} />
              </label>
            )}
            {!choice && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={item.booked}
                  onChange={(event) => change("booked", event.target.checked)}
                />
                Booked
              </label>
            )}
            {choice && (
              <label>
                Booked option
                <select
                  value={item.bookedActivityId ?? ""}
                  onChange={(event) => chooseBooked(event.target.value || undefined)}
                >
                  <option value="">None</option>
                  {item.options?.map((option, index) => (
                    <option key={option.id} value={option.id}>
                      {option.title || "Option " + (index + 1)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {booked && (
              <label>
                Booking reference
                <input
                  value={item.bookingReference ?? ""}
                  onChange={(event) => change("bookingReference", event.target.value)}
                />
              </label>
            )}
          </div>
        </details>
      )}
    </>
  );
}
