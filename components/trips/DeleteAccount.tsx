import { useState } from "react";
import { type Account, type CloudTrip, deleteAccount } from "@/lib/cloud";
import { message } from "../ui/message";
import { Dialog } from "../ui/Dialog";

/** Deleting your account. Each trip that a friend joined passes to one of them first. */
export function DeleteAccount({
  account,
  trips,
  refresh,
  close,
}: {
  account: Account;
  trips: CloudTrip[];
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
    (friends.find((f) => f.id === chosen[trip.id]) ?? friends[0]!).id;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await deleteAccount(Object.fromEntries(shared.map((t) => [t.trip.id, heir(t)])));
      try {
        for (const key of Object.keys(localStorage))
          if (key.startsWith("itinit.")) localStorage.removeItem(key);
      } catch {
        // Then nothing was kept on this device either.
      }
      window.location.replace("/");
    } catch (e) {
      setError(message(e));
      // Somebody may have joined or left.
      await refresh().catch(() => {});
      setBusy(false);
    }
  }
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
          <button data-autofocus disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="confirm-delete" disabled={busy} onClick={() => void remove()}>
            Delete permanently
          </button>
        </footer>
      </div>
    </Dialog>
  );
}
