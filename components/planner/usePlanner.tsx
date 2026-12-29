"use client";

import { useMemo, useState } from "react";
import { setAddress, type TripSection } from "@/lib/address";
import { type Account, isOpened, type TripEntry } from "@/lib/cloud";
import { agendaItems, type AgendaItem, isPlacedActivity, type StayItem } from "@/lib/model";
import { InterestGroup, useActivityInterest } from "../library/ActivityInterest";
import { emptyPaste } from "../adding/paste/found";
import { useAgendaSettings } from "../agenda/controls/AgendaSettings";
import type { LibraryMemory } from "../library/Library";
import { useSelection } from "../selection/selection";
import { useActivityEdits } from "../library/useActivityEdits";
import { createMemory } from "../ui/hooks/memory";
import { useListener } from "../ui/hooks/useListener";
import { useOnline } from "../ui/hooks/useOnline";
import { usePageTitle } from "../ui/hooks/usePageTitle";
import { useScoped } from "../ui/hooks/useScoped";
import { useTravelerChanges } from "../travelers/useTravelerChanges";
import type { TripsStore } from "../trips/useTrips";
import { useAppearance } from "./layout/Appearance";
import { type Decision, usePersonalHistory } from "./saving/Recovery";
import { useOverlay } from "./dialogs/useOverlay";
import { addingTo } from "./panels/addingTo";
import { panelOpeners } from "./panels/panelOpeners";
import { activityActions } from "./panels/activityActions";
import { useDrafts } from "./drafts/useDrafts";
import { newBookings } from "./saving/newBookings";
import { newPlans } from "./saving/newPlans";
import { useIncomingTrips } from "./saving/useIncomingTrips";
import { useNotices } from "./header/useNotices";
import { useAddWindows } from "./panels/useAddWindows";
import { usePanelFocus } from "./panels/usePanelFocus";
import { useBackButton, usePlace } from "./usePlace";
import { useSaveQueue } from "./saving/useSaveQueue";
import { useTripColors } from "./useTripColors";
import { useTripSaves } from "./saving/useTripSaves";
import { useTripView } from "./useTripView";
import { useVisitEdits } from "./saving/useVisitEdits";
import { useVisitPanels } from "./panels/useVisitPanels";
import { useWorkspace, useWorkspaceLayout } from "./layout/useWorkspace";

export type PlannerTab = TripSection;
const sectionNames = { agenda: "", activity: "Activities", hotel: "Stays", transport: "Transport" };
export type PlannerProps = {
  store: TripsStore;
  account: Account;
  cloud: TripEntry[];
  appearance: ReturnType<typeof useAppearance>;
};
export function usePlanner({ store, account, cloud, appearance }: PlannerProps) {
  const opened = cloud.filter(isOpened);
  const { trip: selection, section: tab, go } = usePlace(opened);
  const setTab = (section: PlannerTab) => go({ section });
  const queue = useSaveQueue(store);
  const { busy, pending } = queue;
  const online = useOnline();
  const notices = useNotices(store.closed);
  const { setNotice, setResult } = notices;
  const [closed, showClosed] = useState<string>();
  const [comparison, setComparison] = useState<HTMLDivElement | null>(null);
  const cloudEntry = opened.find((c) => c.trip.id === selection) ?? opened[0]!;
  const trip = queue.shown(cloudEntry.trip);
  const historyKey = account.id + "/" + trip.id;
  const { overlay, open, deferral } = useOverlay(cloudEntry, historyKey);
  const [reveal, setReveal] = useState<{ day: string; entry?: string; region?: string }>();
  const history = usePersonalHistory(historyKey);
  const recoveryDecision = useScoped<Decision | undefined>(historyKey, undefined);
  const panels = useVisitPanels(trip.id);
  const { panel } = panels;
  const [libraryMemory] = useState(createMemory<LibraryMemory>);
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
  const { identity, labels, planningFor, travelerId } = view;
  const layout = useWorkspaceLayout();
  const compact = layout.navigation === "compact";
  const agenda = useAgendaSettings(trip, account.id, {
    phone: compact,
    person: travelerId,
    owner: cloudEntry.clockTraveler ?? (cloudEntry.role === "owner" ? cloudEntry.access.selfId : undefined),
  });
  const workspace = useWorkspace(
    "itinit.workspace." + account.id + "." + trip.id,
    compact ? agenda.now?.day : undefined,
  );
  const group = useSelection(trip, () => {
    panels.switchTo();
    agenda.setPanel(undefined);
    setResult("");
  });
  const [journeySearches] = useState(createMemory<{ query: string }>);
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
  const interest = useActivityInterest(trip.id, account.id, store.onInterest);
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
    automatic: !!cloudEntry.automatic,
    travelerId,
    deferral,
    open,
    saves,
    switchProfile,
    setResult,
  });
  const setActive = (id: string, instead = false, section: PlannerTab = "agenda") => {
    group.cancel();
    setResult("");
    panels.switchTo();
    setReveal(undefined);
    go({ trip: id, section }, instead);
  };
  const goneMessage = "That trip was deleted or is no longer shared with you";
  function visitTrip(id: string, found: "opened" | "closed" | "gone", section?: PlannerTab) {
    if (found === "opened") setActive(id, false, section);
    else if (found === "closed") showClosed(id);
    else setResult(goneMessage);
  }
  const edits = useActivityEdits(trip, pending, (next) => persist(next, false, trip, { background: true }));
  const addWindows = useAddWindows();
  const openers = panelOpeners({
    trip,
    entries,
    tab,
    travelerId,
    planningFor,
    workingDay,
    group,
    panels,
    addWindows,
    open,
    setNotice,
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
    forget: notices.forget,
    open,
    adjust,
    edit,
    show: openers.show,
    jump,
    showOnAgenda,
  });
  const toggleInterest = (id: string) => void interest.toggle(id);
  const renderInterest = (activityId: string, name?: string) => (
    <InterestGroup
      interest={interest}
      activityId={activityId}
      name={name}
      disabled={busy}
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
  const journey = panel?.kind === "journey" ? trip.journeys.find((j) => j.id === panel.id) : undefined;
  const actions = activityActions({
    trip,
    travelerId,
    workingDay,
    group,
    panels,
    edits,
    selected,
    placed: placed ?? stay,
    addStay: openers.addStay,
  });
  const sideOpen =
    !!panels.active || !!placed || !!stay || !!journey || (panel?.kind === "details" && !!selected);
  const panelFocus = usePanelFocus({
    tab,
    busy,
    asking: !!asking,
    panels,
    sideOpen,
  });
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
    panels,
    agenda,
    navigate,
    switchProfile,
    resumed: () => panelFocus.focusNext("visit"),
  });
  const plans = newPlans({
    trip,
    tab,
    travelerId,
    panels,
    panelFocus,
    commitEdit: saves.commitEdit,
    jump,
    report: notices.report,
    setResult,
  });
  const [paste, setPaste] = useScoped(trip.id, emptyPaste);
  const { addBookings } = newBookings({
    tab,
    travelerId,
    planningFor,
    panelFocus,
    commitEdit: saves.commitEdit,
    jump,
    report: notices.report,
    setResult,
  });
  const adding = addingTo({
    trip,
    entries,
    travelerId,
    tab,
    panels,
    panelFocus,
    openers,
    visits,
    plans,
    report: notices.report,
    added,
    paused: drafts.setResumeId,
  });
  const resumable = sideOpen ? undefined : drafts.otherDraft;
  const [typing, setTyping] = useState(false);
  const entered = typing || visits.keeping || (!!panel && "unsaved" in panel && !!panel.unsaved);
  const unsaved = entered || !!(edits.drafts.length || panels.drafts.length);
  const unsavedAnywhere =
    entered ||
    pending ||
    notices.failing ||
    !!group.review ||
    edits.hasPending ||
    !!paste.text ||
    panels.sessions.some((s) => s.dirty);
  useListener("window", "beforeunload", (event) => event.preventDefault(), { active: unsavedAnywhere });
  const inUse =
    pending ||
    entered ||
    group.active ||
    editingColors ||
    !!asking ||
    edits.drafts.some((d) => !d.error) ||
    (!!overlay && ["split", "trip-settings", "travelers"].includes(overlay.kind));
  const { gone, damaged } = useIncomingTrips({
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
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (typing) return false;
    if (overlay || asking || group.review || editingColors) {
      if (overlay && ["trips", "legend", "share"].includes(overlay.kind) && !editingColors) open(null);
      return false;
    }
    if (next.trip === trip.id) navigate(next.section);
    else if (opened.some((c) => c.trip.id === next.trip)) setActive(next.trip, false, next.section);
    else if (cloud.some((c) => c.trip.id === next.trip)) {
      const stay = () => setAddress({ trip: trip.id, section: tab }, true);
      store.openTrip(next.trip).then(
        (found) => {
          if (found !== "opened") stay();
          visitTrip(next.trip, found, next.section);
        },
        (e: unknown) => {
          stay();
          notices.report("open that trip", e);
        },
      );
    } else {
      setResult(goneMessage);
      return false;
    }
    return true;
  });
  usePageTitle([trip.title, sectionNames[tab], "ItinIt"].filter(Boolean).join(" · "));
  const editing =
    group.review ||
    editingColors ||
    asking ||
    unsaved ||
    panels.active ||
    (overlay && ["new", "split", "trip-settings", "travelers"].includes(overlay.kind));
  const overview = agenda.everyone && trip.travelers.length > 1 && tab === "agenda";
  function review(mode: boolean | "everyone") {
    panels.switchTo();
    group.cancel();
    agenda.setPanel(undefined);
    agenda.setReview(mode);
  }
  return {
    closed: store.closed.find((t) => t.id === closed),
    showClosed,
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
    choiceDeferred: cloudEntry.access.prompt && deferral.value !== null,
    ...openers,
    ...visits,
    ...drafts,
    ...notices,
    tab,
    setTab,
    navigate,
    setActive,
    visitTrip,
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
    entered,
    unsaved,
    editing,
    gone,
    damaged,
    group,
    edits,
    actions,
    addWindows,
    ...plans,
    ...adding,
    paste,
    setPaste,
    addBookings,
    added,
    recent,
    dismissRecent: () => setRecent([]),
    interest,
    toggleInterest,
    renderInterest,
    editingColors,
    editColors,
    comparison,
    setComparison,
    libraryMemory,
    journeySearches,
    recoveryDecision,
    online,
    busy,
    pending,
    saving: pending || interest.writing,
  };
}
export type Planner = ReturnType<typeof usePlanner>;
