"use client";

import { dayOf } from "@/lib/model";
import Agenda from "../agenda/Agenda";
import { planActions, viewActions } from "./calendarActions";
import { openDay } from "./panels/useVisitPanels";
import type { Planner } from "./usePlanner";
import type { ItemId } from "@/lib/model";

function editingDay({ active, panel, placed }: Planner["panels"]) {
  return openDay(panel, placed && dayOf(placed)) ?? active?.initial.date ?? undefined;
}

export function Itinerary({
  view,
  page,
  agenda,
  group,
  panels,
  openers,
  saving,
  changes,
  library,
  interest,
  remove,
}: Pick<
  Planner,
  "view" | "page" | "agenda" | "group" | "panels" | "openers" | "saving" | "changes" | "library" | "interest"
> & { remove: (id: ItemId) => void }) {
  const { overview } = page;
  const inView = page.tab === "agenda";
  return (
    <Agenda
      workspaceAgenda
      trip={view.trip}
      ownEdit={saving.ownEdit}
      selection={agenda.review || (group.active && !inView) ? undefined : group}
      readOnly={agenda.review}
      saving={saving.busy}
      unsavedDetails={!!library.edits.drafts.length}
      settings={agenda}
      now={overview ? undefined : agenda.now}
      overview={overview}
      cards={agenda.cards}
      interest={interest.byActivity}
      colors={view.colors}
      travelerId={overview ? undefined : view.travelerId}
      selfId={view.identity}
      focusDay={page.workingDay}
      editingDay={inView ? editingDay(panels) : undefined}
      panelOpen={panels.sideOpen}
      reveal={inView ? page.reveal : undefined}
      onRemove={remove}
      dayColors={page.map.open && !page.compact ? page.map.colors : undefined}
      onDaysShown={page.map.see}
      {...planActions(view, openers, changes)}
      {...viewActions(page, agenda)}
    />
  );
}
