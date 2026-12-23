"use client";

import { type ReactNode, useEffect, useState } from "react";
import { LoaderCircle, Plus } from "lucide-react";
import { askedPlace, setAddress } from "@/lib/address";
import { type Account, cloudConfigured, saveCloudTrip, signInGoogle, signOut } from "@/lib/cloud";
import { message } from "../ui/message";
import type { useAppearance } from "../planner/Appearance";
import { Dialog } from "../ui/Dialog";
import { Profile } from "./Profile";
import { TripForm } from "./TripForm";
import { Swallow } from "./TripArtwork";
import type { TripsStore } from "./useTrips";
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

export function OtherAccount() {
  const [error, setError] = useState("");
  return (
    <>
      <button className="activity-link" onClick={() => void signOut().catch((e) => setError(message(e)))}>
        Use another account
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

/** The address names a trip that is deleted, or that this account was never invited to. */
export function MissingTrip({
  account,
  store,
  leave,
}: {
  account: Account;
  store: TripsStore;
  leave: () => void;
}) {
  // An invitation opens the trip by itself, since nothing here can be disturbed.
  const { incoming, apply } = store;
  useEffect(() => {
    if (!incoming) return;
    apply(incoming);
    if (incoming.some((c) => c.trip.id === askedPlace()?.trip)) leave();
  }, [incoming, apply, leave]);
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

export function NoTrips({
  account,
  store,
  appearance,
}: {
  account: Account;
  store: TripsStore;
  appearance: ReturnType<typeof useAppearance>;
}) {
  const [profile, openProfile] = useState(false);
  const [creating, create] = useState(false);
  const [busy, setBusy] = useState(false);
  // An invitation can arrive while this page is open, but never under a half-filled form.
  const invited = !creating && store.incoming?.length ? store.incoming : undefined;
  const invitation = invited && (invited.find((c) => c.trip.id === askedPlace()?.trip) ?? invited[0]!).trip;
  return (
    <>
      <Welcome>
        <h1>No trips yet</h1>
        <p>
          Signed in as <strong>{account.email}</strong>. Email invitations must use this address.
        </p>
        {invited && invitation && (
          <button
            className="primary"
            onClick={() => {
              if (askedPlace()?.trip !== invitation.id)
                setAddress({ trip: invitation.id, section: "agenda" }, true);
              store.apply(invited);
            }}
          >
            Open {invitation.title}
          </button>
        )}
        <button className={invited ? "outline-new" : "primary"} onClick={() => create(true)}>
          <Plus size={16} aria-hidden="true" /> Create trip
        </button>
        <button className="activity-link" onClick={() => openProfile(true)}>
          Profile
        </button>
        <OtherAccount />
      </Welcome>
      {profile && (
        <Profile
          account={account}
          store={store}
          appearance={appearance}
          close={() => openProfile(false)}
          done={() => openProfile(false)}
        />
      )}
      {creating && (
        <Dialog
          title="Create a trip"
          onClose={() => {
            if (!busy) create(false);
          }}
        >
          <TripForm
            busy={busy}
            homeZone={account.settings.homeZone}
            onSave={async (trip) => {
              setBusy(true);
              store.begin();
              try {
                const saved = await saveCloudTrip(trip, null);
                store.wrote();
                setAddress({ trip: saved.trip.id, section: "agenda" }, true);
                store.setTrips([saved]);
              } finally {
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
