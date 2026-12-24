"use client";

import type { SavedActivity } from "@/lib/model";
import { deleteEntry } from "@/lib/planning";
import ActivityPanel from "../library/ActivityPanel";
import { HotelPanel } from "../library/HotelPanel";
import type { Planner } from "./usePlanner";
import type { DetailsTarget } from "./useVisitPanels";

/** The details of a saved activity or hotel. */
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
  const hotel = activity.kind === "hotel";
  const props = {
    activity,
    actions,
    trip,
    entries,
    busy: disabled,
    focusVisits: target.visits,
    focusField: target.focus,
    close: () => panels.switchTo(),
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
    <aside
      className="activity-panel"
      role={hotel ? "dialog" : undefined}
      aria-label={hotel ? "Hotel details" : activity.name}
    >
      {hotel ? <HotelPanel {...props} /> : <ActivityPanel {...props} colors={colors} />}
    </aside>
  );
}
