"use client";

import type { SavedActivity } from "@/lib/model";
import { deleteEntry } from "@/lib/planning";
import ActivityPanel from "../../library/ActivityPanel";
import { PlaceToStayPanel } from "../../library/PlaceToStayPanel";
import { MarksSaved, PanelStatus } from "../saving/SaveState";
import type { Planner } from "../usePlanner";
import type { DetailsTarget } from "./useVisitPanels";

export function SavedPanel({
  view,
  page,
  panels,
  openers,
  saves,
  library,
  interest,
  status,
  activity,
  target,
}: Pick<Planner, "view" | "page" | "panels" | "openers" | "saves" | "library" | "interest" | "status"> & {
  activity: SavedActivity;
  target: DetailsTarget;
}) {
  const { colors, items, trip } = view;
  const { showOnAgenda } = page;
  const { edit } = openers;
  const { busy, persist } = saves;
  const { actions, edits } = library;
  const { renderInterest } = interest;
  const props = {
    activity,
    actions,
    colors,
    trip,
    items,
    busy,
    focusVisits: target.visits,
    focusField: target.focus,
    close: panels.close,
    interest: renderInterest(activity.id),
    edit: (item: { id: string }) => edit(item.id),
    view: showOnAgenda,
    status: <PanelStatus status={status.panel} />,
    remove: async () => {
      await persist(deleteEntry(trip, activity.id));
      edits.discard(activity.id);
      panels.switchTo();
    },
  };
  return (
    <aside className="activity-panel" aria-label={activity.name}>
      <MarksSaved status={status.panel}>
        {activity.kind === "stay" ? <PlaceToStayPanel {...props} /> : <ActivityPanel {...props} />}
      </MarksSaved>
    </aside>
  );
}
