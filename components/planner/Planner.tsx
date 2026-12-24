"use client";

// Every style of the planner, in the order in which one rule replaces another.
import "../library/activities.css";
import "../selection/group-edits.css";
import "../ui/avatar.css";
import "../travelers/split-editor.css";
import "../travelers/travelers.css";
import "../agenda/agenda.css";
import "../transport/transport.css";
import "../ui/search-field.css";
import "../ui/details.css";
import "../stays/accommodation.css";
import "../visits/options.css";
import "../trips/welcome.css";

import { useMemo, useState } from "react";
import { askedPlace } from "@/lib/address";
import { cloudConfigured } from "@/lib/cloud";
import { ManageGeneral } from "../library/ManageGeneral";
import { AgendaView } from "./AgendaView";
import { NextUp } from "../phone/NextUp";
import { PhoneHeader } from "../phone/PhoneHeader";
import { useAppearance } from "./Appearance";
import { DraftNotice } from "./DraftNotice";
import { EditorPanels } from "./EditorPanels";
import { Typing } from "../ui/DetailLine";
import { ItineraryNames } from "../travelers/ItineraryNames";
import { JourneyPanel } from "./JourneyPanel";
import { OfflineTrip } from "../trips/OfflineTrip";
import { PausedDrafts } from "./PausedDrafts";
import { PlacedPanel } from "./PlacedPanel";
import { StayPanel } from "./StayPanel";
import { PlannerDialogs } from "./PlannerDialogs";
import { PlannerLibrary } from "./PlannerLibrary";
import { ProfileSwitch } from "./ProfileSwitch";
import { RecoveryDialogs, useRecovery } from "./Recovery";
import { SavedPanel } from "./SavedPanel";
import { TripHeader } from "./TripHeader";
import { TripSections } from "./TripSections";
import { Accommodation } from "../stays/Accommodation";
import { TripMessages } from "./TripMessages";
import { Invited } from "../trips/Invited";
import { MissingTrip, NoTrips, Opening, SignIn, Unavailable } from "../trips/Welcome";
import { useOfflineShell } from "../trips/useOfflineShell";
import { saveStay } from "@/lib/planning";
import { closeOpenPanel } from "./pageFocus";
import { type PlannerProps, usePlanner } from "./usePlanner";
import { useTrips } from "../trips/useTrips";
import { TravelerPhotos } from "../ui/Avatar";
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

/** Opens the planner, unless the address names a trip that this account can't open. */
function OpenTrip(props: PlannerProps) {
  const { account, cloud, store } = props;
  const [missing, setMissing] = useState(() => {
    const asked = askedPlace();
    return !!asked && !cloud.some((c) => c.trip.id === asked.trip);
  });
  if (missing) return <MissingTrip account={account} store={store} leave={() => setMissing(false)} />;
  return <Planning {...props} />;
}

function Planning(props: PlannerProps) {
  const planner = usePlanner(props);
  const recovery = useRecovery(planner);
  const {
    actions,
    compact,
    disabled,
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
      <TravelerPhotos.Provider value={photos}>
        <Typing.Provider value={setTyping}>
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
                          disabled={disabled}
                          person={travelerId}
                          profiles={<ProfileSwitch planner={planner} />}
                          selected={stay?.id ?? panels.active?.initial.id}
                          comparisonRef={setComparison}
                          onEdit={(id) => panels.switchTo({ kind: "stay", id })}
                          onDates={(id, dates) => {
                            const moved = trip.stays.find((s) => s.id === id)!;
                            changeStay(saveStay(trip, { ...moved, ...dates }), trip, id).catch((e: unknown) =>
                              report("move this stay", e),
                            );
                          }}
                          onAdd={addStay}
                        />
                      )}
                      <PlannerLibrary planner={planner} full section={tab} />
                    </div>
                  )}
                  <AgendaView planner={planner} />
                  {/* On a phone the panel is a sheet. A tap beside it closes it like its own button. */}
                  {compact && sideOpen && <div className="panel-scrim" onClick={closeOpenPanel} />}
                  {selected && panel?.kind === "details" && (
                    <SavedPanel key={selected.id} planner={planner} activity={selected} target={panel} />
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
            {compact && (
              <>
                <NextUp planner={planner} />
                <TripSections planner={planner} />
              </>
            )}
          </div>
          <RecoveryDialogs recovery={recovery} />
          <PlannerDialogs planner={planner} />
        </Typing.Provider>
      </TravelerPhotos.Provider>
    </ItineraryNames.Provider>
  );
}
