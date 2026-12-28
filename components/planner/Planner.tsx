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
import "../stays/accommodation.css";
import "../trips/welcome.css";

import { useMemo, useState } from "react";
import { askedPlace } from "@/lib/address";
import { cloudConfigured } from "@/lib/cloud";
import { AddingTo } from "../adding/adding";
import { AgendaView } from "./AgendaView";
import { NextUp } from "../phone/NextUp";
import { PhoneHeader } from "../phone/PhoneHeader";
import { useAppearance } from "./layout/Appearance";
import { DraftNotice } from "./drafts/DraftNotice";
import { EditorPanels } from "./panels/EditorPanels";
import { Typing } from "../ui/windows/DetailLine";
import { TripPalette } from "../ui/marks/CategoryColors";
import { ItineraryNames } from "../travelers/ItineraryNames";
import { JourneyPanel } from "./panels/JourneyPanel";
import { OfflineTrip } from "../trips/OfflineTrip";
import { PausedDrafts } from "./drafts/PausedDrafts";
import { PlacedPanel } from "./panels/PlacedPanel";
import { StayPanel } from "./panels/StayPanel";
import { PlannerAddWindow } from "./panels/PlannerAddWindow";
import { PlannerDialogs } from "./dialogs/PlannerDialogs";
import { PlannerLibrary } from "./PlannerLibrary";
import { ProfileSwitch } from "./header/ProfileSwitch";
import { RecoveryDialogs, useRecovery } from "./saving/Recovery";
import { SavedPanel } from "./panels/SavedPanel";
import { TripHeader } from "./header/TripHeader";
import { TripSections } from "./TripSections";
import { Accommodation } from "../stays/Accommodation";
import { TripMessages } from "./header/TripMessages";
import { Invited } from "../trips/Invited";
import { MissingTrip, NoTrips, Opening, SignIn, Unavailable } from "../trips/Welcome";
import { useOfflineShell } from "../trips/useOfflineShell";
import { saveStay } from "@/lib/planning";
import { closePanel, usePanelEscape } from "./panels/usePanelClose";
import { type PlannerProps, usePlanner } from "./usePlanner";
import { useTrips } from "../trips/useTrips";
import { TravelerPhotos } from "../ui/marks/Avatar";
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
        <NoTrips account={account} store={store} appearance={appearance} />
      ) : (
        <OpenTrip key={account.id} store={store} account={account} cloud={trips} appearance={appearance} />
      )}
    </Invited>
  );
}

function OpenTrip(props: PlannerProps) {
  const { account, cloud, store } = props;
  const [asked, ask] = useState(() => askedPlace()?.trip);
  const listed = [...cloud.map((c) => c.trip), ...store.unreadable];
  const missing = !!asked && !listed.some((t) => t.id === asked);
  if (asked && !missing) ask(undefined);
  if (missing) return <MissingTrip account={account} store={store} leave={() => ask(undefined)} />;
  return <Planning {...props} />;
}

function Planning(props: PlannerProps) {
  const planner = usePlanner(props);
  const recovery = useRecovery(planner);
  usePanelEscape(planner);
  const {
    compact,
    busy,
    jump,
    labels,
    layout,
    navigate,
    addStay,
    changeStay,
    panel,
    panelFocus,
    panels,
    placed,
    report,
    selected,
    journey,
    stay,
    setComparison,
    setTyping,
    sideOpen,
    tab,
    travelerId,
    trip,
    workingDay,
  } = planner;
  const { on } = planner.store.photos;
  const photos = useMemo(() => on(trip.id), [on, trip.id]);
  return (
    <ItineraryNames.Provider value={labels}>
      <TripPalette.Provider value={planner.colors}>
        <TravelerPhotos.Provider value={photos}>
          <Typing.Provider value={setTyping}>
            <AddingTo.Provider value={planner.adding}>
              <div className="planner" data-navigation={layout.navigation} style={layout.style}>
                {compact ? (
                  <PhoneHeader planner={planner} recovery={recovery} />
                ) : (
                  <TripHeader planner={planner} recovery={recovery} />
                )}
                <main className="workspace">
                  <TripMessages planner={planner} recovery={recovery} />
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
                              disabled={busy}
                              person={travelerId}
                              profiles={<ProfileSwitch planner={planner} />}
                              selected={stay?.id ?? panels.active?.initial.id}
                              comparisonRef={setComparison}
                              onEdit={(id) => panels.switchTo({ kind: "stay", id })}
                              onDates={(id, dates) => {
                                const moved = trip.stays.find((s) => s.id === id)!;
                                changeStay(saveStay(trip, { ...moved, ...dates }), trip, id).catch(
                                  (e: unknown) => report("move this stay", e),
                                );
                              }}
                              onAdd={addStay}
                            />
                          )}
                          <PlannerLibrary planner={planner} full section={tab} />
                        </div>
                      )}
                      <AgendaView planner={planner} />
                      {compact && sideOpen && (
                        <div className="panel-scrim" aria-hidden="true" onClick={() => closePanel(planner)} />
                      )}
                      {selected && panel?.kind === "details" && (
                        <SavedPanel
                          key={selected.id + (panel.serial ?? "")}
                          planner={planner}
                          activity={selected}
                          target={panel}
                        />
                      )}
                      {placed && panel?.kind === "placed" && (
                        <PlacedPanel key={panel.serial} planner={planner} target={panel} entry={placed} />
                      )}
                      {stay && panel?.kind === "stay" && (
                        <StayPanel key={panel.serial} planner={planner} target={panel} entry={stay} />
                      )}
                      {journey && panel?.kind === "journey" && (
                        <JourneyPanel key={panel.serial} planner={planner} target={panel} journey={journey} />
                      )}
                      <EditorPanels planner={planner} />
                      <PlannerAddWindow planner={planner} />
                    </div>
                  </PausedDrafts.Provider>
                </main>
                {compact && (
                  <>
                    <NextUp planner={planner} />
                    <TripSections planner={planner} />
                  </>
                )}
              </div>
              <RecoveryDialogs recovery={recovery} />
              <PlannerDialogs planner={planner} />
            </AddingTo.Provider>
          </Typing.Provider>
        </TravelerPhotos.Provider>
      </TripPalette.Provider>
    </ItineraryNames.Provider>
  );
}
