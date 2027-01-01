import type { Panels } from "./panels/usePanels";
import { useRecovery } from "./saving/Recovery";
import { useIncomingTrips } from "./saving/useIncomingTrips";
import type { Saving } from "./saving/useSaving";
import { useWork } from "./saving/useWork";
import type { Adding } from "./useAdding";
import { useArrival } from "./useArrival";
import type { OpenTrip, PlannerProps } from "./useOpenTrip";
import type { Screen } from "./useScreen";

/** Undo, the Back button and friends' changes, which all wait for what the traveler is in the middle of. */
export function useInterruptions(
  { store, account, cloud }: PlannerProps,
  { place, cloudTrip, trip, names }: OpenTrip,
  { notices, dialogs, leave, panels, page, group }: Screen,
  { recall, saves, saving, edits }: Saving,
  { openers, visits, targets }: Panels,
  { paste }: Adding["adding"],
) {
  const { overlay, open, editingColors } = dialogs;
  const { busy, pending } = saving;
  const { setResult } = notices;
  const asking = !!saving.asking;
  const work = useWork({
    panels,
    edits,
    group,
    overlay,
    asking,
    editingColors,
    pending,
    failing: notices.failing,
    keeping: visits.keeping,
    pasted: !!paste.text,
  });
  const incoming = useIncomingTrips({
    store,
    account,
    cloud,
    cloudTrip,
    trip,
    busy,
    inUse: work.inUse,
    unsaved: work.unsaved,
    panels,
    edits,
    open,
    openTrip: (id) => page.setActive(id, true),
    reopen: openers.reopen,
    setResult,
  });
  useArrival({
    place: { trip: place.trip, section: page.tab },
    page,
    shownTrip: trip.id,
    cloud,
    store,
    notices,
    stays: () => work.typing || leave() || asking || !!group.review,
  });
  const recovery = useRecovery({
    trip,
    labels: names.labels,
    recall,
    persist: saves.persist,
    panels,
    selected: targets.selected,
    setResult,
    disabled:
      busy ||
      !!edits.drafts.length ||
      !!panels.active?.dirty ||
      group.active ||
      !!overlay ||
      asking ||
      editingColors ||
      page.readOnly,
  });
  return { work, incoming, recovery };
}
