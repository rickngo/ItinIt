import { emptyPaste } from "../adding/paste/found";
import { useScoped } from "../ui/hooks/useScoped";
import { addingTo } from "./panels/addingTo";
import type { Panels } from "./panels/usePanels";
import { newBookings } from "./saving/newBookings";
import { newPlans } from "./saving/newPlans";
import type { Saving } from "./saving/useSaving";
import type { OpenTrip } from "./useOpenTrip";
import type { Screen } from "./useScreen";

/** Adding something new, from a window, a panel or a pasted booking. */
export function useAdding(
  { trip, items, names }: OpenTrip,
  { notices, panels, page }: Screen,
  { saves }: Saving,
  { addWindows, openers, visits, panelFocus, drafts, library }: Panels,
) {
  const { tab, jump } = page;
  const { travelerId, planningFor } = names;
  const { report, setResult } = notices;
  const [paste, setPaste] = useScoped(trip.id, emptyPaste);
  const afterSaving = {
    tab,
    travelerId,
    panelFocus,
    commitEdit: saves.commitEdit,
    jump,
    report,
    setResult,
  };
  const plans = newPlans({ ...afterSaving, trip, panels });
  const { addBookings } = newBookings({ ...afterSaving, planningFor });
  const adding = addingTo({
    trip,
    items,
    travelerId,
    tab,
    panels,
    panelFocus,
    openers,
    visits,
    plans,
    report,
    added: library.added,
    paused: drafts.setResumeId,
  });
  return { plans, adding: { ...adding, addWindows, paste, setPaste, addBookings } };
}
export type Adding = ReturnType<typeof useAdding>;
