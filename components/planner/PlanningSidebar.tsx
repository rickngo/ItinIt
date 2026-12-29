"use client";

import { flushSync } from "react-dom";
import { Sidebar } from "../library/Sidebar";
import { TransportSidebar } from "../transport/Transport";
import { focusLibraryType } from "./pageFocus";
import type { Planner } from "./usePlanner";

function TypePicker({ workspace }: Pick<Planner["page"], "workspace">) {
  return (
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
}

export function PlanningSidebar({
  view,
  page,
  panels,
  openers,
  saves,
  changes,
  library,
  interest,
}: Pick<Planner, "view" | "page" | "panels" | "openers" | "saves" | "changes" | "library" | "interest">) {
  const { colors, items, travelerId, trip } = view;
  const { workingDay, workspace } = page;
  const { section } = workspace;
  const typePicker = <TypePicker workspace={workspace} />;
  const shared = { trip, colors, typePicker, disabled: saves.busy };
  if (section === "transport")
    return (
      <TransportSidebar
        {...shared}
        key={trip.id}
        person={travelerId}
        searches={library.searches}
        selected={panels.journey?.id}
        onAdd={() => openers.addJourney()}
        onOpen={(journey) => openers.openJourney(journey)}
      />
    );
  return (
    <Sidebar
      {...shared}
      key={trip.id + section}
      section={section}
      items={items}
      travelerId={travelerId}
      memory={library.memory}
      actions={library.actions}
      interest={interest}
      onEdit={openers.edit}
      onQuick={() => void changes.addQuick(workingDay)}
      onAddHotel={openers.addHotel}
      onAddStay={() => openers.addStay(workingDay)}
      onAddJourney={() => openers.addJourney()}
      onJourney={(journey) => openers.openJourney(journey)}
    />
  );
}
