import { type ReactNode, useEffect, useRef, useState } from "react";
import { CalendarPlus, X } from "lucide-react";
import { dateRange } from "@/lib/accommodation";
import {
  differentStayDates,
  type Item,
  reusableActivities,
  type SavedActivity,
  stayOptions,
  stayStatus,
  type Trip,
} from "@/lib/model";
import { BookingMark } from "../ui/BookingMark";
import { DeleteDialogAction } from "../ui/Dialog";
import { RemoveDialog } from "../ui/RemoveDialog";
import { PausedDraftsRow } from "../planner/PausedDrafts";
import { ActivityField, ActivityFieldSet, SaveFeedback } from "./ActivityFields";
import { placementLabel } from "./activityRows";
import type { ActivityActions } from "./activityActions";

export function PanelHeader({
  title,
  close,
  remove,
  removeLabel = "Remove from itinerary",
  dirty,
  disabled,
}: {
  title: string;
  close: () => void;
  remove?: () => void;
  removeLabel?: string;
  dirty?: boolean;
  disabled: boolean;
}) {
  return (
    <>
      <header className="panel-heading">
        <h2>{title}</h2>
        {remove && <DeleteDialogAction label={removeLabel} disabled={disabled} onClick={remove} />}
        <button
          type="button"
          className="icon"
          aria-label="Close panel"
          data-hint={dirty ? "Close and keep draft" : "Close"}
          disabled={disabled}
          onClick={close}
        >
          <X size={18} />
        </button>
      </header>
      <PausedDraftsRow />
    </>
  );
}

export default function ActivityPanel({
  actions,
  trip,
  activity,
  entries,
  busy,
  focusVisits,
  focusField,
  close,
  remove,
  edit,
  view,
  interest,
}: {
  actions: ActivityActions;
  trip: Trip;
  activity: SavedActivity;
  entries: Item[];
  busy: boolean;
  focusVisits: boolean;
  focusField?: "name" | "error";
  close: () => void;
  remove: () => Promise<void>;
  edit: (visit: Item) => void;
  view: (visit: Item) => void;
  interest: ReactNode;
}) {
  const [deleting, setDeleting] = useState(false);
  const { edits } = actions;
  const id = activity.id;
  const hotel = activity.kind === "hotel";
  const stays = trip.stays.filter((s) => stayOptions(s).some((o) => o.activityId === id));
  const visits = entries
    .filter((v) => (v.options ? v.options.some((o) => o.id === id) : v.activityId === id))
    .sort((a, b) => (a.date! + a.time).localeCompare(b.date! + b.time));
  const list = useRef<HTMLDivElement>(null);
  const fields = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusVisits) list.current?.focus();
    if (focusField === "name") fields.current?.querySelector("input")?.focus();
    if (focusField === "error") {
      const invalid = fields.current?.querySelector<HTMLElement>("[aria-invalid=true]");
      (
        invalid ?? fields.current?.parentElement?.querySelector<HTMLButtonElement>(".activity-problem button")
      )?.focus();
    }
  }, [focusVisits, focusField]);
  return (
    <>
      <PanelHeader
        title={hotel ? "Hotel details" : "Activity details"}
        close={close}
        remove={() => setDeleting(true)}
        removeLabel="Delete from library"
        disabled={busy}
      />
      <SaveFeedback activity={activity} edits={edits} busy={busy} />
      <div className="form activity-fields" ref={fields}>
        <div className="panel-inputs">
          <ActivityField {...{ field: "title", trip, activity, edits }} />
          <ActivityFieldSet {...{ trip, activity, edits, interest }} />
          <div ref={list} tabIndex={-1} className="visit-list">
            {hotel ? (
              <>
                <h3>Stays · {stays.length}</h3>
                {stays.map((s) => (
                  <div className="visit-line" key={s.id}>
                    <span>
                      {dateRange(s)} · {s.comparing || s.activityId === id ? stayStatus(s) : "Backup"}
                      {differentStayDates(s, id) && (
                        <small className="booking-warning">Check booking dates</small>
                      )}
                    </span>
                    <button
                      className="activity-link"
                      onClick={() => edit(entries.find((e) => e.id === s.id)!)}
                    >
                      Edit stay
                    </button>
                  </div>
                ))}
              </>
            ) : (
              <>
                <h3>Visits · {visits.length}</h3>
                {!visits.length && <small>No visits scheduled</small>}
                {visits.map((visit) => {
                  const booked = visit.options
                    ? visit.optionBookings?.some((b) => b.activityId === id)
                    : visit.booked;
                  return (
                    <div className="visit-line" key={visit.id}>
                      <span>
                        {placementLabel(visit, true)}
                        {visit.options && (
                          <small>
                            {visit.primaryOptionId === id ? "Chosen" : "Option"} · {visit.title}
                          </small>
                        )}
                        {visit.mismatchedBookings?.some((b) => b.activityId === id) && (
                          <small className="booking-warning">Check booking time</small>
                        )}
                        {booked && (
                          <small className="is-booked">
                            <BookingMark
                              mismatch={visit.mismatchedBookings?.some((b) => b.activityId === id)}
                            />{" "}
                            Booked
                          </small>
                        )}
                      </span>
                      <button
                        className="activity-link"
                        aria-label={"Edit visit · " + placementLabel(visit, true)}
                        onClick={() => edit(visit)}
                      >
                        Edit
                      </button>
                      <button
                        className="activity-link"
                        aria-label={"View visit · " + placementLabel(visit, true)}
                        onClick={() => view(visit)}
                      >
                        View
                      </button>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </div>
        <footer>
          <button
            className="primary"
            disabled={busy || (hotel ? !!edits.draft(id) : !!edits.draft(id)?.error)}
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
          blocked={!!visits.length || !!stays.length}
          close={() => setDeleting(false)}
          remove={remove}
        >
          {stays.length > 0 ? (
            <p>Remove its stays first.</p>
          ) : (
            visits.length > 0 && <p>Remove its visits first.</p>
          )}
        </RemoveDialog>
      )}
    </>
  );
}

export function ManageGeneral({
  actions,
  trip,
  busy,
  close,
}: {
  actions: ActivityActions;
  trip: Trip;
  busy: boolean;
  close: () => void;
}) {
  const { edits } = actions;
  return (
    <>
      <PanelHeader title="Reusable activities" close={close} disabled={busy} />
      <div className="form activity-fields">
        <div className="panel-inputs">
          <small>For new visits in this trip</small>
          {reusableActivities(trip).map((activity) => (
            <div key={activity.id}>
              <div className="fields">
                <ActivityField trip={trip} activity={activity} edits={edits} field="title" />
                <ActivityField trip={trip} activity={activity} edits={edits} field="duration" />
              </div>
              <SaveFeedback activity={activity} edits={edits} busy={busy} />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
