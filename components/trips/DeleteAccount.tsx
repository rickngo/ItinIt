import { useState } from "react";
import { type Account, deleteAccount, type ListedTrip } from "@/lib/cloud";
import { eraseDevice } from "@/lib/storage";
import { Dialog } from "../ui/windows/Dialog";
import { useTask } from "../ui/hooks/useTask";
import { firstOf } from "@/lib/sure";

export function DeleteAccount({
  account,
  trips,
  refresh,
  close,
}: {
  account: Account;
  trips: ListedTrip[];
  refresh: () => Promise<void>;
  close: () => void;
}) {
  const owned = trips
    .filter((t) => t.role === "owner")
    .map(({ trip, members = [] }) => ({ trip, friends: members.filter((m) => m.id !== account.id) }));
  const shared = owned.filter((t) => t.friends.length);
  const alone = owned.filter((t) => !t.friends.length);
  const [chosen, choose] = useState<Record<string, string>>({});
  const heir = ({ trip, friends }: (typeof owned)[number]) =>
    (friends.find((f) => f.id === chosen[trip.id]) ?? firstOf(friends)).id;
  const { busy, error, run } = useTask();
  const remove = () =>
    run(async () => {
      try {
        await deleteAccount(Object.fromEntries(shared.map((t) => [t.trip.id, heir(t)])));
      } catch (e) {
        await refresh().catch(() => {});
        throw e;
      }
      eraseDevice();
      window.location.replace("/");
    });
  return (
    <Dialog
      title="Delete account?"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="form">
        <p>
          Delete the account for <strong>{account.email}</strong>? This can’t be undone.
        </p>
        {!!shared.length && (
          <div className="settings-group" role="group" aria-labelledby="heirs-heading">
            <h3 id="heirs-heading">Choose who takes over</h3>
            {shared.map((t) => (
              <label key={t.trip.id} className="settings-row">
                <span>{t.trip.title}</span>
                <select
                  aria-label={"New owner of " + t.trip.title}
                  disabled={busy}
                  value={heir(t)}
                  onChange={(e) => choose({ ...chosen, [t.trip.id]: e.target.value })}
                >
                  {t.friends.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name + " · " + f.email}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        )}
        {!!alone.length && (
          <div className="losing-access">
            <strong>These trips are deleted</strong>
            <ul>
              {alone.map(({ trip }) => (
                <li key={trip.id}>{trip.title}</li>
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
          <button className="outline-new" data-autofocus disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="danger confirm-delete" disabled={busy} onClick={() => void remove()}>
            Delete permanently
          </button>
        </footer>
      </div>
    </Dialog>
  );
}
