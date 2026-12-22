"use client";

// Every style of the planner, in the order in which one rule replaces another.
import "./activities.css";
import "./group-edits.css";
import "./split-editor.css";
import "./travelers.css";
import "./agenda.css";
import "./transport.css";
import "./search-field.css";
import "./accommodation.css";
import "./options.css";
import "./welcome.css";

import { cloudConfigured } from "@/lib/cloud";
import { deleteEntry } from "@/lib/planning";
import ActivityPanel, { ManageGeneral } from "./ActivityPanel";
import { AgendaView } from "./AgendaView";
import { useAppearance } from "./Appearance";
import { DraftNotice } from "./DraftNotice";
import { EditorPanels } from "./EditorPanels";
import { Hints } from "./Hints";
import { ItineraryNames } from "./ItineraryNames";
import { OfflineTrip } from "./OfflineTrip";
import { PausedDrafts } from "./PausedDrafts";
import { PlannerDialogs } from "./PlannerDialogs";
import { PlannerLibrary } from "./PlannerLibrary";
import { ProfileSwitch } from "./ProfileSwitch";
import { TripHeader } from "./TripHeader";
import { Accommodation } from "./TripLogistics";
import { TripMessages } from "./TripMessages";
import { NoTrips, Opening, SignIn, Unavailable } from "./Welcome";
import { useOfflineShell } from "./useOfflineShell";
import { type PlannerProps, usePlanner } from "./usePlanner";
import { useTrips } from "./useTrips";
export default function Planner() {
  const store = useTrips();
  const appearance = useAppearance();
  useOfflineShell();
  const { account, trips, offline } = store;
  if (offline) return <OfflineTrip copy={offline} design={appearance.design} />;
  if (store.error) return <Unavailable message={store.error} retry={store.open} />;
  if (cloudConfigured && !trips) return <Opening />;
  if (!account || !trips) return <SignIn />;
  if (!trips.length) return <NoTrips account={account} store={store} />;
  return <Workspace key={account.id} store={store} account={account} cloud={trips} appearance={appearance} />;
}

function Workspace(props: PlannerProps) {
  const planner = usePlanner(props);
  const {
    actions,
    disabled,
    edit,
    edits,
    entries,
    jump,
    labels,
    layout,
    navigate,
    openStay,
    panel,
    panelFocus,
    panels,
    persist,
    renderInterest,
    selected,
    setComparison,
    showOnAgenda,
    tab,
    travelerId,
    trip,
    workingDay,
  } = planner;
  return (
    <ItineraryNames.Provider value={labels}>
      <div className="planner" data-navigation={layout.navigation} style={layout.style}>
        <TripHeader planner={planner} />
        <Hints />
        <main className="workspace">
          <TripMessages planner={planner} />
          <PausedDrafts.Provider value={<DraftNotice planner={planner} />}>
            <div className="activity-stage">
              {tab !== "agenda" && (
                <div
                  className="collection-view"
                  onClickCapture={(event) => {
                    if (tab !== "hotel") return;
                    panelFocus.rememberStay(event.target as Element);
                  }}
                >
                  {tab === "hotel" && (
                    <Accommodation
                      key={trip.id + "/" + travelerId}
                      onDeparture={() => {
                        navigate("agenda");
                        jump(trip.endDate);
                      }}
                      workingDay={workingDay}
                      trip={trip}
                      disabled={disabled}
                      person={travelerId}
                      profiles={<ProfileSwitch planner={planner} />}
                      selected={panels.active?.initial.id}
                      comparisonRef={setComparison}
                      onEdit={(id, dates) => {
                        const existing = entries.find((i) => i.id === id)!;
                        openStay(existing.date!, undefined, existing, dates);
                      }}
                      onAdd={openStay}
                    />
                  )}
                  <PlannerLibrary planner={planner} full section={tab} />
                </div>
              )}
              <AgendaView planner={planner} />
              {selected && panel?.kind === "details" && (
                <aside
                  className="activity-panel"
                  role={selected.kind === "hotel" ? "dialog" : undefined}
                  aria-label={selected.kind === "hotel" ? "Hotel details" : "Activity details"}
                  key={selected.id}
                >
                  <ActivityPanel
                    activity={selected}
                    actions={actions}
                    trip={trip}
                    busy={disabled}
                    entries={entries}
                    focusVisits={panel.visits}
                    focusField={panel.focus}
                    close={() => panels.switchTo()}
                    interest={renderInterest(selected.id)}
                    edit={(v) => edit(v.id)}
                    view={showOnAgenda}
                    remove={async () => {
                      await persist(deleteEntry(trip, selected.id));
                      edits.discard(selected.id);
                      panels.switchTo();
                    }}
                  />
                </aside>
              )}
              {panel?.kind === "general" && (
                <aside className="activity-panel" aria-label="Reusable activities">
                  <ManageGeneral
                    trip={trip}
                    actions={actions}
                    busy={disabled}
                    close={() => panels.switchTo()}
                  />
                </aside>
              )}
              <EditorPanels planner={planner} />
            </div>
          </PausedDrafts.Provider>
        </main>
      </div>
      <PlannerDialogs planner={planner} />
    </ItineraryNames.Provider>
  );
}
