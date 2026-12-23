"use client";

import { type ReactNode, useEffect, useEffectEvent, useState } from "react";
import { askedInvite, leaveAddress, setAddress } from "@/lib/address";
import { type InvitedTrip, joinTrip, readInvitation } from "@/lib/cloud";
import { message } from "../ui/message";
import type { TripsStore } from "./useTrips";
import { Opening, OtherAccount, SignIn, Unavailable, Welcome } from "./Welcome";

/** Shows the app, or first the invite link that was opened. */
export function Invited({ store, children }: { store: TripsStore; children: ReactNode }) {
  const [token, setToken] = useState(askedInvite);
  if (!token) return children;
  // Whether somebody is already on the trip depends on the account.
  return <Invitation key={store.account?.id} token={token} store={store} leave={() => setToken(undefined)} />;
}

function Invitation({ token, store, leave }: { token: string; store: TripsStore; leave: () => void }) {
  const { account } = store;
  const [invited, setInvited] = useState<InvitedTrip | null>();
  const [failed, setFailed] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function enter(trip: string) {
    const rows = await store.reload();
    setAddress({ trip, section: "agenda" }, true);
    store.apply(rows);
    leave();
  }
  const load = () =>
    readInvitation(token)
      .then((found) => (found?.trip ? enter(found.trip) : setInvited(found)))
      .catch((e) => setFailed(message(e)));
  const start = useEffectEvent(load);
  useEffect(() => void start(), []);
  async function join() {
    setBusy(true);
    setError("");
    try {
      await enter(await joinTrip(token));
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }
  if (failed)
    return (
      <Unavailable
        title="The invitation didn’t load"
        message={failed}
        retry={() => {
          setFailed("");
          void load();
        }}
      />
    );
  if (invited === undefined) return <Opening />;
  if (!invited)
    return (
      <Welcome>
        <h1>This invite link no longer works</h1>
        <p>Ask for a new one.</p>
        <button
          className="primary"
          onClick={() => {
            leaveAddress();
            leave();
          }}
        >
          Open my trips
        </button>
      </Welcome>
    );
  const title = "Join " + invited.title;
  if (!account) return <SignIn title={title} />;
  return (
    <Welcome>
      <h1>{title}</h1>
      <p>
        Signed in as <strong>{account.email}</strong>.
      </p>
      <button className="primary" disabled={busy} onClick={() => void join()}>
        Join trip
      </button>
      <OtherAccount />
      {error && <p role="alert">{error}</p>}
    </Welcome>
  );
}
