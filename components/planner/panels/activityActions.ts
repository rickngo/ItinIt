import {
  type TravelerId,
  type ActivityId,
  libraryItem,
  newId,
  type SavedActivity,
  type Trip,
  dateOf,
  zoneOf,
} from "@/lib/model";
import { deleteItem } from "@/lib/planning";
import type { Selection } from "../../selection/selection";
import type { ActivityActions } from "../../library/activityActions";
import type { ActivityEdits } from "../../library/useActivityEdits";
import { useVisitPanels } from "../panels/useVisitPanels";

export function activityActions({
  trip,
  travelerId,
  workingDay,
  group,
  panels,
  edits,
  selected,
  placed,
  addStay,
  persist,
}: {
  trip: Trip;
  travelerId: TravelerId;
  workingDay: string;
  group: Selection;
  panels: ReturnType<typeof useVisitPanels>;
  edits: ActivityEdits;
  selected?: SavedActivity;
  placed?: { activityId?: ActivityId };
  addStay: (day: string, placeToStay?: ActivityId) => void;
  persist: (next: Trip) => Promise<unknown>;
}) {
  const actions: ActivityActions = {
    group,
    edits,
    selected: selected?.id ?? placed?.activityId ?? panels.active?.initial.activityId,
    details: (id, visits = false) => panels.switchTo({ kind: "details", id, visits }),
    fill: (id, focus) => panels.switchTo({ kind: "details", id, visits: false, focus }),
    remove: async (id) => {
      await persist(deleteItem(trip, id));
      edits.discard(id);
      panels.closeItem(id);
    },
    schedule: (a) => {
      if (a.kind === "stay") return addStay(workingDay, a.id);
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
          date: dateOf(workingDay),
          agendaZone: zoneOf(workingDay),
          notes: "",
          title: values.title,
          suggestedDuration: Number(values.duration) || undefined,
          time: null,
        },
      });
    },
  };

  return actions;
}
