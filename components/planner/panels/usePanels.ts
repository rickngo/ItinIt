import type { ActivityId } from "@/lib/model";
import { useState } from "react";
import { useRecent } from "../../library/useRecent";
import { useDrafts } from "../drafts/useDrafts";
import type { Saving } from "../saving/useSaving";
import { useVisitEdits } from "../saving/useVisitEdits";
import type { OpenTrip } from "../useOpenTrip";
import type { Screen } from "../useScreen";
import { activityActions } from "./activityActions";
import { openTargets } from "./openTargets";
import { panelOpeners } from "./panelOpeners";
import { useAddWindows } from "./useAddWindows";
import { usePanelClose } from "./usePanelClose";
import { usePanelFocus } from "./usePanelFocus";

function usePanelDrafts(
  { trip, names }: OpenTrip,
  { panels, page, agenda }: Screen,
  panelFocus: ReturnType<typeof usePanelFocus>,
) {
  return useDrafts({
    tab: page.tab,
    travelerId: names.travelerId,
    travelers: trip.travelers,
    labels: names.labels,
    panels,
    agenda,
    navigate: page.navigate,
    switchProfile: page.switchProfile,
    resumed: () => panelFocus.focusNext("visit"),
  });
}

export function usePanels(opened: OpenTrip, screen: Screen, { saves, saving, edits }: Saving) {
  const { trip, items, names } = opened;
  const { notices, dialogs, panels, page, agenda, group } = screen;
  const { travelerId } = names;
  const { tab, workingDay } = page;
  const { busy } = saving;
  const [comparison, setComparison] = useState<HTMLDivElement | null>(null);
  const addWindows = useAddWindows();
  const openers = panelOpeners({
    trip,
    items,
    tab,
    travelerId,
    workingDay,
    group,
    panels,
    addWindows,
    open: dialogs.open,
    setNotice: notices.setNotice,
    setResult: notices.setResult,
  });
  const visits = useVisitEdits({
    trip,
    items,
    names,
    page,
    agenda,
    panels,
    saves,
    notices,
    open: dialogs.open,
    openers,
  });
  const targets = openTargets(panels, trip, items, edits);
  const { selected, sideOpen } = targets;
  const actions = activityActions({
    trip,
    travelerId,
    workingDay,
    group,
    panels,
    edits,
    selected,
    placed: targets.placed ?? targets.stay,
    addStay: openers.addStay,
    persist: saves.persist,
  });
  const panelFocus = usePanelFocus({ tab, busy, asking: !!saving.asking, panels, sideOpen });
  const { addRecent, ...remembered } = useRecent(trip.id);
  const drafts = usePanelDrafts(opened, screen, panelFocus);
  const closing = usePanelClose({
    panels,
    panelFocus,
    edits,
    tab,
    busy,
    escape: sideOpen && !group.active,
    paused: drafts.setResumeId,
  });
  function added(ids: ActivityId[]) {
    if (tab === "activity") addRecent(ids);
    const [first] = ids;
    if (first) panelFocus.focusNext({ activity: first });
  }
  return {
    addWindows,
    openers,
    visits,
    targets,
    panel: { ...targets, ...closing, panelFocus, comparison, setComparison },
    panelFocus,
    drafts: { ...drafts, resumable: sideOpen ? undefined : drafts.otherDraft },
    library: { edits, actions, ...remembered, added },
  };
}
export type Panels = ReturnType<typeof usePanels>;
