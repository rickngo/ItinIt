"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { LogOut } from "lucide-react";
import { type Account, type CloudTrip, saveAccountName, signOut } from "@/lib/cloud";
import { travelerPlans } from "@/lib/planning";
import { message } from "../ui/message";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { Dialog } from "../ui/Dialog";

export function AccountSettings({
  account,
  close,
  saved,
}: {
  account: Account;
  close: () => void;
  saved: (updated: Account, conflict: boolean) => void;
}) {
  const [first, setFirst] = useState(account.first);
  const [last, setLast] = useState(account.last);
  const [preferred, setPreferred] = useState(account.preferred);
  const [status, report] = useState("");
  const busy = !!status;
  const [error, setError] = useState("");
  const changed =
    first.trim() !== account.first || last.trim() !== account.last || preferred.trim() !== account.preferred;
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
  return (
    <Dialog
      title="Account settings"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <form
        className="form traveler-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (first.trim() && changed)
            void run("Saving…", async () => {
              const { updated, conflict } = await saveAccountName(account, first, last, preferred);
              saved(updated, conflict);
              if (conflict) {
                const name = [updated.first, updated.last].filter(Boolean).join(" ");
                setError(
                  "Another session saved " +
                    name +
                    (updated.preferred ? " (shown as " + updated.preferred + ")" : "") +
                    ". Cancel to keep that name or save your changes.",
                );
              }
            });
        }}
      >
        <div className="traveler-body">
          <strong>{account.email}</strong>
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
            className="activity-link footer-leading"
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
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy || !changed || !first.trim()}>
            Save name
          </button>
        </footer>
      </form>
    </Dialog>
  );
}

export function JoinedTrip({
  entry,
  busy,
  help,
  dismiss,
}: {
  entry: CloudTrip;
  busy: boolean;
  help: () => void;
  dismiss: () => void;
}) {
  const labels = useItineraryNames();
  const person = entry.trip.travelers.find((t) => t.id === entry.access.selfId);
  const booked = useMemo(
    () => person && travelerPlans(entry.trip, person.id).some((p) => p.bookings.length),
    [entry.trip, person],
  );
  if (!person) return null;
  return (
    <div className="joined-trip">
      <div role="status">
        You joined as <strong>{labels.get(person.id) ?? person.name}</strong>.
        {booked && " Check group sizes for confirmed bookings."}
      </div>
      <button className="activity-link" disabled={busy} onClick={help}>
        I’m just helping plan
      </button>
      <button className="outline-new" disabled={busy} onClick={dismiss}>
        Got it
      </button>
    </div>
  );
}

export function AccountLinks({
  entry,
  busy,
  error,
  clearError,
  cancel,
  apply,
}: {
  entry: CloudTrip;
  busy: boolean;
  error: string;
  clearError: () => void;
  cancel: () => void;
  apply: (id: string, account: string) => void;
}) {
  const [personId, selectPerson] = useState("");
  const [accountId, selectAccount] = useState("");
  const confirm = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (error && !busy && document.activeElement === document.body) confirm.current?.focus();
  }, [error, busy]);
  const profiles = entry.trip.travelers;
  const members = entry.members ?? [];
  const person = profiles.find((p) => p.id === personId);
  const account = members.find((m) => m.id === accountId);
  const before = members.find((m) => m.travelerId === personId);
  const previous = profiles.find((t) => t.id === account?.travelerId);
  const correcting = !!previous || !!before;
  return (
    <Dialog title="Link an account" onClose={cancel}>
      <div className="form traveler-form">
        <div className="traveler-body">
          <p>
            Choose a traveler and an account already on {entry.trip.title}. Plans and reservations stay with
            each traveler. Access stays the same.
          </p>
          <label>
            Traveler
            <select
              data-autofocus
              disabled={busy}
              value={personId}
              onChange={(e) => {
                clearError();
                selectPerson(e.target.value);
                selectAccount("");
              }}
            >
              <option value="">Choose a traveler</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Trip member
            <select
              disabled={busy || !person}
              value={accountId}
              onChange={(e) => {
                clearError();
                selectAccount(e.target.value);
              }}
            >
              <option value="">Choose an account</option>
              {members.map((m) => (
                <option key={m.id} value={m.id} disabled={before === m}>
                  {m.name} · {m.email}
                  {before === m && " (linked)"}
                </option>
              ))}
            </select>
          </label>
          {person && (
            <div className="link-review" aria-live="polite">
              {account && (
                <p>
                  <strong>{account.name}’s account</strong> ({account.email}) will link to traveler{" "}
                  <strong>{person.name}</strong>.
                </p>
              )}
              {before && (
                <p>
                  <strong>{before.name}’s account</strong> ({before.email}){" "}
                  {account ? "will no longer represent" : "currently represents"} traveler {person.name}.
                </p>
              )}
              {previous && (
                <p>
                  Traveler <strong>{previous.name}</strong> will be available to claim.
                </p>
              )}
              {members.length === 1 && before && <p>No other accounts have joined this trip.</p>}
            </div>
          )}
        </div>
        <footer>
          {error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
          <button disabled={busy} onClick={cancel}>
            Cancel
          </button>
          <button
            ref={confirm}
            disabled={busy || !person || !account || before === account}
            className="primary"
            onClick={() => apply(personId, accountId)}
          >
            {busy ? "Saving…" : correcting ? "Confirm changes" : "Link account"}
          </button>
        </footer>
      </div>
    </Dialog>
  );
}
