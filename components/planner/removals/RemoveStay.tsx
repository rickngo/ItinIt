"use client";

import { dateRange } from "@/lib/stays";
import type { ActivityId, StayItem } from "@/lib/model";
import { savedDetails } from "../../library/activityDetails";
import { RemoveDialog } from "../../ui/windows/RemoveDialog";
import type { Planner } from "../usePlanner";
import { sure } from "@/lib/sure";

export function RemoveStay({
  view: { trip },
  saving: { busy },
  changes: { removeVisit },
  library: { edits },
  item,
  about,
  close,
}: Pick<Planner, "view" | "saving" | "changes" | "library"> & {
  item: StayItem;
  /** The place to stay that is looked at, when several are compared. */
  about?: ActivityId;
  close: () => void;
}) {
  const stay = sure(trip.stays.find((s) => s.id === item.id));
  const nameOf = (placeToStay: ActivityId) => {
    const { activity, values } = savedDetails(trip, sure(edits.find(placeToStay)), edits);
    return values.title.trim() || activity.name;
  };
  return (
    <RemoveDialog
      name={stay.primaryActivityId ? nameOf(about ?? stay.primaryActivityId) : "stay"}
      busy={busy}
      close={close}
      remove={async () => {
        close();
        await removeVisit(item);
      }}
    >
      <p>{dateRange(stay)}</p>
      {stay.bookings.map((booking) => (
        <strong key={booking.activityId}>
          {[nameOf(booking.activityId), booking.reference].filter(Boolean).join(" · ")} · Your booking won’t
          be canceled.
        </strong>
      ))}
    </RemoveDialog>
  );
}
