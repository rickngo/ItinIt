"use client";

import type { ReactNode } from "react";
import { dateRange } from "@/lib/accommodation";
import { type AgendaItem, differentStayDates, type SavedActivity, stayStatus, type Trip } from "@/lib/model";
import { BookingMark } from "../ui/marks/BookingMark";
import type { Palette } from "../ui/marks/CategoryColors";
import { useOpenWindow } from "../ui/windows/DetailLine";
import type { ActivityActions } from "./activityActions";
import { savedDetails } from "./activityDetails";
import { type ActivityWindow, HotelLines, windowOf } from "./ActivityLines";
import type { AreaPart } from "./areaPrompt";
import { useSavedFocus } from "./useSavedFocus";
import { SavedPanelFrame } from "./SavedPanelFrame";

export type SavedPanelProps = {
  actions: ActivityActions;
  trip: Trip;
  activity: SavedActivity;
  entries: AgendaItem[];
  busy: boolean;
  colors: Palette;
  focusVisits: boolean;
  focusField?: "name" | "error" | AreaPart;
  close: () => void;
  remove: () => Promise<void>;
  edit: (entry: AgendaItem) => void;
  view: (entry: AgendaItem) => void;
  interest: ReactNode;
  status: ReactNode;
};

export function HotelPanel({
  actions,
  trip,
  activity,
  entries,
  busy,
  colors,
  focusField,
  close,
  remove,
  edit,
  status,
}: SavedPanelProps) {
  const { edits } = actions;
  const { id } = activity;
  const details = savedDetails(trip, activity, edits);
  const invalid = focusField === "error" ? edits.draft(id)?.invalid : undefined;
  const part = focusField === "region" || focusField === "subRegion" ? focusField : undefined;
  const window = useOpenWindow<ActivityWindow | "notes" | "times">(windowOf(invalid ?? part));
  const stays = trip.stays
    .filter((s) => s.options.some((o) => o.activityId === id))
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  const body = useSavedFocus({ focusField }, !!invalid);
  return (
    <SavedPanelFrame
      {...{ actions, activity, details, colors, busy, body, close, remove, status }}
      naming={focusField === "name" || invalid === "title"}
      inUse={stays.length ? "stays" : undefined}
    >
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
                  className="detail-entry"
                  aria-label={"Open stay · " + dateRange(stay) + " · " + status}
                  onClick={() => edit(entries.find((e) => e.id === stay.id)!)}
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
      <HotelLines details={details} window={window} disabled={busy} first={part} />
    </SavedPanelFrame>
  );
}
