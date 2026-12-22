"use client";

import { useEffect, useMemo, useState } from "react";
import type { Account, CloudTrip } from "@/lib/cloud";
import { type Item, agendaItems } from "@/lib/model";
import { InterestGroup, useActivityInterest } from "./ActivityInterest";
import { useAgendaSettings } from "./AgendaSettings";
import { useAppearance } from "./Appearance";
import type { LibraryMemory, LibrarySection } from "./Library";
import { usePersonalHistory } from "./Recovery";
import type { Overlay } from "./overlay";
import { panelOpeners } from "./panelOpeners";
import { useSelection } from "./selection";
import { useActivityActions } from "./useActivityActions";
import { useActivityEdits } from "./useActivityEdits";
import { useDrafts } from "./useDrafts";
import { useIncomingTrips } from "./useIncomingTrips";
import { useNotices } from "./useNotices";
import { usePanelFocus } from "./usePanelFocus";
import { useOnline } from "./useQuiet";
import { useSaveQueue } from "./useSaveQueue";
import { useTravelerChanges } from "./useTravelerChanges";
import { useTripColors } from "./useTripColors";
import { useTripSaves } from "./useTripSaves";
import { useTripView } from "./useTripView";
import type { TripsStore } from "./useTrips";
import { useVisitEdits } from "./useVisitEdits";
import { useVisitPanels } from "./useVisitPanels";
import { useWorkspace, useWorkspaceLayout } from "./useWorkspace";

export type PlannerTab = "agenda" | LibrarySection;
export type PlannerProps = {
  store: TripsStore;
  account: Account;
  cloud: CloudTrip[];
  appearance: ReturnType<typeof useAppearance>;
};
function openingTrip(cloud: CloudTrip[]) {
  let last: string | null = null;
  try {
    last = localStorage.getItem("itinit.active");
  } catch {
    // Without storage, open the first trip.
  }
  return (
    cloud.find((c) => c.trip.id === last) ??
    cloud.find((c) => c.access.prompt || c.automatic) ??
    cloud[0]
  ).trip.id;
}

/** Everything the planner's parts share: the open trip, what is on screen, and how to change it. */
export function usePlanner({ store, account, cloud, appearance }: PlannerProps) {
  const [selection, select] = useState(() => openingTrip(cloud));
  const queue = useSaveQueue(store);
  const { busy, writing } = queue;
  const online = useOnline();
  const [overlay, open] = useState<Overlay | null>(null);
  const [tab, setTab] = useState<PlannerTab>("agenda");
  const notices = useNotices();
  const { setError, setResult } = notices;
  const [comparison, setComparison] = useState<HTMLDivElement | null>(null);
  const cloudEntry = cloud.find((c) => c.trip.id === selection) ?? cloud[0];
  const trip = queue.shown(cloudEntry.trip);
  const [reveal, setReveal] = useState<{ day: string; now?: boolean; entry?: string; region?: string }>();
  const historyKey = account.id + "/" + trip.id;
  const history = usePersonalHistory(historyKey);
  const [recoveryFailed, setRecoveryFailed] = useState(false);
  const panels = useVisitPanels(trip.id);
  const { panel } = panels;
  const [libraryMemory] = useState(() => new Map<string, LibraryMemory>());
  function jump(day: string, entry?: string, region?: string) {
    workspace.closeDrawer();
    workspace.focus(day);
    setReveal({ day, entry, region });
  }
  function showOnAgenda(item: Item) {
    panels.switchTo();
    if (!item.date) return;
    setTab("agenda");
    if (item.kind === "idea" && !item.blockId && !agenda.anytime) agenda.change({ anytime: true });
    if (item.pathId && !item.attendeeIds?.includes(travelerId))
      switchProfile(item.attendeeIds?.[0] ?? item.pathId);
    jump(item.date, item.id, item.kind === "idea" ? item.blockId || undefined : undefined);
    open(null);
  }
  const view = useTripView(trip, cloudEntry, account.id);
  const { identity, labels, profiles, planningFor, travelerId } = view;
  const agenda = useAgendaSettings(trip, account.id, travelerId);
  const layout = useWorkspaceLayout();
  const compact = layout.navigation === "compact";
  const workspace = useWorkspace("itinit.workspace." + account.id + "." + trip.id, compact);
  const group = useSelection(trip, () => {
    panels.switchTo();
    workspace.closeDrawer();
    agenda.setPanel(undefined);
    setResult("");
  });
  const [journeySearches] = useState(() => new Map<string, string>());
  const focusDay = workspace.day;
  const workingDay = focusDay >= trip.startDate && focusDay <= trip.endDate ? focusDay : trip.startDate;

  function switchProfile(id: string) {
    group.cancel();
    panels.switchTo();
    open(null);
    setResult("");
    view.select(id);
  }
  const entries = useMemo(() => agendaItems(trip), [trip]);
  const interest = useActivityInterest(trip.id, account.id, store.interestSignal);
  const colors = useTripColors("itinit.colors." + account.id + "." + trip.id, appearance.design);
  const [editingColors, editColors] = useState(false);
  const saves = useTripSaves({
    trip,
    cloudEntry,
    store,
    saves: queue,
    history,
    panels,
    overlay,
    labels,
    identity,
    starting: notices.clear,
  });
  const { persist, asking, answer } = saves;
  const travelers = useTravelerChanges({
    trip,
    cloudEntry,
    historyKey,
    travelerId,
    overlay,
    open,
    saves,
    switchProfile,
    setResult,
  });
  const setActive = (id: string) => {
    group.cancel();
    setResult("");
    panels.switchTo();
    select(id);
    try {
      localStorage.setItem("itinit.active", id);
    } catch {}
    workspace.closeDrawer();
    setReveal(undefined);
    setTab("agenda");
  };
  const edits = useActivityEdits(trip, writing, (next) => persist(next, false, trip, { background: true }));
  const openers = panelOpeners({
    trip,
    entries,
    tab,
    travelerId,
    planningFor,
    workingDay,
    group,
    panels,
    workspace,
    open,
    setError,
    setResult,
  });
  const { show, edit, openJourney } = openers;
  const visits = useVisitEdits({
    trip,
    entries,
    tab,
    travelerId,
    identity,
    labels,
    overlay,
    agenda,
    panels,
    saves,
    setResult,
    report: notices.report,
    open,
    show,
    edit,
    jump,
    showOnAgenda,
  });
  const disabled = busy;
  const toggleInterest = (id: string) => {
    void interest.toggle(
      id,
      cloudEntry.needsRecordUpgrade
        ? async () => {
            await persist(trip);
          }
        : undefined,
    );
  };
  const renderInterest = (activityId: string, name?: string) => (
    <InterestGroup
      interest={interest}
      activityId={activityId}
      name={name}
      disabled={disabled}
      onToggle={() => toggleInterest(activityId)}
    />
  );
  function navigate(next: typeof tab) {
    if (next === tab) return;
    group.cancel();
    setResult("");
    panels.switchTo();
    agenda.setPanel(undefined);
    agenda.setReview(false);
    setTab(next);
    workspace.closeDrawer();
    if (tab === "agenda") setReveal(undefined);
  }
  const selected = panel?.kind === "details" ? edits.find(panel.id) : undefined;
  const { actions, entry, anyEntry } = useActivityActions({
    trip,
    tab,
    travelerId,
    workingDay,
    group,
    panels,
    edits,
    selected,
    persist,
    openStay: openers.openStay,
  });
  const sideOpen = !!panels.active || panel?.kind === "general" || (panel?.kind === "details" && !!selected);
  const unfinished =
    !!entry?.name &&
    !(
      tab === "activity" ||
      (tab === "agenda" &&
        workspace.open &&
        (workspace.section === "activity" || workspace.section === "all"))
    );
  const panelFocus = usePanelFocus({
    tab,
    busy,
    asking: !!asking,
    panels,
    sideOpen,
    selecting: group.active,
  });
  const drafts = useDrafts({
    tab,
    travelerId,
    profiles,
    labels,
    panels,
    agenda,
    navigate,
    switchProfile,
    resumed: () => panelFocus.focusNext("visit"),
  });
  // With no panel open, unsaved work is one icon in the header. Nothing on the page moves.
  const resumable = sideOpen ? undefined : drafts.otherDraft;
  const unsaved = !!(edits.drafts.length || panels.drafts.length || entry?.name);
  const unsavedAnywhere =
    writing || !!group.review || edits.hasPending || panels.sessions.some((s) => s.dirty) || anyEntry;
  useEffect(() => {
    if (!unsavedAnywhere) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsavedAnywhere]);
  const inUse =
    writing ||
    group.active ||
    editingColors ||
    !!asking ||
    edits.drafts.some((d) => !d.error) ||
    (!!overlay && ["item", "split", "trip-settings", "travelers"].includes(overlay.kind));
  const gone = useIncomingTrips({
    store,
    account,
    cloud,
    cloudEntry,
    trip,
    busy,
    inUse,
    unsaved,
    panels,
    edits,
    open,
    openTrip: setActive,
    reopen: (id) => {
      const journey = trip.journeys.find((j) => j.id === id);
      if (journey) openJourney(journey);
      else edit(id);
    },
    setResult,
  });
  const editing =
    group.review ||
    editingColors ||
    asking ||
    unsaved ||
    panels.active ||
    (overlay && ["new", "item", "picker", "split", "trip-settings", "travelers"].includes(overlay.kind));
  // Overview is a temporary review mode, never a traveler or a saved profile.
  const overview = agenda.everyone && profiles.length > 1 && tab === "agenda";
  function review(mode: boolean | "everyone") {
    panels.switchTo();
    workspace.closeDrawer();
    group.cancel();
    agenda.setPanel(undefined);
    agenda.setReview(mode);
  }
  // The visit form shows its own booking question. Leaving the form answers it.
  const formQuestion =
    asking?.editorId && asking.question.kind === "bookings"
      ? { editorId: asking.editorId, question: asking.question }
      : undefined;
  const leftFormQuestion = !!formQuestion && formQuestion.editorId !== panels.active?.initial.id;
  useEffect(() => {
    if (leftFormQuestion) answer("cancel");
  }, [leftFormQuestion, answer]);

  return {
    account,
    appearance,
    cloud,
    cloudEntry,
    store,
    historyKey,
    history,
    trip,
    entries,
    ...view,
    ...colors,
    ...saves,
    ...travelers,
    ...openers,
    ...visits,
    ...drafts,
    ...notices,
    tab,
    setTab,
    navigate,
    setActive,
    switchProfile,
    review,
    reveal,
    setReveal,
    jump,
    showOnAgenda,
    agenda,
    layout,
    compact,
    workspace,
    workingDay,
    overview,
    overlay,
    open,
    panel,
    panels,
    selected,
    sideOpen,
    panelFocus,
    resumable,
    unfinished,
    unsaved,
    editing,
    gone,
    group,
    edits,
    actions,
    entry,
    interest,
    toggleInterest,
    renderInterest,
    editingColors,
    editColors,
    formQuestion,
    comparison,
    setComparison,
    libraryMemory,
    journeySearches,
    recoveryFailed,
    setRecoveryFailed,
    online,
    busy,
    disabled,
    writing,
    saving: writing || interest.writing,
  };
}
export type Planner = ReturnType<typeof usePlanner>;
