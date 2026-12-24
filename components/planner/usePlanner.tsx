"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { TripSection } from "@/lib/address";
import type { Account, CloudTrip } from "@/lib/cloud";
import { agendaItems, type AgendaItem, isPlacedActivity, journeyWith, type StayItem } from "@/lib/model";
import { InterestGroup, useActivityInterest } from "../library/ActivityInterest";
import { useAgendaSettings } from "../agenda/AgendaSettings";
import type { LibraryMemory } from "../library/Library";
import { useSelection } from "../selection/selection";
import { useActivityEdits } from "../library/useActivityEdits";
import { useOnline } from "../ui/useQuiet";
import { useTravelerChanges } from "../travelers/useTravelerChanges";
import type { TripsStore } from "../trips/useTrips";
import { useAppearance } from "./Appearance";
import { usePersonalHistory } from "./Recovery";
import type { Overlay } from "./overlay";
import { panelOpeners } from "./panelOpeners";
import { useActivityActions } from "./useActivityActions";
import { useDrafts } from "./useDrafts";
import { useIncomingTrips } from "./useIncomingTrips";
import { useNotices } from "./useNotices";
import { usePanelFocus } from "./usePanelFocus";
import { useBackButton, usePlace } from "./usePlace";
import { useSaveQueue } from "./useSaveQueue";
import { useTripColors } from "./useTripColors";
import { useTripSaves } from "./useTripSaves";
import { useTripView } from "./useTripView";
import { useVisitEdits } from "./useVisitEdits";
import { useVisitPanels } from "./useVisitPanels";
import { useWorkspace, useWorkspaceLayout } from "./useWorkspace";

export type PlannerTab = TripSection;
const sectionNames = { agenda: "", activity: "Activities", hotel: "Stays", transport: "Transport" };
export type PlannerProps = {
  store: TripsStore;
  account: Account;
  cloud: CloudTrip[];
  appearance: ReturnType<typeof useAppearance>;
};
/** Everything the planner's parts share: the open trip, what is on screen, and how to change it. */
export function usePlanner({ store, account, cloud, appearance }: PlannerProps) {
  const { trip: selection, section: tab, go } = usePlace(cloud);
  const setTab = (section: PlannerTab) => go({ section });
  const queue = useSaveQueue(store);
  const { busy, writing } = queue;
  const online = useOnline();
  const [overlay, open] = useState<Overlay | null>(null);
  const notices = useNotices();
  const { setError, setResult } = notices;
  const [comparison, setComparison] = useState<HTMLDivElement | null>(null);
  const cloudEntry = cloud.find((c) => c.trip.id === selection) ?? cloud[0]!;
  const trip = queue.shown(cloudEntry.trip);
  const [reveal, setReveal] = useState<{ day: string; entry?: string; region?: string }>();
  const historyKey = account.id + "/" + trip.id;
  const history = usePersonalHistory(historyKey);
  const [recoveryFailed, setRecoveryFailed] = useState(false);
  const panels = useVisitPanels(trip.id);
  const { panel } = panels;
  const [libraryMemory] = useState(() => new Map<string, LibraryMemory>());
  function jump(day: string, entry?: string, region?: string) {
    workspace.focus(day);
    setReveal({ day, entry, region });
  }
  function showOnAgenda(item: AgendaItem) {
    panels.switchTo();
    setTab("agenda");
    if (item.kind === "idea" && !item.parentId && !agenda.anytime) agenda.change({ anytime: true });
    if (item.kind === "visit" && item.pathId && !item.attendeeIds.includes(travelerId))
      switchProfile(item.attendeeIds[0] ?? item.pathId);
    jump(item.date, item.id, item.kind === "idea" ? item.parentId : undefined);
    open(null);
  }
  const view = useTripView(trip, cloudEntry, account.id);
  const { identity, labels, profiles, planningFor, travelerId } = view;
  const layout = useWorkspaceLayout();
  const compact = layout.navigation === "compact";
  const agenda = useAgendaSettings(trip, account.id, {
    phone: compact,
    person: travelerId,
    owner: cloudEntry.clockTraveler ?? (cloudEntry.role === "owner" ? cloudEntry.access.selfId : undefined),
  });
  const workspace = useWorkspace("itinit.workspace." + account.id + "." + trip.id);
  const group = useSelection(trip, () => {
    panels.switchTo();
    agenda.setPanel(undefined);
    setResult("");
  });
  const [journeySearches] = useState(() => new Map<string, string>());
  const focusDay = workspace.day;
  const workingDay = focusDay >= trip.startDate && focusDay <= trip.endDate ? focusDay : trip.startDate;

  // During the trip, a phone opens on today.
  const today = compact ? agenda.now?.day : undefined;
  const opened = useRef("");
  const openToday = useEffectEvent((day: string) => jump(day));
  useEffect(() => {
    if (!today || opened.current === trip.id) return;
    opened.current = trip.id;
    openToday(today);
  }, [today, trip.id]);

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
  const { persist, asking } = saves;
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
  /** `instead` takes the place of a trip that is gone, so that Back doesn't return to it. */
  const setActive = (id: string, instead = false, section: PlannerTab = "agenda") => {
    group.cancel();
    setResult("");
    panels.switchTo();
    setReveal(undefined);
    go({ trip: id, section }, instead);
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
    open,
    setError,
    setResult,
  });
  const { adjust, edit, openJourney } = openers;
  const visits = useVisitEdits({
    trip,
    entries,
    tab,
    travelerId,
    identity,
    labels,
    compact,
    agenda,
    panels,
    saves,
    setResult,
    report: notices.report,
    open,
    adjust,
    edit,
    show: openers.show,
    jump,
    showOnAgenda,
  });
  const disabled = busy;
  const toggleInterest = (id: string) => void interest.toggle(id);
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
    if (tab === "agenda") setReveal(undefined);
  }
  const selected = panel?.kind === "details" ? edits.find(panel.id) : undefined;
  const placed =
    panel?.kind === "placed" ? entries.filter(isPlacedActivity).find((e) => e.id === panel.id) : undefined;
  const stay =
    panel?.kind === "stay"
      ? entries.find((e): e is StayItem => e.kind === "stay" && e.id === panel.id)
      : undefined;
  const journey = panel?.kind === "journey" ? journeyWith(trip, panel.id) : undefined;
  const { actions, entry, anyEntry } = useActivityActions({
    trip,
    tab,
    travelerId,
    workingDay,
    group,
    panels,
    edits,
    selected,
    placed: placed ?? stay,
    persist,
    addStay: openers.addStay,
  });
  const sideOpen =
    !!panels.active ||
    !!placed ||
    !!stay ||
    !!journey ||
    panel?.kind === "general" ||
    (panel?.kind === "details" && !!selected);
  const unfinished =
    !!entry?.name &&
    !(
      tab === "activity" ||
      (tab === "agenda" &&
        !compact &&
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
  const [typing, setTyping] = useState(false);
  const entered = typing || visits.keeping || (!!panel && "unsaved" in panel && !!panel.unsaved);
  const unsaved = entered || !!(edits.drafts.length || panels.drafts.length || entry?.name);
  const unsavedAnywhere =
    entered ||
    writing ||
    !!group.review ||
    edits.hasPending ||
    panels.sessions.some((s) => s.dirty) ||
    anyEntry;
  useEffect(() => {
    if (!unsavedAnywhere) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsavedAnywhere]);
  const inUse =
    writing ||
    entered ||
    group.active ||
    editingColors ||
    !!asking ||
    edits.drafts.some((d) => !d.error) ||
    (!!overlay && ["hotel", "split", "trip-settings", "travelers"].includes(overlay.kind));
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
    openTrip: (id) => setActive(id, true),
    reopen: (id) => {
      const journey = trip.journeys.find((j) => j.id === id);
      if (journey) openJourney(journey);
      else edit(id);
    },
    setResult,
  });
  useBackButton({ trip: selection, section: tab }, (next) => {
    // Like a click, Back doesn't reach behind a dialog. It closes one that holds no answers.
    if (typing) return false;
    if (overlay || asking || group.review || editingColors) {
      if (overlay && ["trips", "legend", "share"].includes(overlay.kind) && !editingColors) open(null);
      return false;
    }
    if (next.trip === trip.id) navigate(next.section);
    else if (cloud.some((c) => c.trip.id === next.trip)) setActive(next.trip, false, next.section);
    else {
      setResult("That trip was deleted or is no longer shared with you");
      return false;
    }
    return true;
  });
  useEffect(() => {
    const before = document.title;
    document.title = [trip.title, sectionNames[tab], "ItinIt"].filter(Boolean).join(" · ");
    return () => void (document.title = before);
  }, [trip.title, tab]);
  const editing =
    group.review ||
    editingColors ||
    asking ||
    unsaved ||
    panels.active ||
    (overlay && ["new", "hotel", "split", "trip-settings", "travelers"].includes(overlay.kind));
  // Overview is a temporary review mode, never a traveler or a saved profile.
  const overview = agenda.everyone && profiles.length > 1 && tab === "agenda";
  function review(mode: boolean | "everyone") {
    panels.switchTo();
    group.cancel();
    agenda.setPanel(undefined);
    agenda.setReview(mode);
  }
  return {
    setTyping,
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
    placed,
    stay,
    journey,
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
