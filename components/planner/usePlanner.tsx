"use client";

import { useMemo, useState } from "react";
import { type Account, isOpened, type ListedTrip } from "@/lib/cloud";
import { agendaItems } from "@/lib/model";
import { emptyPaste } from "../adding/paste/found";
import { InterestGroup, useActivityInterest } from "../library/ActivityInterest";
import type { LibraryMemory } from "../library/libraryMemory";
import { useActivityEdits } from "../library/useActivityEdits";
import { useTravelerChanges } from "../travelers/useTravelerChanges";
import type { TripsStore } from "../trips/useTrips";
import { createMemory } from "../ui/hooks/memory";
import { useOnline } from "../ui/hooks/useOnline";
import { usePageTitle } from "../ui/hooks/usePageTitle";
import { useScoped } from "../ui/hooks/useScoped";
import { useOverlay } from "./dialogs/useOverlay";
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
import { saveStatus } from "./saving/saveStatus";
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

const sectionNames = { agenda: "", activity: "Activities", hotel: "Stays", transport: "Transport" };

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
  const [closed, showClosed] = useState<string>();
  const [comparison, setComparison] = useState<HTMLDivElement | null>(null);
  const [editingColors, editColors] = useState(false);
  const cloudTrip = opened.find((c) => c.trip.id === place.trip) ?? opened[0]!;
  const trip = queue.shown(cloudTrip.trip);
  const historyKey = account.id + "/" + trip.id;
  const { overlay, open, deferral } = useOverlay(cloudTrip, historyKey);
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
    showClosed,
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
  });
  const panelFocus = usePanelFocus({ tab, busy, asking: !!asking, panels: visitPanels, sideOpen });
  const [memory] = useState(createMemory<LibraryMemory>);
  const [searches] = useState(createMemory<{ query: string }>);
  const [recent, setRecent] = useScoped<string[]>(trip.id, []);
  function added(id: string) {
    if (tab === "activity") setRecent([id, ...recent]);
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
  const { entered, unsaved } = work;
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
      const journey = trip.journeys.find((j) => j.id === id);
      if (journey) openers.openJourney(journey);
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
    stays: () => {
      if (work.typing) return true;
      if (!overlay && !asking && !group.review && !editingColors) return false;
      if (overlay && ["trips", "legend", "share"].includes(overlay.kind) && !editingColors) open(null);
      return true;
    },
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
      agenda.review,
  });
  const saving = pending || interest.writing;
  const unsentEdit = edits.drafts.some((draft) => draft.error);
  const unsent =
    recovery.decision?.error ||
    group.review?.error ||
    unsentEdit ||
    visitPanels.drafts.some((draft) => draft.failed) ||
    (overlay && saves.failedEdit === overlay);
  const offline = !online && "Offline";
  return {
    app: { account, appearance, cloud, store },
    view: { trip, cloudTrip, items, historyKey, colors, ...names },
    page,
    agenda,
    group,
    panels: { ...visitPanels, ...targets, ...closing, panelFocus, comparison, setComparison },
    openers,
    dialogs: {
      overlay,
      open,
      closed: store.closed.find((t) => t.id === closed),
      showClosed,
      editingColors,
      editColors,
    },
    saves: { ...saves, busy, pending, online },
    changes: { ...visits, ...plans },
    travelers: { ...travelers, choiceDeferred: cloudTrip.access.prompt && deferral.value !== null },
    notices,
    drafts: { ...drafts, resumable: sideOpen ? undefined : drafts.otherDraft },
    library: {
      edits,
      actions,
      memory,
      searches,
      recent,
      dismissRecent: () => setRecent([]),
      added,
    },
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
    status: {
      page: saveStatus(
        saving,
        unsent
          ? "Not saved"
          : offline || (notices.error ? "Check trip status" : interest.error && "Check activity interest"),
        work.editing,
      ),
      panel: saveStatus(
        saving,
        notices.failing || unsentEdit ? "Not saved" : offline,
        entered || !!edits.drafts.length,
      ),
    },
  };
}
export type Planner = ReturnType<typeof usePlanner>;
