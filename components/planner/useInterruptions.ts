import type { Panels } from "./panels/usePanels";
import { useRecovery } from "./saving/Recovery";
import { usePanelFollowsTrip } from "./panels/usePanelFollowsTrip";
import { useIncomingTrips } from "./saving/useIncomingTrips";
import type { Saving } from "./saving/useSaving";
import { useWork } from "./saving/useWork";
import type { Adding } from "./useAdding";
import { useArrival } from "./useArrival";
import type { OpenTrip, PlannerProps } from "./useOpenTrip";
import type { Screen } from "./useScreen";

type Work = ReturnType<typeof useWork>;

function useUnfinishedWork(
  { notices, dialogs, panels, group }: Screen,
  { saving, edits }: Saving,
  { visits }: Panels,
  { paste }: Adding["adding"],
) {
  return useWork({
    panels,
    edits,
    group,
    overlay: dialogs.overlay,
    asking: !!saving.asking,
    editingColors: dialogs.editingColors,
    pending: saving.pending,
    failing: notices.failing,
    keeping: visits.keeping,
    pasted: !!paste.text,
  });
}

function useIncoming(
  { store, account, cloud }: PlannerProps,
  { cloudTrip, trip }: OpenTrip,
  { notices, dialogs, panels, page }: Screen,
  { saving, edits }: Saving,
  { openers }: Panels,
  { inUse, unsaved }: Work,
) {
  const incoming = useIncomingTrips({
    store,
    account,
    cloud,
    cloudTrip,
    trip,
    inUse,
    unsaved,
    panels,
    edits,
    open: dialogs.open,
    openTrip: (id) => page.setActive(id, true),
    setResult: notices.setResult,
  });
  usePanelFollowsTrip({ trip, busy: saving.busy, panels, reopen: openers.reopen });
  return incoming;
}

function useUndoing(
  { trip, names }: OpenTrip,
  { notices, dialogs, panels, page, group }: Screen,
  { recall, saves, saving, edits }: Saving,
  { targets }: Panels,
) {
  return useRecovery({
    trip,
    labels: names.labels,
    recall,
    persist: saves.persist,
    panels,
    selected: targets.selected,
    setResult: notices.setResult,
    disabled:
      saving.busy ||
      !!edits.drafts.length ||
      !!panels.active?.dirty ||
      group.active ||
      !!dialogs.overlay ||
      !!saving.asking ||
      dialogs.editingColors ||
      page.readOnly,
  });
}

export function useInterruptions(
  props: PlannerProps,
  opened: OpenTrip,
  screen: Screen,
  saved: Saving,
  parts: Panels,
  adding: Adding["adding"],
) {
  const { notices, leave, page, group } = screen;
  const work = useUnfinishedWork(screen, saved, parts, adding);
  const incoming = useIncoming(props, opened, screen, saved, parts, work);
  useArrival({
    place: { trip: opened.place.trip, section: page.tab },
    page,
    shownTrip: opened.trip.id,
    cloud: props.cloud,
    store: props.store,
    notices,
    stays: () => work.typing || leave() || !!saved.saving.asking || !!group.review,
  });
  const recovery = useUndoing(opened, screen, saved, parts);
  return { work, incoming, recovery };
}
