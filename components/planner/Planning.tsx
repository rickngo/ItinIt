"use client";

import { type ReactNode, useMemo } from "react";
import { AddingTo } from "../adding/adding";
import { feedbackSent } from "../feedback/feedbackDraft";
import { FeedbackNow } from "../feedback/feedbackNow";
import { LitFeedback } from "../feedback/LitFeedback";
import { NextUp } from "../phone/NextUp";
import { PhoneHeader } from "../phone/PhoneHeader";
import { ItineraryNames } from "../travelers/ItineraryNames";
import { DamagedTrip } from "../trips/DamagedTrip";
import { ClosedTripPage } from "../trips/StartPage";
import { TravelerPhotos } from "../ui/marks/Avatar";
import { usePreload } from "../ui/hooks/usePreload";
import { MapLookNow } from "../map/mapLook";
import { TripPalette } from "../ui/marks/CategoryColors";
import { Typing } from "../ui/windows/typing";
import { DialogPart, Part } from "../ui/windows/Part";
import { AgendaView } from "./AgendaView";
import { ListMenu } from "./ListMenu";
import { DraftNotice } from "./drafts/DraftNotice";
import { PausedDrafts } from "./drafts/PausedDrafts";
import { TripHeader } from "./header/TripHeader";
import { TripMessages } from "./header/TripMessages";
import { loadParts, OverlayDialog, PlannerAddWindow, PlannerDialogs, SidePanels } from "./parts";
import { RecoveryDialogs } from "./saving/Recovery";
import { SectionPage } from "./SectionPage";
import { TripSections } from "./TripSections";
import { type Planner, type PlannerProps, usePlanner } from "./usePlanner";

function Contexts({
  app,
  view,
  page,
  dialogs,
  notices,
  work,
  adding,
  children,
}: Pick<Planner, "app" | "view" | "page" | "dialogs" | "notices" | "work" | "adding"> & {
  children: ReactNode;
}) {
  const { on } = app.store.photos;
  const { id } = view.trip;
  const photos = useMemo(() => on(id), [on, id]);
  const { show } = dialogs.feedback;
  const sent = notices.result === feedbackSent;
  const feedback = useMemo(
    () => ({ open: () => show(true), sent, phone: page.compact }),
    [show, sent, page.compact],
  );
  return (
    <ItineraryNames.Provider value={view.labels}>
      <TripPalette.Provider value={view.colors}>
        <TravelerPhotos.Provider value={photos}>
          <Typing.Provider value={work.setTyping}>
            <MapLookNow.Provider value={app.appearance.dark ? "dark" : "light"}>
              <AddingTo.Provider value={adding.adding}>
                <FeedbackNow.Provider value={feedback}>{children}</FeedbackNow.Provider>
              </AddingTo.Provider>
            </MapLookNow.Provider>
          </Typing.Provider>
        </TravelerPhotos.Provider>
      </TripPalette.Provider>
    </ItineraryNames.Provider>
  );
}

function Stage({ planner }: { planner: Planner }) {
  const { app, view, page, agenda, group, panels, openers, saving, changes, notices } = planner;
  const { drafts, library, interest, adding, status } = planner;
  const { tab } = page;
  return (
    <div className="activity-stage">
      {tab !== "agenda" && (
        <div
          className="section-view"
          onClickCapture={(event) => {
            if (tab === "stay") panels.panelFocus.rememberStay(event.target as Element);
          }}
        >
          <Part key={view.trip.id + tab} name="This page">
            <ListMenu {...{ view, page, group, openers, saving, changes, library }}>
              <SectionPage
                app={app}
                view={view}
                page={page}
                agenda={agenda}
                panels={panels}
                openers={openers}
                saving={saving}
                changes={changes}
                notices={notices}
                library={library}
                interest={interest}
              />
            </ListMenu>
          </Part>
        </div>
      )}
      <AgendaView
        app={app}
        view={view}
        page={page}
        agenda={agenda}
        group={group}
        panels={panels}
        openers={openers}
        saving={saving}
        changes={changes}
        library={library}
        interest={interest}
      />
      {page.compact && panels.sideOpen && (
        <>
          <div className="panel-scrim" aria-hidden="true" onClick={panels.close} />
          <LitFeedback covers="the phone’s header" />
        </>
      )}
      <SidePanels
        view={view}
        page={page}
        panels={panels}
        openers={openers}
        saving={saving}
        changes={changes}
        notices={notices}
        drafts={drafts}
        library={library}
        interest={interest}
        status={status}
      />
      <PlannerAddWindow view={view} changes={changes} adding={adding} />
    </div>
  );
}

function TopBar({ planner }: { planner: Planner }) {
  const { app, view, page, agenda, group, openers, dialogs, saving, drafts, recovery, status } = planner;
  return page.compact ? (
    <PhoneHeader
      app={app}
      view={view}
      page={page}
      agenda={agenda}
      group={group}
      openers={openers}
      dialogs={dialogs}
      saving={saving}
      drafts={drafts}
      status={status}
      recovery={recovery}
    />
  ) : (
    <TripHeader
      app={app}
      view={view}
      page={page}
      group={group}
      openers={openers}
      dialogs={dialogs}
      saving={saving}
      drafts={drafts}
      status={status}
      recovery={recovery}
    />
  );
}

function Dialogs({ planner }: { planner: Planner }) {
  const { app, view, page, group, panels, dialogs, saves, saving, travelers, notices, palette } = planner;
  return (
    <DialogPart
      close={() => {
        dialogs.open(null);
        dialogs.feedback.show(false);
      }}
    >
      <PlannerDialogs
        app={app}
        view={view}
        page={page}
        group={group}
        panels={panels}
        dialogs={dialogs}
        saves={saves}
        saving={saving}
        travelers={travelers}
        notices={notices}
        palette={palette}
      />
    </DialogPart>
  );
}

function Workspace({ planner }: { planner: Planner }) {
  const { view, page, agenda, panels, openers, dialogs, saves, saving } = planner;
  const { travelers, notices, drafts, library, interest, work, recovery } = planner;
  const { compact, layout } = page;
  return (
    <>
      <div className="planner" data-navigation={layout.navigation} style={layout.style}>
        <TopBar planner={planner} />
        <main className="workspace">
          <TripMessages
            view={view}
            page={page}
            agenda={agenda}
            panels={panels}
            openers={openers}
            dialogs={dialogs}
            saves={saves}
            saving={saving}
            travelers={travelers}
            notices={notices}
            library={library}
            interest={interest}
            work={work}
            recovery={recovery}
          />
          <PausedDrafts.Provider value={<DraftNotice drafts={drafts} />}>
            <Stage planner={planner} />
          </PausedDrafts.Provider>
        </main>
        {compact && (
          <>
            <NextUp view={view} page={page} agenda={agenda} openers={openers} />
            <TripSections page={page} />
          </>
        )}
      </div>
      <RecoveryDialogs recovery={recovery} />
      <Dialogs planner={planner} />
    </>
  );
}

export function Planning(props: PlannerProps) {
  const planner = usePlanner(props);
  usePreload(loadParts);
  const { app, view, page, panels, dialogs, saves, saving, travelers, notices, adding, work } = planner;
  const { account, appearance, store } = app;
  const { cloudTrip, trip } = view;
  const { closed, open, overlay } = dialogs;
  if (closed)
    return (
      <ClosedTripPage
        account={account}
        store={store}
        appearance={appearance}
        trip={closed}
        other={{ title: trip.title, open: () => dialogs.showClosed(undefined) }}
        retry={() => {
          page.setActive(closed.id);
          void store.refresh();
        }}
      />
    );
  if (cloudTrip.trouble && !work.unsaved && !notices.failing && !saving.busy)
    return (
      <>
        <DamagedTrip
          key={trip.id}
          cloudTrip={cloudTrip}
          trouble={cloudTrip.trouble}
          account={account.id}
          design={appearance.design}
          store={store}
          openTrips={() => open({ kind: "trips" })}
        />
        {(overlay?.kind === "trips" || overlay?.kind === "new") && (
          <OverlayDialog
            app={app}
            view={view}
            page={page}
            panels={panels}
            dialogs={dialogs}
            saves={saves}
            saving={saving}
            travelers={travelers}
            notices={notices}
            overlay={overlay}
          />
        )}
      </>
    );
  return (
    <Contexts
      app={app}
      view={view}
      page={page}
      dialogs={dialogs}
      notices={notices}
      work={work}
      adding={adding}
    >
      <Workspace planner={planner} />
    </Contexts>
  );
}
