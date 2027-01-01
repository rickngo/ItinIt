"use client";

import { useState } from "react";
import type { ItemId, SavedActivity } from "@/lib/model";
import ActivityPanel from "../../library/ActivityPanel";
import { PlaceToStayPanel } from "../../library/PlaceToStayPanel";
import { RemoveSaved } from "../removals/RemoveSaved";
import { MarksSaved, PanelStatus } from "../saving/SaveState";
import type { Planner } from "../usePlanner";
import type { DetailsTarget } from "./useVisitPanels";

export function SavedPanel({
  view,
  page,
  panels,
  openers,
  saving,
  library,
  interest,
  status,
  activity,
  target,
}: Pick<Planner, "view" | "page" | "panels" | "openers" | "saving" | "library" | "interest" | "status"> & {
  activity: SavedActivity;
  target: DetailsTarget;
}) {
  const { colors, items, trip } = view;
  const { showOnAgenda } = page;
  const { edit } = openers;
  const { busy } = saving;
  const { actions } = library;
  const { renderInterest } = interest;
  const [removing, setRemoving] = useState(false);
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
    edit: (item: { id: ItemId }) => edit(item.id),
    view: showOnAgenda,
    status: <PanelStatus status={status.panel} />,
    remove: () => setRemoving(true),
  };
  return (
    <aside className="sheet activity-panel" aria-label={activity.name}>
      <MarksSaved status={status.panel}>
        {activity.kind === "stay" ? <PlaceToStayPanel {...props} /> : <ActivityPanel {...props} />}
      </MarksSaved>
      {removing && (
        <RemoveSaved
          view={view}
          saving={saving}
          library={library}
          activity={activity}
          close={() => setRemoving(false)}
        />
      )}
    </aside>
  );
}
