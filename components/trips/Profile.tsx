import { useRef, useState } from "react";
import { LogOut } from "lucide-react";
import type { AccountSettings } from "@/lib/accountSettings";
import { type Account, saveAccountName, saveAccountSettings, savePhoto, signOut } from "@/lib/cloud";
import type { useAppearance } from "../planner/Appearance";
import { squarePhoto } from "@/lib/photo";
import { airportCode } from "../transport/journeyDraft";
import { message } from "../ui/message";
import { Avatar } from "../ui/Avatar";
import { Dialog } from "../ui/Dialog";
import { DeleteAccount } from "./DeleteAccount";
import { ProfileAppearance } from "./ProfileAppearance";
import type { TripsStore } from "./useTrips";

/** Your name, home and look of the app, on every trip and device. */
export function Profile({
  account,
  store,
  appearance,
  close,
  done,
}: {
  account: Account;
  store: TripsStore;
  appearance: ReturnType<typeof useAppearance>;
  close: () => void;
  done: () => void;
}) {
  const { settings } = account;
  const [first, setFirst] = useState(account.first);
  const [last, setLast] = useState(account.last);
  const [preferred, setPreferred] = useState(account.preferred);
  const [airport, setAirport] = useState(settings.homeAirport ?? "");
  // Undefined leaves the photo alone, and null removes it.
  const [picked, pick] = useState<string | null>();
  const photo = picked === undefined ? store.photos.own : (picked ?? undefined);
  const file = useRef<HTMLInputElement>(null);
  const choosePhoto = useRef<HTMLButtonElement>(null);
  const [deleting, setDeleting] = useState(false);
  const [status, report] = useState("");
  const busy = !!status;
  const [error, setError] = useState("");
  const renamed =
    first.trim() !== account.first || last.trim() !== account.last || preferred.trim() !== account.preferred;
  const homeAirport = airport.trim();
  const moved = homeAirport !== (settings.homeAirport ?? "");
  const changed = renamed || moved || picked !== undefined;
  async function run(status: string, action: () => Promise<void>) {
    if (busy) return;
    report(status);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(message(e, "Check your connection and try again."));
    } finally {
      report("");
    }
  }
  const keep = (settings: AccountSettings) =>
    store.setAccount((current) => (current?.id === account.id ? { ...current, settings } : current));
  function rename(updated: Account) {
    store.setAccount(updated);
    store.setTrips((rows = []) =>
      rows.map((row) => ({
        ...row,
        labels: row.labels.map((l) =>
          l.id === row.access.selfId
            ? { ...l, name: updated.name, initial: Array.from(updated.last)[0]?.toUpperCase() ?? "" }
            : l,
        ),
        members: row.members?.map((m) => (m.id === updated.id ? { ...m, name: updated.name } : m)),
      })),
    );
  }
  async function save() {
    if (homeAirport && !airportCode(homeAirport)) throw Error("Enter a three-letter airport code.");
    if (picked !== undefined) {
      await savePhoto(picked);
      await store.photos.load();
      pick(undefined);
    }
    if (moved) keep(await saveAccountSettings({ homeAirport }));
    if (renamed) {
      const { updated, conflict } = await saveAccountName(account, first, last, preferred);
      rename(updated);
      if (conflict) {
        const name = [updated.first, updated.last].filter(Boolean).join(" ");
        const shown = updated.preferred ? " (shown as " + updated.preferred + ")" : "";
        throw Error(
          "Another session saved " + name + shown + ". Cancel to keep that name or save your changes.",
        );
      }
    }
    done();
  }
  if (deleting)
    return (
      <DeleteAccount
        account={account}
        trips={store.trips ?? []}
        refresh={async () => store.apply(await store.reload())}
        close={() => setDeleting(false)}
      />
    );
  return (
    <Dialog
      title="Profile"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <form
        className="form traveler-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (first.trim() && changed) void run("Saving…", save);
        }}
      >
        <div className="traveler-body">
          <div className="profile-person">
            <Avatar large name={preferred.trim() || first} photo={photo} />
            <div>
              <strong>{account.email}</strong>
              <div>
                <button
                  ref={choosePhoto}
                  type="button"
                  className="activity-link"
                  disabled={busy}
                  onClick={() => file.current?.click()}
                >
                  {photo ? "Change photo" : "Add photo"}
                </button>
                {photo && (
                  <button
                    type="button"
                    className="activity-link"
                    aria-label="Remove photo"
                    disabled={busy}
                    onClick={() => {
                      pick(store.photos.own ? null : undefined);
                      choosePhoto.current?.focus();
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
              <input
                ref={file}
                type="file"
                accept="image/*"
                hidden
                aria-label="Photo"
                onChange={(e) => {
                  const chosen = e.target.files?.[0];
                  // Choosing the same file again counts too.
                  e.target.value = "";
                  if (chosen) void run("Opening…", async () => pick(await squarePhoto(chosen)));
                }}
              />
            </div>
            <button
              type="button"
              className="activity-link"
              disabled={busy || changed}
              onClick={() =>
                void run("Signing out…", async () => {
                  await signOut();
                  // Whoever signs in next starts at their own trips.
                  window.location.replace("/");
                })
              }
            >
              <LogOut size={16} />
              Sign out
            </button>
          </div>
          <div className="fields">
            <label>
              First name
              <input
                data-autofocus
                required
                autoComplete="given-name"
                value={first}
                disabled={busy}
                onChange={(e) => setFirst(e.target.value)}
              />
            </label>
            <label>
              Last name (optional)
              <input
                autoComplete="family-name"
                value={last}
                disabled={busy}
                onChange={(e) => setLast(e.target.value)}
              />
            </label>
          </div>
          <label>
            Preferred display name (optional)
            <input
              autoComplete="nickname"
              placeholder={first.trim()}
              value={preferred}
              disabled={busy}
              onChange={(e) => setPreferred(e.target.value)}
            />
          </label>
          <p>
            You’ll appear as <strong>{preferred.trim() || first.trim() || "…"}</strong>.
          </p>
          <label>
            Home airport for new flights (optional)
            <input
              placeholder="YEG"
              maxLength={3}
              value={airport}
              disabled={busy}
              onChange={(e) => setAirport(e.target.value.toUpperCase())}
            />
          </label>
          <ProfileAppearance appearance={appearance} saved={keep} />
        </div>
        <footer>
          {busy && <span role="status">{status}</span>}
          {error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
          <button
            type="button"
            className="danger footer-leading"
            disabled={busy || changed}
            onClick={() => setDeleting(true)}
          >
            Delete account
          </button>
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy || !changed || !first.trim()}>
            Save changes
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
