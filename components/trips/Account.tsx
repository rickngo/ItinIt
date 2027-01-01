"use client";

import type { TravelerId, AccountId } from "@/lib/model";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CloudTrip } from "@/lib/cloud";
import { travelerPlans } from "@/lib/planning";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { Dialog } from "../ui/windows/Dialog";

export function JoinedTrip({
  cloudTrip,
  busy,
  help,
  dismiss,
}: {
  cloudTrip: CloudTrip;
  busy: boolean;
  help: () => void;
  dismiss: () => void;
}) {
  const labels = useItineraryNames();
  const person = cloudTrip.trip.travelers.find((t) => t.id === cloudTrip.access.selfId);
  const booked = useMemo(
    () => person && travelerPlans(cloudTrip.trip, person.id).some((p) => p.bookings.length),
    [cloudTrip.trip, person],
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

function useRetryFocus(failed: boolean) {
  const button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (failed && document.activeElement === document.body) button.current?.focus();
  }, [failed]);
  return button;
}

export function AccountLinks({
  cloudTrip,
  busy,
  error,
  clearError,
  cancel,
  apply,
}: {
  cloudTrip: CloudTrip;
  busy: boolean;
  error: string;
  clearError: () => void;
  cancel: () => void;
  apply: (id: TravelerId, account: AccountId) => void;
}) {
  const [personId, selectPerson] = useState("");
  const [accountId, selectAccount] = useState("");
  const confirm = useRetryFocus(!!error && !busy);
  const profiles = cloudTrip.trip.travelers;
  const members = cloudTrip.members ?? [];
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
            Choose a traveler and an account already on {cloudTrip.trip.title}. Plans and reservations stay
            with each traveler. Access stays the same.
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
          <button className="outline-new" disabled={busy} onClick={cancel}>
            Cancel
          </button>
          <button
            ref={confirm}
            disabled={busy || !person || !account || before === account}
            className="primary"
            onClick={() => person && account && apply(person.id, account.id)}
          >
            {busy ? "Saving…" : correcting ? "Confirm changes" : "Link account"}
          </button>
        </footer>
      </div>
    </Dialog>
  );
}
