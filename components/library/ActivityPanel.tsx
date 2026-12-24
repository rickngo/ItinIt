"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarPlus, CalendarSearch, StickyNote } from "lucide-react";
import { formatDate, isPlacedActivity } from "@/lib/model";
import { BookingMark } from "../ui/BookingMark";
import type { Palette } from "../ui/CategoryColors";
import { DetailLine, RemoveLine, useOpenWindow } from "../ui/DetailLine";
import { RemoveDialog } from "../ui/RemoveDialog";
import { savedDetails } from "./activityDetails";
import { EditProblem } from "./ActivityFields";
import {
  ActivityNotesWindow,
  type ActivityWindow,
  AddressLine,
  KindLine,
  WebsiteLine,
  windowOf,
} from "./ActivityLines";
import { bookedActivity, mismatchedActivity, placedActivityIds, placementLabel } from "./activityRows";
import type { SavedPanelProps } from "./HotelPanel";
import { NameHeading } from "./NameHeading";
import { PanelHeader } from "./PanelHeader";

/** A saved activity: the same lines as for a visit, with its visits in place of a day and time. */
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
}: SavedPanelProps & { colors: Palette }) {
  const [deleting, setDeleting] = useState(false);
  const { edits } = actions;
  const { id } = activity;
  const details = savedDetails(trip, activity, edits);
  const { values } = details;
  const invalid = focusField === "error" ? edits.draft(id)?.invalid : undefined;
  const window = useOpenWindow<ActivityWindow | "notes">(windowOf(invalid));
  const visits = entries
    .filter(isPlacedActivity)
    .filter((v) => placedActivityIds(v).includes(id))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusVisits) body.current?.querySelector<HTMLElement>(".detail-entry")?.focus();
    if (focusField === "error" && !invalid)
      body.current?.querySelector<HTMLElement>(".activity-problem button")?.focus();
  }, [focusVisits, focusField, invalid]);
  return (
    <>
      <PanelHeader
        title={
          <NameHeading
            name={values.title.trim() || activity.name}
            kind={activity.kind}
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
            {visits.length > 0 && (
              <ul className="detail-list" aria-label="Visits">
                {visits.map((visit) => {
                  const mismatch = mismatchedActivity(visit, id);
                  const label = placementLabel(visit, true);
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
                          {label.split(" · ")[1]}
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
            <div className="detail-actions">{interest}</div>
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
          blocked={!!visits.length}
          close={() => setDeleting(false)}
          remove={remove}
        >
          {visits.length > 0 && <p>Remove its visits first.</p>}
        </RemoveDialog>
      )}
    </>
  );
}
