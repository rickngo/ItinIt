import { reusableActivities, type Trip } from "@/lib/model";
import { ActivityField, SaveFeedback } from "./ActivityFields";
import type { ActivityActions } from "./activityActions";
import { PanelHeader } from "./PanelHeader";

/** The names and usual durations of breaks and other routines. */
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
