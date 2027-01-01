import { useDialogs } from "./dialogs/useDialogs";
import { useNotices } from "./header/useNotices";
import { useVisitPanels } from "./panels/useVisitPanels";
import type { OpenTrip, PlannerProps } from "./useOpenTrip";
import { usePage } from "./usePage";

/** What the traveler has in front of them: the page, the panel, a window and the messages. */
export function useScreen({ store, account }: PlannerProps, opened: OpenTrip) {
  const { place, cloudTrip, trip, historyKey, names } = opened;
  const notices = useNotices(store.closed);
  const { dialogs, deferral, leave } = useDialogs(cloudTrip, historyKey, store);
  const panels = useVisitPanels(trip.id);
  const { page, agenda, group } = usePage({
    place,
    account,
    cloudTrip,
    trip,
    names,
    panels,
    notices,
    open: dialogs.open,
    showClosed: dialogs.showClosed,
  });
  return { notices, dialogs, deferral, leave, panels, page, agenda, group };
}
export type Screen = ReturnType<typeof useScreen>;
