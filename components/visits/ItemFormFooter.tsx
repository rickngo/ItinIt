"use client";

import { CalendarPlus } from "lucide-react";
import {
  endpointLabel,
  formatDate,
  formatTime,
  isCalendarDate,
  localEndpoint,
  type TimeRange,
} from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import type { ItemFormState } from "./useItemForm";

function splitInterval(time: TimeRange) {
  const start = localEndpoint(time.start);
  const end = localEndpoint(time.end);
  if (start.date !== end.date || start.zone !== end.zone)
    return endpointLabel(time.start) + " – " + endpointLabel(time.end);
  return (
    formatDate(start.date) + " · " + formatTime(start.time) + "–" + formatTime(end.time) + " · " + start.zone
  );
}

/** The plan as it will be saved, what is wrong with it, and the buttons. */
export function ItemFormFooter({ form }: { form: ItemFormState }) {
  const {
    agendaZone,
    block,
    booked,
    busy,
    changePlacement,
    choice,
    dirty,
    end,
    enteringTicket,
    error,
    errorId,
    inPlan,
    initial,
    isNew,
    item,
    itineraryDay,
    landings,
    onCancel,
    optionDecision,
    outsideSplit,
    panel,
    period,
    restoreVisitTime,
    savedActivity,
    start,
    timed,
  } = form;
  return (
    <footer>
      {panel && inPlan && isCalendarDate(itineraryDay) && (
        <div className="panel-summary plan-summary" role="status">
          <strong>
            {isNew ? "Add to " : "Plan for "}
            {formatDate(itineraryDay)}
          </strong>
          {timed && start && end && !enteringTicket ? (
            <div>
              {formatTime(start)}–{formatTime(end)}
              {end < start && " next day"}
              {landings.length > 0 && " · " + zoneName(agendaZone)}
            </div>
          ) : (
            !timed && <div>Anytime</div>
          )}
          {choice && <small>All options share this time.</small>}
          {booked && <small>Your booking won’t change.</small>}
          {initial.booked && (!booked || (choice && item.bookedActivityId !== initial.bookedActivityId)) && (
            <small className="activity-error">
              Saving removes the original booking
              {initial.bookingReference ? " · " + initial.bookingReference : ""} from this trip only.
            </small>
          )}
        </div>
      )}
      {error && outsideSplit && period && item.pathId ? (
        <div id={errorId} className="error" role="alert">
          Keep this visit within the separate plan on {splitInterval(period.time)}.{" "}
          <button type="button" className="activity-link" onClick={restoreVisitTime}>
            Restore original time
          </button>
        </div>
      ) : (
        error && (
          <p id={errorId} role="alert" className="error">
            {error}
          </p>
        )
      )}
      {!inPlan && !isNew && (
        <button
          type="button"
          className="outline-new footer-leading"
          disabled={busy}
          onClick={() => changePlacement("timed")}
        >
          <CalendarPlus size={16} aria-hidden="true" /> Add to itinerary
        </button>
      )}
      {!initial.date && inPlan && !block && !choice && (
        <button type="button" className="outline-new" onClick={() => changePlacement("library")}>
          Back to saved item
        </button>
      )}
      <button
        type="button"
        className="outline-new"
        disabled={busy}
        onClick={onCancel}
        data-hint={dirty ? "Discard unsaved changes" : undefined}
      >
        Cancel
      </button>
      <button className="primary" disabled={busy || Boolean(optionDecision)}>
        {busy
          ? "Saving…"
          : savedActivity && isNew
            ? "Add visit"
            : !initial.date && inPlan
              ? "Add visit"
              : !isNew
                ? "Save changes"
                : inPlan
                  ? "Add to itinerary"
                  : item.category === "hotel"
                    ? "Save hotel"
                    : "Save activity"}
      </button>
    </footer>
  );
}
