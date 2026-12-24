"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { CalendarPlus, StickyNote } from "lucide-react";
import { dateRange } from "@/lib/accommodation";
import {
  type AgendaItem,
  differentStayDates,
  type SavedActivity,
  stayOptions,
  stayStatus,
  type Trip,
} from "@/lib/model";
import { BookingMark } from "../ui/BookingMark";
import type { Palette } from "../ui/CategoryColors";
import { DetailLine, RemoveLine, useOpenWindow } from "../ui/DetailLine";
import { RemoveDialog } from "../ui/RemoveDialog";
import type { ActivityActions } from "./activityActions";
import { savedDetails } from "./activityDetails";
import { EditProblem } from "./ActivityFields";
import {
  ActivityNotesWindow,
  type ActivityWindow,
  AddressLine,
  KindLine,
  PolicyLine,
  WebsiteLine,
  windowOf,
} from "./ActivityLines";
import { NameHeading } from "./NameHeading";
import { PanelHeader } from "./PanelHeader";

export type SavedPanelProps = {
  actions: ActivityActions;
  trip: Trip;
  activity: SavedActivity;
  entries: AgendaItem[];
  busy: boolean;
  colors: Palette;
  focusVisits: boolean;
  focusField?: "name" | "error";
  close: () => void;
  remove: () => Promise<void>;
  edit: (entry: AgendaItem) => void;
  view: (entry: AgendaItem) => void;
  interest: ReactNode;
};

/** A saved hotel: the same lines as for a stay, with its stays in place of the dates. */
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
}: SavedPanelProps) {
  const [deleting, setDeleting] = useState(false);
  const { edits } = actions;
  const { id } = activity;
  const details = savedDetails(trip, activity, edits);
  const { values } = details;
  const invalid = focusField === "error" ? edits.draft(id)?.invalid : undefined;
  const window = useOpenWindow<ActivityWindow | "notes" | "times">(windowOf(invalid));
  const stays = trip.stays
    .filter((s) => stayOptions(s).some((o) => o.activityId === id))
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusField === "error" && !invalid)
      body.current?.querySelector<HTMLElement>(".activity-problem button")?.focus();
  }, [focusField, invalid]);
  return (
    <>
      <PanelHeader
        title={
          <NameHeading
            name={values.title.trim() || activity.name}
            kind="hotel"
            subcategory={activity.subcategory}
            colors={colors}
            disabled={busy}
            editing={focusField === "name" || invalid === "title"}
            rename={(name) => details.change({ title: name })}
          />
        }
        close={close}
        disabled={busy}
      />
      <div className="form" ref={body}>
        <div className="panel-inputs">
          <div className="detail-lines">
            {stays.length > 0 && (
              <ul className="detail-list" aria-label="Stays">
                {stays.map((stay) => {
                  const booked = stay.bookings.some((b) => b.activityId === id);
                  const mismatch = !!differentStayDates(stay, id);
                  const status = stay.comparing || stay.activityId === id ? stayStatus(stay) : "Backup";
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
            <AddressLine details={details} window={window} disabled={busy} />
            <PolicyLine details={details} window={window} disabled={busy} />
            <DetailLine
              label="Notes"
              icon={<StickyNote size={16} />}
              text={values.activityNotes.trim()}
              expanded={window.name === "notes"}
              disabled={busy}
              onOpen={() => window.open("notes")}
            >
              {window.name === "notes" && <ActivityNotesWindow details={details} close={window.close} />}
            </DetailLine>
            <WebsiteLine details={details} window={window} disabled={busy} />
            <KindLine details={details} window={window} disabled={busy} />
            <RemoveLine words="Delete from library" disabled={busy} remove={() => setDeleting(true)} />
          </div>
        </div>
        <footer>
          <EditProblem activity={activity} edits={edits} busy={busy} />
          <button
            className="primary"
            disabled={busy || !!edits.draft(id)?.error}
            onClick={() => actions.schedule(activity)}
          >
            <CalendarPlus size={16} /> Add to itinerary
          </button>
        </footer>
      </div>
      {deleting && (
        <RemoveDialog
          verb="Delete"
          name={activity.name}
          busy={busy}
          blocked={!!stays.length}
          close={() => setDeleting(false)}
          remove={remove}
        >
          {stays.length > 0 && <p>Remove its stays first.</p>}
        </RemoveDialog>
      )}
    </>
  );
}
