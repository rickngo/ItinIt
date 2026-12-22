"use client";

import { useCallback, useEffect, useState } from "react";
import { type Account, type CloudTrip, deleteTrip, getViewLink, leaveTrip, listEditors } from "@/lib/cloud";
import { message } from "../ui/message";
import { Dialog } from "../ui/Dialog";

/** Deleting a trip as its owner, or leaving one as an editor. Neither can be undone. */
export function RemoveTrip({
  entry,
  account,
  close,
  removed,
}: {
  entry: CloudTrip;
  account: Account;
  close: () => void;
  removed: (id: string) => void;
}) {
  const { trip, members = [] } = entry;
  const owner = entry.role === "owner";
  // Name everyone who loses access before the button can be used.
  const [people, setPeople] = useState<string[] | undefined>(owner ? undefined : []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const check = useCallback(
    () =>
      Promise.all([listEditors(trip.id), getViewLink(trip.id)]).then(
        ([editors, link]) =>
          setPeople([
            ...editors.map(({ email, accepted }) => {
              const name = members.find((m) => m.email.toLowerCase() === email)?.name;
              return name ? name + " (" + email + ")" : email + (accepted ? "" : " (invited)");
            }),
            ...(link ? ["Anyone with the view link"] : []),
          ]),
        (e) => setError(message(e)),
      ),
    [trip.id, members],
  );
  useEffect(() => {
    if (owner) void check();
  }, [owner, check]);
  async function remove() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await (owner ? deleteTrip : leaveTrip)(trip.id);
      removed(trip.id);
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }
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
            Leave <strong>{trip.title}</strong>? Your traveler and plans stay. The owner has to invite{" "}
            {account.email} again for you to come back.
          </p>
        )}
        {!!people?.length && (
          <div className="losing-access">
            <strong>These people lose access</strong>
            <ul>
              {people.map((person) => (
                <li key={person}>{person}</li>
              ))}
            </ul>
          </div>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <footer>
          <button data-autofocus disabled={busy} onClick={close}>
            Cancel
          </button>
          {!people && error ? (
            <button
              className="primary"
              onClick={() => {
                setError("");
                void check();
              }}
            >
              Try again
            </button>
          ) : (
            <button className="confirm-delete" disabled={busy || !people} onClick={() => void remove()}>
              {owner ? "Delete permanently" : "Leave trip"}
            </button>
          )}
        </footer>
      </div>
    </Dialog>
  );
}
