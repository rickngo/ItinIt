"use client";

// Every style of the planner, in the order in which one rule replaces another.
import "../library/activities.css";
import "../selection/group-edits.css";
import "../ui/marks/avatar.css";
import "../travelers/split-editor.css";
import "../travelers/travelers.css";
import "../agenda/styles/agenda.css";
import "../transport/transport.css";
import "../ui/fields/search-field.css";
import "../ui/windows/details.css";
import "../stays/stays.css";
import "../trips/welcome.css";
import "../ui/windows/no-anchors.css";

import { cloudConfigured } from "@/lib/cloud";
import { Invited } from "../trips/Invited";
import { OfflineTrip } from "../trips/OfflineTrip";
import { useOfflineShell } from "../trips/useOfflineShell";
import { useTrips } from "../trips/useTrips";
import { SignIn } from "../trips/Welcome";
import { Opening, Unavailable } from "../trips/WelcomePage";
import { useAppearance } from "./layout/Appearance";
import { OpenTrip, WithoutTrips } from "./OpenTrip";

export default function Planner() {
  const store = useTrips();
  const appearance = useAppearance(store.account);
  useOfflineShell();
  const { account, trips, offline } = store;
  if (offline) return <OfflineTrip copy={offline} design={appearance.design} />;
  if (store.error) return <Unavailable message={store.error} retry={store.open} />;
  if (!cloudConfigured) return <SignIn />;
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
