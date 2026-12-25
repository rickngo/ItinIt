"use client";

import type { SavedActivity } from "@/lib/model";
import { deleteEntry } from "@/lib/planning";
import ActivityPanel from "../../library/ActivityPanel";
import { HotelPanel } from "../../library/HotelPanel";
import { closePanel } from "./usePanelClose";
import type { Planner } from "../usePlanner";
import type { DetailsTarget } from "./useVisitPanels";

export function SavedPanel({
  planner,
  activity,
  target,
}: {
  planner: Planner;
  activity: SavedActivity;
  target: DetailsTarget;
}) {
  const {
    actions,
    colors,
    disabled,
    edit,
    edits,
    entries,
    panels,
    persist,
    renderInterest,
    showOnAgenda,
    trip,
  } = planner;
  const props = {
    activity,
    actions,
    colors,
    trip,
    entries,
    busy: disabled,
    focusVisits: target.visits,
    focusField: target.focus,
    close: () => closePanel(planner),
    interest: renderInterest(activity.id),
    edit: (entry: { id: string }) => edit(entry.id),
    view: showOnAgenda,
    remove: async () => {
      await persist(deleteEntry(trip, activity.id));
      edits.discard(activity.id);
      panels.switchTo();
    },
  };
  return (
    <aside className="activity-panel" aria-label={activity.name}>
      {activity.kind === "hotel" ? <HotelPanel {...props} /> : <ActivityPanel {...props} />}
    </aside>
  );
}
