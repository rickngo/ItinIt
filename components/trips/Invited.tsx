"use client";

import { type TripId } from "@/lib/model";
import { type ReactNode, useState } from "react";
import { askedInvite, leaveAddress, setAddress } from "@/lib/address";
import { joinTrip, readInvitation } from "@/lib/cloud";
import { useLoaded } from "../ui/hooks/useLoaded";
import { useTask } from "../ui/hooks/useTask";
import type { TripsStore } from "./useTrips";
import { SignIn } from "./SignIn";
import { OtherAccount } from "./Welcome";
import { Opening, Unavailable, Welcome } from "./WelcomePage";

export function Invited({ store, children }: { store: TripsStore; children: ReactNode }) {
  const [token, setToken] = useState(askedInvite);
  if (!token) return children;
  return <Invitation key={store.account?.id} token={token} store={store} leave={() => setToken(undefined)} />;
}

function Invitation({ token, store, leave }: { token: string; store: TripsStore; leave: () => void }) {
  const { account } = store;
  const { busy, error, run } = useTask();
  async function enter(trip: TripId) {
    const rows = await store.reload({ open: [trip] });
    setAddress({ trip, section: "agenda" }, true);
    store.apply(rows);
    leave();
  }
  const {
    value: invited,
    error: failed,
    again,
  } = useLoaded(async () => {
    const found = await readInvitation(token);
    if (!found?.trip) return found;
    await enter(found.trip);
  });
  const join = () => run(async () => enter(await joinTrip(token)));
  if (failed) return <Unavailable title="The invitation didn’t load" message={failed} retry={again} />;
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
