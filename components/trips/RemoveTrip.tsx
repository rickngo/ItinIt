"use client";

import { type TripId } from "@/lib/model";
import { type CloudTrip, deleteTrip, getViewLink, leaveTrip } from "@/lib/cloud";
import { Dialog } from "../ui/windows/Dialog";
import { useLoaded } from "../ui/hooks/useLoaded";
import { useTask } from "../ui/hooks/useTask";

export function RemoveTrip({
  cloudTrip,
  close,
  prepare,
  removed,
}: {
  cloudTrip: CloudTrip;
  close: () => void;
  /** Loads what is shown afterwards, before anything is lost. */
  prepare: () => Promise<TripId | undefined>;
  removed: (next?: TripId) => void;
}) {
  const { trip, members = [] } = cloudTrip;
  const owner = cloudTrip.role === "owner";
  const link = useLoaded(() => getViewLink(trip.id), owner);
  const { busy, error, run } = useTask();
  const problem = link.error || error;
  const known = !owner || link.value !== undefined;
  const people = members.slice(1).map(({ name, email }) => name + " (" + email + ")");
  if (link.value) people.push("Anyone with the view link");
  const remove = () =>
    run(async () => {
      const next = await prepare();
      await (owner ? deleteTrip : leaveTrip)(trip.id);
      removed(next);
    });
  return (
    <Dialog
      title={owner ? "Delete trip?" : "Leave trip?"}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="form">
        {owner ? (
          <p>
            Delete <strong>{trip.title}</strong> with all its plans, stays and notes? This can’t be undone.
          </p>
        ) : (
          <p>
            Leave <strong>{trip.title}</strong>? Your traveler and plans stay. You’ll need the invite link to
            come back.
          </p>
        )}
        {known && people.length > 0 && (
          <div className="losing-access">
            <strong>These people lose access</strong>
            <ul>
              {people.map((person) => (
                <li key={person}>{person}</li>
              ))}
            </ul>
          </div>
        )}
        {problem && (
          <p role="alert" className="error">
            {problem}
          </p>
        )}
        <footer>
          <button className="outline-new" data-autofocus disabled={busy} onClick={close}>
            Cancel
          </button>
          {!known && problem ? (
            <button className="primary" onClick={link.again}>
              Try again
            </button>
          ) : (
            <button className="danger confirm-delete" disabled={busy || !known} onClick={() => void remove()}>
              {owner ? "Delete permanently" : "Leave trip"}
            </button>
          )}
        </footer>
      </div>
    </Dialog>
  );
}
