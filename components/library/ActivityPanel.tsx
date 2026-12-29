"use client";

import { CalendarSearch } from "lucide-react";
import { formatDate, isPlacedActivity } from "@/lib/model";
import { BookingMark } from "../ui/marks/BookingMark";
import { useOpenWindow } from "../ui/windows/DetailLine";
import { savedDetails } from "./activityDetails";
import { type ActivityWindow, IdeaLines, windowOf } from "./ActivityLines";
import { bookedActivity, mismatchedActivity, placedActivityIds, placementTime } from "./activityRows";
import { useSavedFocus } from "./useSavedFocus";
import { invalidField, SavedPanelFrame, type SavedPanelProps } from "./SavedPanelFrame";

export default function ActivityPanel(props: SavedPanelProps) {
  const { actions, trip, activity, entries, busy, focusVisits, focusField, edit, view, interest } = props;
  const { id } = activity;
  const details = savedDetails(trip, activity, actions.edits);
  const invalid = invalidField(props);
  const window = useOpenWindow<ActivityWindow | "notes">(windowOf(invalid));
  const visits = entries
    .filter(isPlacedActivity)
    .filter((v) => placedActivityIds(v).includes(id))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const body = useSavedFocus({ focusField, focusVisits }, !!invalid);
  return (
    <SavedPanelFrame panel={props} details={details} body={body} inUse={visits.length ? "visits" : undefined}>
      {visits.length > 0 && (
        <ul className="detail-list" aria-label="Visits">
          {visits.map((visit) => {
            const mismatch = mismatchedActivity(visit, id);
            const time = placementTime(visit, true);
            const label = formatDate(visit.date, { month: "short", day: "numeric" }) + " · " + time;
            return (
              <li key={visit.id}>
                <button
                  type="button"
                  className="detail-entry"
                  aria-label={"Open visit · " + label + (bookedActivity(visit, id) ? " · Booked" : "")}
                  onClick={() => edit(visit)}
                >
                  {bookedActivity(visit, id) && <BookingMark mismatch={mismatch} />}
                  <strong>
                    {formatDate(visit.date, { weekday: "short", month: "short", day: "numeric" })}
                  </strong>
                  <span>
                    {time}
                    {visit.kind === "visit" && visit.options && (
                      <small>
                        {visit.primaryOptionId === id ? "Chosen" : "Option"} · {visit.title}
                      </small>
                    )}
                    {mismatch && <small className="booking-warning">Check booking time</small>}
                  </span>
                </button>
                <button
                  type="button"
                  className="icon"
                  aria-label={"View on itinerary · " + label}
                  data-hint="View on itinerary"
                  onClick={() => view(visit)}
                >
                  <CalendarSearch size={18} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <IdeaLines details={details} window={window} disabled={busy} />
      <div className="detail-actions">{interest}</div>
    </SavedPanelFrame>
  );
}
