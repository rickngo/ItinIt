import { useState } from "react";
import { libraryItem, newId, type SavedActivity, type Trip } from "@/lib/model";
import { applyItem } from "@/lib/planning";
import type { Selection } from "../selection/selection";
import type { ActivityActions } from "../library/activityActions";
import { blankItem } from "../ui/items";
import type { ActivityEdits } from "../library/useActivityEdits";
import type { PlannerTab } from "./usePlanner";
import type { TripSaves } from "./useTripSaves";
import { useVisitPanels } from "./useVisitPanels";

/** What the library's rows and the details panel can do with a saved activity. */
export function useActivityActions({
  trip,
  tab,
  travelerId,
  workingDay,
  group,
  panels,
  edits,
  selected,
  placed,
  persist,
  addStay,
}: {
  trip: Trip;
  tab: PlannerTab;
  travelerId: string;
  workingDay: string;
  group: Selection;
  panels: ReturnType<typeof useVisitPanels>;
  edits: ActivityEdits;
  selected?: SavedActivity;
  /** The visit or stay that is open. */
  placed?: { activityId?: string };
  persist: TripSaves["persist"];
  addStay: (day: string, property?: string) => void;
}) {
  // A half-typed new activity stays with its trip.
  const [entriesInProgress, setEntriesInProgress] = useState<Record<string, ActivityActions["entry"]>>({});
  const entry = entriesInProgress[trip.id];
  const actions: ActivityActions = {
    group,
    entry,
    setEntry: (value) => setEntriesInProgress((prev) => ({ ...prev, [trip.id]: value })),
    edits,
    selected: selected?.id ?? placed?.activityId ?? panels.active?.initial.activityId,
    details: (id, visits = false) => panels.switchTo({ kind: "details", id, visits }),
    manage: () => panels.switchTo({ kind: "general" }),
    create: async (name, added) => {
      const next = applyItem(trip, { ...blankItem(null, null, "activity"), title: name });
      const id = next.activities.at(-1)!.id;
      try {
        await persist(next, false, trip, {
          background: true,
          shown: () => {
            panels.switchTo({
              kind: "details",
              id,
              visits: false,
              focus: tab === "agenda" ? "name" : undefined,
            });
            added(id);
          },
        });
      } catch (e) {
        edits.discard(id);
        throw e;
      }
    },
    schedule: (a) => {
      if (a.kind === "hotel") return addStay(workingDay, a.id);
      const values = edits.values(a);
      if (edits.draft(a.id)?.error) return actions.details(a.id);
      panels.visit({
        kind: "item",
        open: "when",
        fresh: true,
        base: trip,
        travelerId,
        initial: {
          ...libraryItem(trip, a),
          id: newId(),
          date: workingDay,
          notes: "",
          title: values.title,
          suggestedDuration: Number(values.duration) || undefined,
          time: a.id.startsWith("reusable-activity-") ? "09:00" : null,
        },
      });
    },
  };

  return { actions, entry, anyEntry: Object.values(entriesInProgress).some((e) => e?.name) };
}
