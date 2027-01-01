import { useActivityEdits } from "../../library/useActivityEdits";
import { useTravelerChanges } from "../../travelers/useTravelerChanges";
import { useOnline } from "../../ui/hooks/useOnline";
import type { OpenTrip, PlannerProps } from "../useOpenTrip";
import type { Screen } from "../useScreen";
import { useRecall } from "./Recovery";
import { useTripSaves } from "./useTripSaves";

/** Everything that changes the trip, and how far its saving is. */
export function useSaving({ store }: PlannerProps, opened: OpenTrip, screen: Screen) {
  const { queue, cloudTrip, trip, historyKey, names } = opened;
  const { notices, dialogs, deferral, panels, page } = screen;
  const recall = useRecall(historyKey);
  const online = useOnline();
  const { saves, state } = useTripSaves({
    trip,
    cloudTrip,
    store,
    queue,
    history: recall.history,
    panels,
    overlay: dialogs.overlay,
    labels: names.labels,
    identity: names.identity,
    starting: notices.clear,
  });
  const travelers = useTravelerChanges({
    trip,
    automatic: !!cloudTrip.automatic,
    travelerId: names.travelerId,
    deferral,
    open: dialogs.open,
    saves,
    switchProfile: page.switchProfile,
    setResult: notices.setResult,
  });
  const edits = useActivityEdits(trip, queue.pending, (next) =>
    saves.persist(next, false, trip, { background: true }),
  );
  return {
    recall,
    saves,
    saving: { ...state, busy: queue.busy, pending: queue.pending, online },
    travelers,
    edits,
  };
}
export type Saving = ReturnType<typeof useSaving>;
