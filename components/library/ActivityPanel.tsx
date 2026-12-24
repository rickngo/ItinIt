import { type ReactNode, useEffect, useRef, useState } from "react";
import { CalendarPlus, X } from "lucide-react";
import { dateRange } from "@/lib/accommodation";
import {
  differentStayDates,
  type AgendaItem,
  isPlacedActivity,
  reusableActivities,
  type SavedActivity,
  stayOptions,
  stayStatus,
  type Trip,
} from "@/lib/model";
import { BookingMark } from "../ui/BookingMark";
import { DeleteDialogAction } from "../ui/Dialog";
import { Directions } from "../ui/Directions";
import { RemoveDialog } from "../ui/RemoveDialog";
import { usePhone } from "../ui/useMedia";
import { PausedDraftsRow } from "../planner/PausedDrafts";
import { ActivityField, ActivityFieldSet, SaveFeedback } from "./ActivityFields";
import { bookedActivity, mismatchedActivity, placedActivityIds, placementLabel } from "./activityRows";
import type { ActivityActions } from "./activityActions";

export function PanelHeader({
  title,
  close,
  remove,
  removeLabel = "Remove from itinerary",
  dirty,
  disabled,
  place,
}: {
  title: string;
  close: () => void;
  remove?: () => void;
  removeLabel?: string;
  dirty?: boolean;
  disabled: boolean;
  /** Where the visit is. A phone offers the way there. */
  place?: { name: string; address?: string };
}) {
  const phone = usePhone();
  return (
    <>
      <header className="panel-heading">
        <h2>{title}</h2>
        {phone && place && <Directions icon className="icon" name={place.name} address={place.address} />}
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
  entries: AgendaItem[];
  busy: boolean;
  focusVisits: boolean;
  focusField?: "name" | "error";
  close: () => void;
  remove: () => Promise<void>;
  edit: (visit: AgendaItem) => void;
  view: (visit: AgendaItem) => void;
  interest: ReactNode;
}) {
  const [deleting, setDeleting] = useState(false);
  const { edits } = actions;
  const id = activity.id;
  const hotel = activity.kind === "hotel";
  const stays = trip.stays.filter((s) => stayOptions(s).some((o) => o.activityId === id));
  const visits = entries
    .filter(isPlacedActivity)
    .filter((v) => placedActivityIds(v).includes(id))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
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
        place={activity}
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
                  const mismatch = mismatchedActivity(visit, id);
                  return (
                    <div className="visit-line" key={visit.id}>
                      <span>
                        {placementLabel(visit, true)}
                        {visit.kind === "visit" && visit.options && (
                          <small>
                            {visit.primaryOptionId === id ? "Chosen" : "Option"} · {visit.title}
                          </small>
                        )}
                        {mismatch && <small className="booking-warning">Check booking time</small>}
                        {bookedActivity(visit, id) && (
                          <small className="is-booked">
                            <BookingMark mismatch={mismatch} /> Booked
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
