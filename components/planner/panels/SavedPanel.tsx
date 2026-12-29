"use client";

import type { SavedActivity } from "@/lib/model";
import { deleteEntry } from "@/lib/planning";
import ActivityPanel from "../../library/ActivityPanel";
import { HotelPanel } from "../../library/HotelPanel";
import { MarksSaved, PanelStatus } from "../saving/SaveState";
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
  const { actions, colors, busy, edit, edits, items, panels, persist, renderInterest, showOnAgenda, trip } =
    planner;
  const props = {
    activity,
    actions,
    colors,
    trip,
    items,
    busy,
    focusVisits: target.visits,
    focusField: target.focus,
    close: () => closePanel(planner),
    interest: renderInterest(activity.id),
    edit: (item: { id: string }) => edit(item.id),
    view: showOnAgenda,
    status: <PanelStatus planner={planner} />,
    remove: async () => {
      await persist(deleteEntry(trip, activity.id));
      edits.discard(activity.id);
      panels.switchTo();
    },
  };
  return (
    <aside className="activity-panel" aria-label={activity.name}>
      <MarksSaved planner={planner}>
        {activity.kind === "hotel" ? <HotelPanel {...props} /> : <ActivityPanel {...props} />}
      </MarksSaved>
    </aside>
  );
}
