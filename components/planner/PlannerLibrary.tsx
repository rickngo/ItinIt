"use client";

import { coverage } from "@/lib/accommodation";
import { reusableActivities } from "@/lib/model";
import Library, { type LibrarySection } from "../library/Library";
import Transport from "../transport/Transport";
import { blankItem } from "../ui/items";
import { ProfileSwitch } from "./ProfileSwitch";
import { focusLibraryType, focusTab } from "./pageFocus";
import type { Planner } from "./usePlanner";

/** Saved activities, stays or transport: beside the itinerary, or as a full section. */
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
    colors,
    compact,
    disabled,
    edit,
    entries,
    interest,
    journeySearches,
    libraryMemory,
    navigate,
    openJourney,
    openStay,
    panels,
    toggleInterest,
    travelerId,
    trip,
    workingDay,
    workspace,
  } = planner;
  const typePicker = !compact && (
    <select
      className="library-type"
      aria-label="Library type"
      value={workspace.section}
      onChange={(event) => {
        workspace.select(event.target.value as typeof workspace.section);
        // Each collection owns its filters and remounts with its saved search.
        requestAnimationFrame(focusLibraryType);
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
      disabled={disabled}
      full={full}
      drawer={compact}
      profiles={<ProfileSwitch planner={planner} />}
      selected={panels.active?.initial.id}
      onOpen={openJourney}
      onExpand={() => {
        navigate("transport");
        focusTab("transport");
      }}
    />
  ) : (
    <Library
      actions={actions}
      key={trip.id + (full ? section : workspace.section)}
      typePicker={!full && typePicker}
      mixed={!full && workspace.section === "all"}
      onJourney={openJourney}
      section={section}
      onExpand={() => {
        navigate(section);
        focusTab(section);
      }}
      entries={entries}
      travelerId={travelerId}
      onAddStay={(id) => openStay(workingDay, id)}
      onOpenStay={(id, activityId) => {
        const existing = entries.find((item) => item.id === id);
        if (existing) openStay(existing.date!, undefined, { ...existing, activityId });
      }}
      onCompareHotels={(stayCandidates) => {
        const day =
          coverage(trip, travelerId).find((n) => n.status === "Needs accommodation")?.day ?? workingDay;
        panels.visit({
          kind: "item",
          base: trip,
          fresh: true,
          travelerId,
          dirty: true,
          initial: blankItem(day, null, "hotel"),
          stayCandidates,
        });
      }}
      memory={libraryMemory}
      trip={trip}
      full={full}
      drawer={compact}
      disabled={disabled}
      colors={colors}
      interestByActivity={interest.byActivity}
      viewer={interest.viewer}
      onToggleInterest={toggleInterest}
      interestDisabled={disabled || interest.disabled}
      onAdd={(kind) => add(null, undefined, kind)}
      onEdit={edit}
      onUseReusable={(id) => {
        const activity = reusableActivities(trip).find((a) => a.id === id);
        if (activity) actions.schedule(activity);
      }}
    />
  );
}
