"use client";

import { dateRange } from "@/lib/stays";
import { differentStayDates, stayStatus } from "@/lib/model";
import { BookingMark } from "../ui/marks/BookingMark";
import { useOpenWindow } from "../ui/windows/useOpenWindow";
import { savedDetails } from "./activityDetails";
import { type ActivityWindow, PlaceToStayLines, windowOf } from "./ActivityLines";
import { useSavedFocus } from "./useSavedFocus";
import { invalidField, SavedPanelFrame, type SavedPanelProps } from "./SavedPanelFrame";
import { sure } from "@/lib/sure";

export function PlaceToStayPanel(props: SavedPanelProps) {
  const { actions, trip, activity, items, busy, focusField, edit } = props;
  const { id } = activity;
  const details = savedDetails(trip, activity, actions.edits);
  const invalid = invalidField(props);
  const part = focusField === "region" || focusField === "subRegion" ? focusField : undefined;
  const startWindow =
    focusField === "price" ||
    invalid === "nightlyAmount" ||
    invalid === "nightlyCurrency" ||
    invalid === "nightlyFees"
      ? "price"
      : focusField === "cancellation" || invalid === "cancellationPolicy"
        ? "cancellation"
        : focusField === "address"
          ? "address"
          : windowOf(invalid ?? part);
  const window = useOpenWindow<ActivityWindow | "notes" | "times" | "price" | "cancellation">(startWindow);
  const stays = trip.stays
    .filter((s) => s.options.some((o) => o.activityId === id))
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  const body = useSavedFocus({ focusField }, !!invalid);
  return (
    <SavedPanelFrame panel={props} details={details} body={body}>
      {stays.length > 0 && (
        <ul className="detail-list" aria-label="Stays">
          {stays.map((stay) => {
            const booked = stay.bookings.some((b) => b.activityId === id);
            const mismatch = !!differentStayDates(stay, id);
            const status =
              !stay.primaryActivityId || stay.primaryActivityId === id ? stayStatus(stay) : "Backup";
            return (
              <li key={stay.id}>
                <button
                  type="button"
                  className="detail-item"
                  aria-label={"Open stay · " + dateRange(stay) + " · " + status}
                  onClick={() => edit(sure(items.find((e) => e.id === stay.id)))}
                >
                  {booked && <BookingMark mismatch={mismatch} />}
                  <strong>{dateRange(stay)}</strong>
                  <span>
                    {status}
                    {mismatch && <small className="booking-warning">Check booking dates</small>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <PlaceToStayLines details={details} window={window} disabled={busy} first={part} />
    </SavedPanelFrame>
  );
}
