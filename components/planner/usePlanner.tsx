"use client";

import { useMemo, useState } from "react";
import { type Account, isOpened, type ListedTrip } from "@/lib/cloud";
import { agendaItems } from "@/lib/model";
import { emptyPaste } from "../adding/paste/found";
import { InterestGroup, useActivityInterest } from "../library/ActivityInterest";
import { useActivityEdits } from "../library/useActivityEdits";
import { useRecent } from "../library/useRecent";
import { useTravelerChanges } from "../travelers/useTravelerChanges";
import type { TripsStore } from "../trips/useTrips";
import { useOnline } from "../ui/hooks/useOnline";
import { usePageTitle } from "../ui/hooks/usePageTitle";
import { useScoped } from "../ui/hooks/useScoped";
import { useDialogs } from "./dialogs/useDialogs";
import { useDrafts } from "./drafts/useDrafts";
import { useNotices } from "./header/useNotices";
import type { useAppearance } from "./layout/Appearance";
import { activityActions } from "./panels/activityActions";
import { addingTo } from "./panels/addingTo";
import { openTargets } from "./panels/openTargets";
import { panelOpeners } from "./panels/panelOpeners";
import { useAddWindows } from "./panels/useAddWindows";
import { usePanelClose } from "./panels/usePanelClose";
import { usePanelFocus } from "./panels/usePanelFocus";
import { useVisitPanels } from "./panels/useVisitPanels";
import { newBookings } from "./saving/newBookings";
import { newPlans } from "./saving/newPlans";
import { useRecall, useRecovery } from "./saving/Recovery";
import { plannerStatus } from "./saving/saveStatus";
import { useIncomingTrips } from "./saving/useIncomingTrips";
import { useSaveQueue } from "./saving/useSaveQueue";
import { useTripSaves } from "./saving/useTripSaves";
import { useVisitEdits } from "./saving/useVisitEdits";
import { useWork } from "./saving/useWork";
import { useArrival } from "./useArrival";
import { usePage } from "./usePage";
import { usePlace } from "./usePlace";
import { useTripColors } from "./useTripColors";
import { useTripView } from "./useTripView";
import { firstOf } from "@/lib/sure";

const sectionNames = { agenda: "", activity: "Activities", stay: "Stays", transport: "Transport" };

export type PlannerProps = {
  store: TripsStore;
  account: Account;
  cloud: ListedTrip[];
  appearance: ReturnType<typeof useAppearance>;
};

/** Puts the planner together. Each part of it comes back on its own, so that a component takes only what it needs. */
export function usePlanner({ store, account, cloud, appearance }: PlannerProps) {
  const opened = cloud.filter(isOpened);
  const place = usePlace(opened);
  const queue = useSaveQueue(store);
  const { busy, pending } = queue;
  const online = useOnline();
  const notices = useNotices(store.closed);
  const { report, setNotice, setResult } = notices;
  const [comparison, setComparison] = useState<HTMLDivElement | null>(null);
  const cloudTrip = opened.find((c) => c.trip.id === place.trip) ?? firstOf(opened);
  const trip = queue.shown(cloudTrip.trip);
  const historyKey = account.id + "/" + trip.id;
  const { dialogs, deferral, leave } = useDialogs(cloudTrip, historyKey, store);
  const { overlay, open, editingColors } = dialogs;
  const recall = useRecall(historyKey);
  const visitPanels = useVisitPanels(trip.id);
  const names = useTripView(trip, cloudTrip, account.id);
  const { identity, labels, planningFor, travelerId } = names;
  const { page, agenda, group } = usePage({
    place,
    account,
    cloudTrip,
    trip,
    names,
    panels: visitPanels,
    notices,
    open,
    showClosed: dialogs.showClosed,
  });
  const { jump, navigate, setActive, switchProfile, tab, workingDay } = page;
  const items = useMemo(() => agendaItems(trip), [trip]);
  const interest = useActivityInterest(trip.id, account.id, store.onInterest);
  const { colors, ...palette } = useTripColors(
    "itinit.colors." + account.id + "." + trip.id,
    appearance.design,
  );
  const saves = useTripSaves({
    trip,
    cloudTrip,
    store,
    saves: queue,
    history: recall.history,
    panels: visitPanels,
    overlay,
    labels,
    identity,
    starting: notices.clear,
  });
  const { asking, commitEdit, persist } = saves;
  const travelers = useTravelerChanges({
    trip,
    automatic: !!cloudTrip.automatic,
    travelerId,
    deferral,
    open,
    saves,
    switchProfile,
    setResult,
  });
  const edits = useActivityEdits(trip, pending, (next) => persist(next, false, trip, { background: true }));
  const addWindows = useAddWindows();
  const openers = panelOpeners({
    trip,
    items,
    tab,
    travelerId,
    planningFor,
    workingDay,
    group,
    panels: visitPanels,
    addWindows,
    open,
    setNotice,
    setResult,
  });
  const visits = useVisitEdits({
    trip,
    items,
    names,
    page,
    agenda,
    panels: visitPanels,
    saves,
    notices,
    open,
    openers,
  });
  const targets = openTargets(visitPanels, trip, items, edits);
  const { selected, sideOpen } = targets;
  const actions = activityActions({
    trip,
    travelerId,
    workingDay,
    group,
    panels: visitPanels,
    edits,
    selected,
    placed: targets.placed ?? targets.stay,
    addStay: openers.addStay,
    persist,
  });
  const panelFocus = usePanelFocus({ tab, busy, asking: !!asking, panels: visitPanels, sideOpen });
  const { addRecent, ...remembered } = useRecent(trip.id);
  function added(id: string) {
    if (tab === "activity") addRecent(id);
    panelFocus.focusNext({ activity: id });
  }
  const drafts = useDrafts({
    tab,
    travelerId,
    travelers: trip.travelers,
    labels,
    panels: visitPanels,
    agenda,
    navigate,
    switchProfile,
    resumed: () => panelFocus.focusNext("visit"),
  });
  const closing = usePanelClose({
    panels: visitPanels,
    panelFocus,
    edits,
    tab,
    busy,
    escape: sideOpen && !group.active,
    paused: drafts.setResumeId,
  });
  const afterSaving = { tab, travelerId, panelFocus, commitEdit, jump, report, setResult };
  const plans = newPlans({ ...afterSaving, trip, panels: visitPanels });
  const [paste, setPaste] = useScoped(trip.id, emptyPaste);
  const { addBookings } = newBookings({ ...afterSaving, planningFor });
  const adding = addingTo({
    trip,
    items,
    travelerId,
    tab,
    panels: visitPanels,
    panelFocus,
    openers,
    visits,
    plans,
    report,
    added,
    paused: drafts.setResumeId,
  });
  const work = useWork({
    panels: visitPanels,
    edits,
    group,
    overlay,
    asking: !!asking,
    editingColors,
    pending,
    failing: notices.failing,
    keeping: visits.keeping,
    pasted: !!paste.text,
  });
  const { unsaved } = work;
  const { gone, damaged } = useIncomingTrips({
    store,
    account,
    cloud,
    cloudTrip,
    trip,
    busy,
    inUse: work.inUse,
    unsaved,
    panels: visitPanels,
    edits,
    open,
    openTrip: (id) => setActive(id, true),
    reopen: (id) => {
      const transport = trip.transport.find((j) => j.id === id);
      if (transport) openers.openTransport(transport);
      else openers.edit(id);
    },
    setResult,
  });
  useArrival({
    place: { trip: place.trip, section: tab },
    page,
    shownTrip: trip.id,
    cloud,
    store,
    notices,
    stays: () => work.typing || leave() || !!asking || !!group.review,
  });
  usePageTitle([trip.title, sectionNames[tab], "ItinIt"].filter(Boolean).join(" · "));
  const recovery = useRecovery({
    trip,
    labels,
    recall,
    persist,
    panels: visitPanels,
    selected,
    setResult,
    disabled:
      busy ||
      !!edits.drafts.length ||
      !!visitPanels.active?.dirty ||
      group.active ||
      !!overlay ||
      !!asking ||
      editingColors ||
      page.readOnly,
  });
  const status = plannerStatus({
    pending,
    online,
    edits,
    group,
    interest,
    notices,
    overlay,
    panels: visitPanels,
    recovery,
    saves,
    work,
  });
  return {
    app: { account, appearance, cloud, store },
    view: { trip, cloudTrip, items, historyKey, colors, ...names },
    page,
    agenda,
    group,
    panels: { ...visitPanels, ...targets, ...closing, panelFocus, comparison, setComparison },
    openers,
    dialogs,
    saves: { ...saves, busy, pending, online },
    changes: { ...visits, ...plans },
    travelers: { ...travelers, choiceDeferred: cloudTrip.access.prompt && deferral.value !== null },
    notices,
    drafts: { ...drafts, resumable: sideOpen ? undefined : drafts.otherDraft },
    library: { edits, actions, ...remembered, added },
    interest: {
      ...interest,
      renderInterest: (activityId: string, name?: string) => (
        <InterestGroup interest={interest} activityId={activityId} name={name} disabled={busy} />
      ),
    },
    adding: { ...adding, addWindows, paste, setPaste, addBookings },
    palette,
    work: { unsaved, gone, damaged, setTyping: work.setTyping },
    recovery,
    status,
  };
}
export type Planner = ReturnType<typeof usePlanner>;
