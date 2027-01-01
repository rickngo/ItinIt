import { emptyPaste } from "../adding/paste/found";
import { useScoped } from "../ui/hooks/useScoped";
import { addingPlans } from "./panels/addingPlans";
import { draftSender } from "./panels/draftSender";
import { addingTo } from "./panels/addingTo";
import type { Panels } from "./panels/usePanels";
import { newBookings } from "./saving/newBookings";
import { newPlans } from "./saving/newPlans";
import type { Saving } from "./saving/useSaving";
import type { OpenTrip } from "./useOpenTrip";
import type { Screen } from "./useScreen";

export function useAdding(
  { trip, items, names }: OpenTrip,
  { notices, panels, page }: Screen,
  { saves }: Saving,
  { addWindows, openers, visits, panelFocus, drafts, library }: Panels,
) {
  const { tab, jump } = page;
  const { travelerId } = names;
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
  const { addBookings } = newBookings(afterSaving);
  const { openDraft } = openers;
  const sender = draftSender({ panels, panelFocus, openDraft, paused: drafts.setResumeId });
  const adding = {
    adding: addingTo({ trip, items, travelerId, openers, visits, added: library.added, sender }),
    ...addingPlans({ tab, panelFocus, openDraft, changeStay: visits.changeStay, plans, report, sender }),
  };
  return { plans, adding: { ...adding, addWindows, paste, setPaste, addBookings } };
}
export type Adding = ReturnType<typeof useAdding>;
