import { useState } from "react";
import { LogOut } from "lucide-react";
import type { AccountSettings } from "@/lib/accountSettings";
import { type Account, saveAccountName, saveAccountSettings, signOut } from "@/lib/cloud";
import { isTimeZone } from "@/lib/timeZones";
import type { useAppearance } from "../planner/Appearance";
import { airportCode } from "../transport/journeyDraft";
import { useAirportZones } from "../transport/useAirportZones";
import { message } from "../ui/message";
import { Dialog } from "../ui/Dialog";
import { TimeZoneField } from "../ui/TimeZoneField";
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
  const [zone, setZone] = useState(settings.homeZone ?? "");
  const [deleting, setDeleting] = useState(false);
  const [status, report] = useState("");
  const busy = !!status;
  const [error, setError] = useState("");
  const { airportZone } = useAirportZones(arrived);
  function arrived() {
    if (!zone) setZone(airportZone(airport));
  }
  const renamed =
    first.trim() !== account.first || last.trim() !== account.last || preferred.trim() !== account.preferred;
  const home = { homeAirport: airport.trim(), homeZone: zone.trim() };
  const moved =
    home.homeAirport !== (settings.homeAirport ?? "") || home.homeZone !== (settings.homeZone ?? "");
  const changed = renamed || moved;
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
    if (home.homeAirport && !airportCode(home.homeAirport)) throw Error("Enter a three-letter airport code.");
    if (home.homeZone && !isTimeZone(home.homeZone)) throw Error("Choose a valid home time zone.");
    if (moved) keep(await saveAccountSettings(home));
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
          <div className="settings-row">
            <strong>{account.email}</strong>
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
          <div className="settings-group" role="group" aria-labelledby="home-heading">
            <h3 id="home-heading">For new trips and flights</h3>
            <div className="fields">
              <label>
                Home airport
                <input
                  placeholder="YEG"
                  maxLength={3}
                  value={airport}
                  disabled={busy}
                  onChange={(e) => {
                    const code = e.target.value.toUpperCase();
                    setAirport(code);
                    if (!zone) setZone(airportZone(code));
                  }}
                />
              </label>
              <TimeZoneField label="Home time zone" optional value={zone} onChange={setZone} />
            </div>
          </div>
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
