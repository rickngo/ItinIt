"use client";

import { CalendarSearch } from "lucide-react";
import { formatDate, isPlacedActivity } from "@/lib/model";
import { BookingMark } from "../ui/marks/BookingMark";
import { useOpenWindow } from "../ui/windows/DetailLine";
import { savedDetails } from "./activityDetails";
import {
  type ActivityWindow,
  AddressLine,
  KindLine,
  NotesLine,
  WebsiteLine,
  windowOf,
} from "./ActivityLines";
import { bookedActivity, mismatchedActivity, placedActivityIds, placementTime } from "./activityRows";
import type { SavedPanelProps } from "./HotelPanel";
import { useSavedFocus } from "./useSavedFocus";
import { SavedPanelFrame } from "./SavedPanelFrame";

export default function ActivityPanel({
  actions,
  trip,
  activity,
  entries,
  busy,
  colors,
  focusVisits,
  focusField,
  close,
  remove,
  edit,
  view,
  interest,
}: SavedPanelProps) {
  const { edits } = actions;
  const { id } = activity;
  const details = savedDetails(trip, activity, edits);
  const invalid = focusField === "error" ? edits.draft(id)?.invalid : undefined;
  const window = useOpenWindow<ActivityWindow | "notes">(windowOf(invalid));
  const visits = entries
    .filter(isPlacedActivity)
    .filter((v) => placedActivityIds(v).includes(id))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const body = useSavedFocus({ focusField, focusVisits }, !!invalid);
  return (
    <SavedPanelFrame
      {...{ actions, activity, details, colors, busy, body, close, remove }}
      naming={focusField === "name" || invalid === "title"}
      inUse={visits.length ? "visits" : undefined}
    >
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
      <AddressLine details={details} window={window} disabled={busy} />
      <NotesLine details={details} window={window} disabled={busy} />
      <WebsiteLine details={details} window={window} disabled={busy} />
      <KindLine details={details} window={window} disabled={busy} />
      <div className="detail-actions">{interest}</div>
    </SavedPanelFrame>
  );
}
