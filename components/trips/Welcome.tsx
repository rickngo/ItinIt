"use client";

import { type ReactNode, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { type Account, cloudConfigured, signInGoogle, signOut } from "@/lib/cloud";
import { message } from "../ui/message";
import { Swallow } from "./TripArtwork";
import type { TripsStore } from "./useTrips";
import { useWaitingTrips } from "./useWaitingTrips";
import "./welcome.css";

export function Welcome({ children }: { children: ReactNode }) {
  return (
    <main className="planner welcome">
      <div className="wordmark">
        <Swallow />
      </div>
      <div className="welcome-body">{children}</div>
    </main>
  );
}

export function Opening() {
  return (
    <Welcome>
      <p role="status" className="welcome-status">
        <LoaderCircle size={16} aria-hidden="true" /> Opening your trips…
      </p>
    </Welcome>
  );
}

export function Unavailable({
  title = "Your trips didn’t load",
  message,
  retry,
}: {
  title?: string;
  message: string;
  retry: () => void | Promise<void>;
}) {
  return (
    <Welcome>
      <h1>{title}</h1>
      <p role="alert">{message}</p>
      <button className="primary" onClick={() => void retry()}>
        Try again
      </button>
    </Welcome>
  );
}

export function SignIn({ title = "Plan your trips together" }: { title?: string }) {
  const [error, setError] = useState("");
  return (
    <Welcome>
      <h1>{title}</h1>
      {cloudConfigured ? (
        <>
          <button
            className="primary"
            onClick={() => void signInGoogle().catch((e: unknown) => setError(message(e)))}
          >
            Continue with Google
          </button>
          <small>Google’s page will show a supabase.co address. That’s expected.</small>
        </>
      ) : (
        <p>Sign-in isn’t set up on this site yet.</p>
      )}
      {error && <p role="alert">{error}</p>}
    </Welcome>
  );
}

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
  const { incoming, apply } = store;
  useWaitingTrips(incoming, false, apply);
  return (
    <Welcome>
      <h1>You can’t open this trip</h1>
      <p>
        It was deleted or isn’t shared with <strong>{account.email}</strong>.
      </p>
      <button className="primary" onClick={leave}>
        Open my trips
      </button>
      <OtherAccount />
    </Welcome>
  );
}
