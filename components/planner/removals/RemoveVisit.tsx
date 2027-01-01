"use client";

import { itemTitle, type PlacedActivity, travelerNames } from "@/lib/model";
import { RemoveDialog } from "../../ui/windows/RemoveDialog";
import { useParents } from "../../visits/useParents";
import type { Planner } from "../usePlanner";

export function RemoveVisit({
  view: { labels, trip },
  saving: { busy },
  changes: { removeVisit },
  placed,
  close,
}: Pick<Planner, "view" | "saving" | "changes"> & { placed: PlacedActivity; close: () => void }) {
  const { inside } = useParents(trip, placed.id);
  const quick = !!placed.itineraryOnly;
  return (
    <RemoveDialog
      name={itemTitle(placed)}
      verb={quick ? "Delete" : "Remove"}
      busy={busy}
      close={close}
      remove={async () => {
        close();
        await removeVisit(placed);
      }}
    >
      {placed.kind === "visit" && placed.unusualAttendance && (
        <p>Removes the linked visit for {travelerNames(trip, placed.attendeeIds, undefined, labels)}.</p>
      )}
      {inside.length > 0 && <p>The activities inside stay on the calendar.</p>}
      {quick && <p>It isn’t saved anywhere else.</p>}
      {placed.booked && <p>Your booking won’t be canceled.</p>}
    </RemoveDialog>
  );
}
