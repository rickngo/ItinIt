"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { type CloudTrip, deleteTrip, getViewLink, leaveTrip } from "@/lib/cloud";
import { Dialog } from "../ui/Dialog";
import { useTask } from "../ui/useTask";

export function RemoveTrip({
  entry,
  close,
  removed,
}: {
  entry: CloudTrip;
  close: () => void;
  removed: (id: string) => void;
}) {
  const { trip, members = [] } = entry;
  const owner = entry.role === "owner";
  // Name everyone who loses access before the button can be used.
  const [link, setLink] = useState<string | undefined>(owner ? undefined : "");
  const checking = useTask();
  const { busy, error, run } = useTask();
  const problem = checking.error || error;
  const check = () => checking.run(async () => setLink(await getViewLink(trip.id)));
  const start = useEffectEvent(check);
  useEffect(() => {
    if (owner) void start();
  }, [owner]);
  const known = link !== undefined;
  const people = members.slice(1).map(({ name, email }) => name + " (" + email + ")");
  if (link) people.push("Anyone with the view link");
  const remove = () =>
    run(async () => {
      await (owner ? deleteTrip : leaveTrip)(trip.id);
      removed(trip.id);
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
          <button data-autofocus disabled={busy} onClick={close}>
            Cancel
          </button>
          {!known && problem ? (
            <button className="primary" onClick={() => void check()}>
              Try again
            </button>
          ) : (
            <button className="confirm-delete" disabled={busy || !known} onClick={() => void remove()}>
              {owner ? "Delete permanently" : "Leave trip"}
            </button>
          )}
        </footer>
      </div>
    </Dialog>
  );
}
