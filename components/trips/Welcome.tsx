"use client";

import { useState } from "react";
import { type Account, signOut } from "@/lib/cloud";
import { message } from "../ui/message";
import type { TripsStore } from "./useTrips";
import { useWhenReady } from "../ui/hooks/useWhenReady";
import { Welcome } from "./WelcomePage";

export function OtherAccount() {
  const [error, setError] = useState("");
  return (
    <>
      <button
        className="activity-link"
        onClick={() => void signOut().catch((e: unknown) => setError(message(e)))}
      >
        Use another account
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

export function MissingTrip({
  account,
  store,
  leave,
}: {
  account: Account;
  store: TripsStore;
  leave: () => void;
}) {
  const { incoming, apply, forgetLost } = store;
  useWhenReady(incoming, (rows) => apply(rows));
  return (
    <Welcome>
      <h1>You can’t open this trip</h1>
      <p>
        It was deleted or isn’t shared with <strong>{account.email}</strong>.
      </p>
      <button
        className="primary"
        onClick={() => {
          forgetLost();
          leave();
        }}
      >
        Open my trips
      </button>
      <OtherAccount />
    </Welcome>
  );
}
