import { useState } from "react";
import { formatDate, type Traveler } from "@/lib/model";
import { useAgendaSettings } from "../agenda/AgendaSettings";
import type { PlannerTab } from "./usePlanner";
import { useVisitPanels, type VisitEditor } from "./useVisitPanels";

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
  travelerId: string;
  travelers: Traveler[];
  labels: Map<string, string>;
  panels: ReturnType<typeof useVisitPanels>;
  agenda: ReturnType<typeof useAgendaSettings>;
  navigate: (tab: PlannerTab) => void;
  switchProfile: (id: string) => void;
  resumed: () => void;
}) {
  const [resumeId, setResumeId] = useState("");
  const paused = panels.drafts.filter((d) => d !== panels.active);
  const otherDraft = paused.find((d) => d.initial.id === resumeId) ?? paused[0];
  function draftLabel(d: VisitEditor) {
    const { category, title, date } = d.initial;
    const kind =
      category === "hotel" ? (date ? "stay" : "hotel") : category === "transport" ? "transport" : "visit";
    const person = date && travelers.length > 1 && d.travelerId && labels.get(d.travelerId);
    return [kind, title, date && formatDate(date), person].filter(Boolean).join(" · ");
  }
  function resume(draft: VisitEditor) {
    if (draft.initial.category === "transport") navigate("transport");
    else if (draft.initial.category === "hotel") navigate("hotel");
    else if (draft.fromAgenda || tab !== "activity") navigate("agenda");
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
