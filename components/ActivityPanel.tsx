import { useEffect, useRef, useState, type ReactNode } from "react";
import { BadgeCheck, CalendarPlus, X } from "lucide-react";
import { dateRange } from "@/lib/accommodation";
import { differentStayDates, stayOptions, stayStatus, reusableActivities, type Item, type SavedActivity, type Trip } from "@/lib/model";
import { DeleteDialogAction, Dialog } from "./Forms";
import { ActivityField, SaveFeedback } from "./ActivityFields";
import { placementLabel } from "./activityRows";
import { PausedDraftsRow } from "./PausedDrafts";
import { WebsiteLink } from "./WebsiteLink";
import type { ActivityActions } from "./ActivityCollection";
import type { Field } from "./useActivityEdits";

export function PanelHeader({
  title,
  close,
  remove,
  dirty,
  disabled,
}: {
  title: string;
  close: () => void;
  remove?: () => void;
  dirty?: boolean;
  disabled: boolean;
}) {
  return (
    <>
    <header className="panel-heading">
      <h2>{title}</h2>
      {remove && (
        <DeleteDialogAction label="Delete from library" disabled={disabled} onClick={remove} />
      )}
      <button
        type="button"
        className="icon"
        aria-label="Close panel"
        title={dirty ? "Keep draft and close" : "Close panel"}
        disabled={disabled}
        onClick={close}
      >
        <X size={17} />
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
  const [error, setError] = useState("");
  const { edits } = actions;
  const id = activity.id;
  const hotel = activity.kind === "hotel";
  const stays = trip.stays.filter(s => stayOptions(s).some(o => o.activityId === id));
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
      (invalid ?? fields.current?.parentElement?.querySelector<HTMLButtonElement>(".activity-problem button"))?.focus();
    }
  }, [focusVisits, focusField]);
  const field = (field: Field) => <ActivityField {...{ field, trip, activity, edits }} />;
  return (
    <>
      <PanelHeader
        title={hotel ? "Hotel details" : "Activity details"}
        close={close}
        remove={() => setDeleting(true)}
        disabled={busy}
      />
      <SaveFeedback activity={activity} edits={edits} busy={busy} />
      <div className="form activity-fields" ref={fields}>
        {field("title")}
        <div className="fields">
          {field("region")}
          {field("subRegion")}
        </div>
        {hotel ? <>
          {field("subcategory")}
          <div className="fields">{field("policyIn")}{field("policyOut")}</div>
          <small>Hotel policy only. Set your arrival and departure on each stay.</small>
        </> : <>
        <div className="fields">
          {field("category")}
          {field("subcategory")}
        </div>
        <div className="fields">
          {field("duration")}
          {interest}
        </div>
        <small>New visits use this duration. Existing times stay the same.</small></>}
        {field("location")}
        {field("activityNotes")}
        <details
          open={
            !!activity.website || !!edits.draft(id)?.changes.url || !!activity.categoryIds.length || !!edits.draft(id)?.changes.tags
          }
        >
          <summary>Website & custom categories</summary>
          <div className="extra">
            {field("url")}
            <WebsiteLink url={edits.values(activity).url} />
            {field("tags")}
            {trip.categories.length > 0 && (
              <div className="buttons">
                {trip.categories.map((c) => {
                  const names = edits
                    .values(activity)
                    .tags.split(",")
                    .map((s) => s.trim())
                    .filter(Boolean);
                  const selected = names.includes(c.name);
                  return (
                    <button
                      key={c.id}
                      className="filter-chip"
                      aria-pressed={selected}
                      onClick={() =>
                        edits.change(
                          activity,
                          "tags",
                          (selected ? names.filter((n) => n !== c.name) : [...names, c.name]).join(
                            ", ",
                          ),
                        )
                      }
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </details>
        <div ref={list} tabIndex={-1} className="visit-list">
          {hotel ? <>
            <h3>Stays · {stays.length}</h3>
            {stays.map(s => <div className="visit-line" key={s.id}>
              <span>{dateRange(s)} · {s.comparing || s.activityId === id ? stayStatus(s) : "Backup"}{differentStayDates(s, id) && <small className="booking-warning">Check booking dates</small>}</span>
              <button className="activity-link" onClick={() => edit(entries.find(e => e.id === s.id)!)}>Edit stay</button>
            </div>)}
          </> : <>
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
                      {visit.primaryOptionId === id ? "Chosen" : "Alternative"} · {visit.title}
                    </small>
                  )}
                  {visit.mismatchedBookings?.some(b => b.activityId === id) && <small className="booking-warning">Check booking time</small>}
                  {booked && (
                    <small className="is-booked">
                      <BadgeCheck size={13} /> Booked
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
          })}</>}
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
        <Dialog title="Delete from library" onClose={() => setDeleting(false)}>
          <div className="form">
            <p>Delete “{activity.name}” from {hotel ? "saved accommodation" : "saved activities"}?</p>
            {stays.length > 0 ? <p>Remove this hotel from its stays and comparisons first.</p> : visits.length > 0 && (
              <p>Remove its visits and suggestions first. All bookings will stay in place.</p>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <footer>
              <button disabled={busy} onClick={() => setDeleting(false)}>
                Cancel
              </button>
              <button
                className="danger confirm-delete"
                disabled={busy || !!visits.length || !!stays.length}
                onClick={async () => {
                  try {
                    await remove();
                  } catch (failure) {
                    setError(
                      failure instanceof Error ? failure.message : "Could not delete activity.",
                    );
                  }
                }}
              >
                Confirm delete
              </button>
            </footer>
          </div>
        </Dialog>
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
      <PanelHeader title="General activities" close={close} disabled={busy} />
      <div className="form activity-fields">
        <small>
          Set names and default durations for this trip. Existing visit times stay the same.
        </small>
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
    </>
  );
}
