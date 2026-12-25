import { useState } from "react";
import { libraryItem, newId, type SavedActivity, type Trip } from "@/lib/model";
import { applyItem } from "@/lib/planning";
import type { Selection } from "../../selection/selection";
import type { ActivityActions } from "../../library/activityActions";
import { blankItem } from "../../ui/items";
import type { ActivityEdits } from "../../library/useActivityEdits";
import type { PlannerTab } from "../usePlanner";
import type { TripSaves } from "./useTripSaves";
import { useVisitPanels } from "../panels/useVisitPanels";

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
  repeated,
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
  placed?: { activityId?: string };
  persist: TripSaves["persist"];
  repeated: TripSaves["repeated"];
  addStay: (day: string, property?: string) => void;
}) {
  const [entriesInProgress, setEntriesInProgress] = useState<Record<string, ActivityActions["entry"]>>({});
  const entry = entriesInProgress[trip.id];
  const actions: ActivityActions = {
    group,
    entry,
    setEntry: (value) => setEntriesInProgress((prev) => ({ ...prev, [trip.id]: value })),
    edits,
    selected: selected?.id ?? placed?.activityId ?? panels.active?.initial.activityId,
    details: (id, visits = false) => panels.switchTo({ kind: "details", id, visits }),
    create: async (name, added) => {
      const { base, next } = repeated({
        base: trip,
        next: applyItem(trip, { ...blankItem(null, null, "activity"), title: name }),
      });
      const id = next.activities.at(-1)!.id;
      try {
        await persist(next, false, base, {
          background: true,
          afterShown: () => {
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
          time: null,
        },
      });
    },
  };

  return { actions, entry, anyEntry: Object.values(entriesInProgress).some((e) => e?.name) };
}
