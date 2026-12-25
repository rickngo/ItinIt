"use client";

import { flushSync } from "react-dom";
import { coverage } from "@/lib/accommodation";
import Library, { type LibrarySection } from "../library/Library";
import Transport from "../transport/Transport";
import { ProfileSwitch } from "./header/ProfileSwitch";
import { focusLibraryType } from "./pageFocus";
import type { Planner } from "./usePlanner";

export function PlannerLibrary({
  planner,
  full = false,
  section = "activity",
}: {
  planner: Planner;
  full?: boolean;
  section?: LibrarySection;
}) {
  const {
    actions,
    add,
    addQuick,
    colors,
    busy,
    dismissRecent,
    edit,
    entries,
    interest,
    journeySearches,
    libraryMemory,
    addJourney,
    journey,
    openJourney,
    addStay,
    panels,
    recent,
    toggleInterest,
    travelerId,
    trip,
    workingDay,
    workspace,
  } = planner;
  const typePicker = (
    <select
      className="library-type"
      aria-label="Library type"
      value={workspace.section}
      onChange={(event) => {
        flushSync(() => workspace.select(event.target.value as typeof workspace.section));
        focusLibraryType();
      }}
    >
      <option value="all">All types</option>
      <option value="activity">Activities</option>
      <option value="hotel">Stays</option>
      <option value="transport">Transport</option>
    </select>
  );
  return section === "transport" ? (
    <Transport
      key={trip.id}
      typePicker={!full && typePicker}
      trip={trip}
      person={travelerId}
      searches={journeySearches}
      colors={colors}
      disabled={busy}
      full={full}
      profiles={<ProfileSwitch planner={planner} />}
      selected={journey?.id}
      onAdd={() => addJourney()}
      onOpen={(row) => openJourney(row)}
    />
  ) : (
    <Library
      actions={actions}
      key={trip.id + (full ? section : workspace.section)}
      typePicker={!full && typePicker}
      mixed={!full && workspace.section === "all"}
      onAddJourney={() => addJourney()}
      onJourney={(row) => openJourney(row)}
      section={section}
      entries={entries}
      travelerId={travelerId}
      onAddStay={(id) => addStay(workingDay, id)}
      onOpenStay={(id, activityId) => {
        panels.switchTo({ kind: "stay", id, hotel: activityId });
      }}
      onCompareHotels={(stayCandidates) => {
        const day =
          coverage(trip, travelerId).find((n) => n.status === "Needs accommodation")?.day ?? workingDay;
        addStay(day, undefined, stayCandidates);
      }}
      memory={libraryMemory}
      trip={trip}
      full={full}
      disabled={busy}
      colors={colors}
      interestByActivity={interest.byActivity}
      viewer={interest.viewer}
      onToggleInterest={toggleInterest}
      interestDisabled={busy || interest.disabled}
      onAdd={(kind) => add(null, undefined, kind)}
      recent={recent}
      onDismissRecent={dismissRecent}
      onEdit={edit}
      onQuick={() => void addQuick(workingDay)}
    />
  );
}
