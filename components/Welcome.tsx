"use client";
import { useState, type ReactNode } from "react";
import { LoaderCircle, Plus } from "lucide-react";
import { cloudConfigured, saveCloudTrip, signInGoogle, signOut, type Account } from "@/lib/cloud";
import { Dialog, TripForm } from "./Forms";
import { Swallow } from "./TripArtwork";
import type { TripsStore } from "./useTrips";
import "./welcome.css";

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Please try again.");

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

export function SignIn() {
  const [error, setError] = useState("");
  return (
    <Welcome>
      <h1>Plan your trips together</h1>
      {cloudConfigured ? (
        <>
          <button className="primary" onClick={() => void signInGoogle().catch((e) => setError(message(e)))}>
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

export function NoTrips({ account, store }: { account: Account; store: TripsStore }) {
  const [creating, create] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // An invitation can arrive while this page is open, but never under a half-filled form.
  const invited = !creating && store.incoming?.length ? store.incoming : undefined;
  return (
    <>
      <Welcome>
        <h1>No trips yet</h1>
        <p>
          Signed in as <strong>{account.email}</strong>. Invitations must be sent to this address.
        </p>
        {invited && (
          <button className="primary" onClick={() => store.apply(invited)}>
            Open {invited[0].trip.title}
          </button>
        )}
        <button className={invited ? "outline-new" : "primary"} onClick={() => create(true)}>
          <Plus size={16} aria-hidden="true" /> Create trip
        </button>
        <button
          className="activity-link"
          onClick={() => void signOut().catch((e) => setError(message(e)))}
        >
          Use another account
        </button>
        {error && <p role="alert">{error}</p>}
      </Welcome>
      {creating && (
        <Dialog
          title="Create a trip"
          onClose={() => {
            if (!busy) create(false);
          }}
        >
          <TripForm
            busy={busy}
            onSave={async (trip) => {
              setBusy(true);
              store.lock.current = true;
              try {
                const saved = await saveCloudTrip(trip, null);
                store.wrote();
                store.setTrips([saved]);
              } finally {
                store.lock.current = false;
                setBusy(false);
                store.settle();
              }
            }}
          />
        </Dialog>
      )}
    </>
  );
}
