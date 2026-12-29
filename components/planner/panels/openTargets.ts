import { type AgendaItem, isPlacedActivity, type StayItem, type Trip } from "@/lib/model";
import type { ActivityEdits } from "../../library/useActivityEdits";
import type { useVisitPanels } from "./useVisitPanels";

/** What the open panel shows, as long as the trip still has it. */
export function openTargets(
  { active, panel }: ReturnType<typeof useVisitPanels>,
  trip: Trip,
  items: AgendaItem[],
  edits: ActivityEdits,
) {
  const selected = panel?.kind === "details" ? edits.find(panel.id) : undefined;
  const placed =
    panel?.kind === "placed" ? items.filter(isPlacedActivity).find((e) => e.id === panel.id) : undefined;
  const stay =
    panel?.kind === "stay"
      ? items.find((e): e is StayItem => e.kind === "stay" && e.id === panel.id)
      : undefined;
  const transport = panel?.kind === "transport" ? trip.transport.find((j) => j.id === panel.id) : undefined;
  return {
    selected,
    placed,
    stay,
    transport,
    sideOpen: !!active || !!selected || !!placed || !!stay || !!transport,
  };
}
