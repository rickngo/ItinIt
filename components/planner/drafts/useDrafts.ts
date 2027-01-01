import { useState } from "react";
import { type TravelerId, formatDate, type Traveler } from "@/lib/model";
import { useAgendaSettings } from "../../agenda/controls/AgendaSettings";
import type { PlannerTab } from "../usePage";
import { useVisitPanels, type VisitEditor } from "../panels/useVisitPanels";

function draftKind({ initial: { category, date } }: VisitEditor) {
  switch (category) {
    case "stay":
      return date ? "stay" : "place to stay";
    case "transport":
      return "transport";
    case "activity":
    case "food":
      return date ? "visit" : "activity";
  }
}

export function useDrafts({
  tab,
  travelerId,
  travelers,
  labels,
  panels,
  agenda,
  navigate,
  switchProfile,
  resumed,
}: {
  tab: PlannerTab;
  travelerId: TravelerId;
  travelers: Traveler[];
  labels: Map<string, string>;
  panels: ReturnType<typeof useVisitPanels>;
  agenda: ReturnType<typeof useAgendaSettings>;
  navigate: (tab: PlannerTab) => void;
  switchProfile: (id: TravelerId) => void;
  resumed: () => void;
}) {
  const [resumeId, setResumeId] = useState("");
  const paused = panels.drafts.filter((d) => d !== panels.active);
  const otherDraft = paused.find((d) => d.initial.id === resumeId) ?? paused[0];
  function draftLabel(d: VisitEditor) {
    const { title, date } = d.initial;
    const person = date && travelers.length > 1 && d.travelerId && labels.get(d.travelerId);
    return [draftKind(d), title, date && formatDate(date), person].filter(Boolean).join(" · ");
  }
  function resume(draft: VisitEditor) {
    switch (draft.initial.category) {
      case "transport":
      case "stay":
        navigate(draft.initial.category);
        break;
      case "activity":
      case "food":
        if (draft.fromAgenda || tab !== "activity") navigate("agenda");
    }
    agenda.setReview(false);
    if (
      draft.travelerId &&
      draft.travelerId !== travelerId &&
      travelers.some((p) => p.id === draft.travelerId)
    )
      switchProfile(draft.travelerId);
    setResumeId("");
    resumed();
    panels.visit(draft);
  }

  return { paused, otherDraft, setResumeId, draftLabel, resume };
}
