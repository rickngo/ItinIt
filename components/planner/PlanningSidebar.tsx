"use client";

import { flushSync } from "react-dom";
import { Sidebar } from "../library/Sidebar";
import { TransportSidebar } from "../transport/Transport";
import { focusLibraryType } from "./pageFocus";
import type { Planner } from "./usePlanner";
import { keysOf } from "@/lib/keysOf";
import { chosen } from "../ui/fields/chosen";

const libraryTypes = { all: "All types", activity: "Activities", stay: "Stays", transport: "Transport" };

function TypePicker({ workspace }: Pick<Planner["page"], "workspace">) {
  return (
    <select
      className="library-type"
      aria-label="Library type"
      value={workspace.section}
      onChange={(event) => {
        flushSync(() => workspace.select(chosen(event, keysOf(libraryTypes))));
        focusLibraryType();
      }}
    >
      {keysOf(libraryTypes).map((type) => (
        <option key={type} value={type}>
          {libraryTypes[type]}
        </option>
      ))}
    </select>
  );
}

export function PlanningSidebar({
  view,
  page,
  panels,
  openers,
  saving,
  changes,
  library,
  interest,
}: Pick<Planner, "view" | "page" | "panels" | "openers" | "saving" | "changes" | "library" | "interest">) {
  const { colors, items, travelerId, trip } = view;
  const { workingDay, workspace } = page;
  const { section } = workspace;
  const typePicker = <TypePicker workspace={workspace} />;
  const shared = { trip, colors, typePicker, disabled: saving.busy };
  if (section === "transport")
    return (
      <TransportSidebar
        {...shared}
        key={trip.id}
        person={travelerId}
        searches={library.searches}
        selected={panels.transport?.id}
        onAdd={() => openers.addTransport()}
        onOpen={(transport) => openers.openTransport(transport)}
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
      onAddPlaceToStay={openers.addPlaceToStay}
      onAddStay={() => openers.addStay(workingDay)}
      onAddTransport={() => openers.addTransport()}
      onTransport={(transport) => openers.openTransport(transport)}
    />
  );
}
