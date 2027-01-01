"use client";

import { type ReactNode, useState } from "react";
import { catchError, type ErrorInfo } from "next/error";
import { Plus } from "lucide-react";
import { attempt } from "../ui/attempt";
import { askedPlace, setAddress } from "@/lib/address";
import { type Account, type ClosedTrip, createCloudTrip, isOpened } from "@/lib/cloud";
import type { useAppearance } from "../planner/layout/Appearance";
import { useProblem } from "../ui/hooks/useProblem";
import { usePreload } from "../ui/hooks/usePreload";
import { useTask } from "../ui/hooks/useTask";
import { later } from "../ui/later";
import { DialogProblem } from "../ui/windows/Part";
import type { TripsStore } from "./useTrips";
import { keepOfflineShell } from "./offlineShell";
import { OtherAccount } from "./Welcome";
import { Welcome } from "./WelcomePage";

const NewTrip = later(async () => (await import("./NewTrip")).NewTrip, {
  problem: (problem, { onClose }) => <DialogProblem close={onClose} {...problem} />,
});
const Profile = later(async () => (await import("./Profile")).Profile, {
  problem: (problem, { close }) => <DialogProblem close={close} {...problem} />,
});
async function loadWindows() {
  await Promise.all([NewTrip.preload(), Profile.preload()]);
  await keepOfflineShell();
}

export type StartProps = {
  account: Account;
  store: TripsStore;
  appearance: ReturnType<typeof useAppearance>;
  created?: () => void;
};

/** What somebody can do without an open trip. */
function StartPage({
  account,
  store,
  appearance,
  created,
  children,
}: StartProps & { children: (create: () => void, creating: boolean) => ReactNode }) {
  const [profile, openProfile] = useState(false);
  const [creating, create] = useState(false);
  const [busy, setBusy] = useState(false);
  usePreload(loadWindows);
  return (
    <>
      <Welcome>
        {children(() => create(true), creating)}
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
        <NewTrip
          account={account}
          busy={busy}
          onClose={() => {
            if (!busy) create(false);
          }}
          onSave={async (trip) => {
            setBusy(true);
            store.begin();
            await attempt(
              async () => {
                const saved = await createCloudTrip(trip);
                store.wrote();
                setAddress({ trip: saved.trip.id, section: "agenda" }, true);
                store.setTrips((trips) => [saved, ...trips]);
                created?.();
              },
              {
                done: () => {
                  setBusy(false);
                  store.settle();
                },
              },
            );
          }}
        />
      )}
    </>
  );
}

function CreateTrip({ create, quiet }: { create: () => void; quiet?: boolean }) {
  return (
    <button className={quiet ? "outline-new" : "primary"} onClick={create}>
      <Plus size={16} aria-hidden="true" /> Create trip
    </button>
  );
}

export function NoTrips(props: StartProps) {
  const { account, store } = props;
  const { incoming, apply } = store;
  return (
    <StartPage {...props}>
      {(create, creating) => {
        const invited = !creating && incoming?.length ? incoming : undefined;
        const opened = invited?.filter(isOpened);
        const invitation = (opened?.find((c) => c.trip.id === askedPlace()?.trip) ?? opened?.[0])?.trip;
        return (
          <>
            <h1>No trips yet</h1>
            <p>
              Signed in as <strong>{account.email}</strong>.
            </p>
            {invited && invitation && (
              <button
                className="primary"
                onClick={() => {
                  if (askedPlace()?.trip !== invitation.id)
                    setAddress({ trip: invitation.id, section: "agenda" }, true);
                  apply(invited);
                }}
              >
                Open {invitation.title}
              </button>
            )}
            <CreateTrip create={create} quiet={!!invited} />
          </>
        );
      }}
    </StartPage>
  );
}

export type OtherTrip = { title: string; open: () => void };
type TripToOpen = { title: string; open: () => Promise<void> };

const reasons = {
  damaged: (title: string) => ({ heading: `“${title}” is damaged`, text: "It can’t be opened." }),
  browser: (title: string) => ({
    heading: "Update your browser",
    text: `It doesn’t know a time zone in “${title}”. The trip is fine.`,
  }),
  app: (title: string) => ({ heading: "ItinIt was updated", text: `Reload the page to open “${title}”.` }),
};

export function ClosedTripPage({
  trip,
  other,
  retry,
  ...start
}: StartProps & { trip: ClosedTrip; other?: OtherTrip; retry: () => void }) {
  const { heading, text } = reasons[trip.reason](trip.title);
  return (
    <StartPage {...start}>
      {(create) => (
        <>
          <h1>{heading}</h1>
          <p>{text}</p>
          {other ? (
            <button className="primary" onClick={other.open}>
              Open {other.title}
            </button>
          ) : (
            <CreateTrip create={create} />
          )}
          <button
            className="outline-new"
            onClick={trip.reason === "app" ? () => window.location.reload() : retry}
          >
            {trip.reason === "app" ? "Reload" : "Try again"}
          </button>
        </>
      )}
    </StartPage>
  );
}

const CrashedTripPage = ({ other, error, ...start }: StartProps & { other?: TripToOpen; error: unknown }) => {
  useProblem("The planner", error);
  const { busy, error: failed, run } = useTask();
  return (
    <StartPage {...start}>
      {(create) => (
        <>
          <h1>Something went wrong</h1>
          <p>A change you just made may not be saved.</p>
          <button className="primary" onClick={() => window.location.reload()}>
            Try again
          </button>
          {other ? (
            <button className="outline-new" disabled={busy} onClick={() => void run(other.open)}>
              Open {other.title}
            </button>
          ) : (
            <CreateTrip create={create} quiet />
          )}
          {failed && <p role="alert">{failed}</p>}
        </>
      )}
    </StartPage>
  );
};

/** Keeps a crash caused by one trip away from the others. */
export const TripPart = catchError(
  ({ other, ...start }: StartProps & { other?: TripToOpen }, { error, reset }: ErrorInfo) => (
    <CrashedTripPage
      {...start}
      error={error}
      other={
        other && {
          ...other,
          open: async () => {
            await other.open();
            reset();
          },
        }
      }
      created={reset}
    />
  ),
);
