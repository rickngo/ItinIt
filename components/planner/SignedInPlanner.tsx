"use client";

import { Invited } from "../trips/Invited";
import { SignIn } from "../trips/SignIn";
import { useTrips } from "../trips/useTrips";
import { Opening, Unavailable } from "../trips/WelcomePage";
import { useOnDevice } from "../ui/hooks/useOnDevice";
import { useAppearance } from "./layout/Appearance";
import { OpenTrip, WithoutTrips } from "./OpenTrip";
import { OfflineTrip } from "./parts";

function Trips() {
  const store = useTrips();
  const appearance = useAppearance(store.account);
  const { account, trips, offline } = store;
  if (offline) return <OfflineTrip copy={offline} design={appearance.design} />;
  if (store.error) return <Unavailable message={store.error} retry={store.open} />;
  if (!trips) return <Opening />;
  return (
    <Invited store={store}>
      {!account ? (
        <SignIn />
      ) : !trips.length ? (
        <WithoutTrips account={account} store={store} appearance={appearance} />
      ) : (
        <OpenTrip key={account.id} store={store} account={account} cloud={trips} appearance={appearance} />
      )}
    </Invited>
  );
}

/** The page for someone who has an account, or an invitation to make one for. */
export function SignedInPlanner() {
  return useOnDevice() ? <Trips /> : <Opening />;
}
