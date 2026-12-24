import { type ReactNode, useEffect, useRef, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { dateRange } from "@/lib/accommodation";
import {
  type AgendaItem,
  differentStayDates,
  type SavedActivity,
  stayOptions,
  stayStatus,
  type Trip,
} from "@/lib/model";
import { RemoveDialog } from "../ui/RemoveDialog";
import { ActivityField, HotelFieldSet, SaveFeedback } from "./ActivityFields";
import type { ActivityActions } from "./activityActions";
import { PanelHeader } from "./PanelHeader";

export type SavedPanelProps = {
  actions: ActivityActions;
  trip: Trip;
  activity: SavedActivity;
  entries: AgendaItem[];
  busy: boolean;
  focusVisits: boolean;
  focusField?: "name" | "error";
  close: () => void;
  remove: () => Promise<void>;
  edit: (entry: AgendaItem) => void;
  view: (entry: AgendaItem) => void;
  interest: ReactNode;
};

/** A saved hotel, with its stays. */
export function HotelPanel({
  actions,
  trip,
  activity,
  entries,
  busy,
  focusField,
  close,
  remove,
  edit,
}: SavedPanelProps) {
  const [deleting, setDeleting] = useState(false);
  const { edits } = actions;
  const { id } = activity;
  const stays = trip.stays.filter((s) => stayOptions(s).some((o) => o.activityId === id));
  const fields = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusField !== "error") return;
    const invalid = fields.current?.querySelector<HTMLElement>("[aria-invalid=true]");
    const problem = ".activity-problem button";
    (invalid ?? fields.current?.parentElement?.querySelector<HTMLElement>(problem))?.focus();
  }, [focusField]);
  return (
    <>
      <PanelHeader
        title="Hotel details"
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
          <HotelFieldSet {...{ trip, activity, edits }} />
          <div className="visit-list">
            <h3>Stays · {stays.length}</h3>
            {stays.map((s) => (
              <div className="visit-line" key={s.id}>
                <span>
                  {dateRange(s)} · {s.comparing || s.activityId === id ? stayStatus(s) : "Backup"}
                  {differentStayDates(s, id) && (
                    <small className="booking-warning">Check booking dates</small>
                  )}
                </span>
                <button className="activity-link" onClick={() => edit(entries.find((e) => e.id === s.id)!)}>
                  Edit stay
                </button>
              </div>
            ))}
          </div>
        </div>
        <footer>
          <button
            className="primary"
            disabled={busy || !!edits.draft(id)}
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
