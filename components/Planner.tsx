"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  PanelLeftClose,
  PanelLeftOpen,
  CircleUserRound,
  CalendarDays,
  MapPin,
  BedDouble,
  Pencil,
  Share2,
  ChevronDown,
  Plus,
  TrainFront,
  Check,
  Cloud,
  Laptop,
  ArrowUpRight,
  Globe2,
  Route,
  LogIn,
  Copy,
  Link2,
  Unlink,
  UserPlus,
  X,
  LoaderCircle,
  Palette as PaletteIcon,
} from "lucide-react";
import {
  InterestButton,
  useActivityInterest,
} from "./ActivityInterest";
import ActivityPanel, { ManageGeneral, PanelHeader } from "./ActivityPanel";
import type { ActivityActions } from "./ActivityCollection";
import { useActivityEdits } from "./useActivityEdits";
import { useVisitPanels, type VisitEditor } from "./useVisitPanels";
import "./activities.css";
import { GroupEdits, SelectButton, SelectionBar } from "./GroupEdits";
import { Recovery, usePersonalHistory } from "./Recovery";
import { useSelection } from "./selection";
import "./group-edits.css";
import ActivityPicker from "./ActivityPicker";
import { AccountSettings, JoinedTrip } from "./Account";
import { ItineraryNames } from "./ItineraryNames";
import { Travelers } from "./Travelers";
import SplitEditor, { type PlanMode } from "./SplitEditor";
import Agenda from "./Agenda";
import { AgendaControls, useAgendaSettings } from "./AgendaSettings";
import { Appearance, useAppearance } from "./Appearance";
import { Swallow, TripArtwork } from "./TripArtwork";
import { useWorkspace, useWorkspaceLayout } from "./useWorkspace";
import { startDraftDrag } from "./agendaDrag";
import { ColorEditor, designColors, type Palette } from "./CategoryColors";
import Library, { type LibrarySection, type LibraryMemory } from "./Library";
import StayEditor from "./StayEditor";
import { coverage, dateRange, sameDates, type Dates } from "@/lib/accommodation";
import JourneyEditor from "./JourneyEditor";
import Transport from "./Transport";
import { Accommodation } from "./TripLogistics";
import {
  applyItem,
  addTravelers,
  deleteTraveler,
  saveMode,
  deleteEntry,
  moveEntry,
  mergeEdit,
  personalEdit,
  resizeSplit,
  cloudCopy,
} from "@/lib/planning";
import { Dialog, ItemForm, TripForm, blankItem, categoryNames } from "./Forms";
import { sampleTrip } from "@/lib/seed";
import {
  readTrips,
  journeysFor, transportLeg, endpointLabel, type Journey,
  travelerNames,
  itineraryNames,
  samePeople,
  timeOverlaps,
  newRow,
  writeTrips,
  addDays,
  tripDays,
  formatDate,
  formatTime,
  timeMinutes,
  newId,
  agendaItems,
  libraryItem,
  reusableActivities,
  clockFields,
  localEndpoint,
  type TravelerAction,
  type TimeRange,
  validateTrip,
  type Trip,
  type Item,
  type Category,
} from "@/lib/model";
import {
  cloudConfigured,
  getAccount,
  signInGoogle,
  loadCloudTrips,
  saveCloudTrip,
  changeCloudTraveler,
  inviteEditor,
  enableViewLink,
  revokeViewLink,
  getWarningPreference,
  setWarningPreference,
  listEditors,
  removeEditor,
  CloudConflictError,
  type CloudTrip,
  type ActivityInterest,
} from "@/lib/cloud";
type Overlay =
  | {
      kind: "split";
      splitId?: string;
      mode?: PlanMode;
      fromVisit?: string;
      slot?: { day: string; time: string };
      base: Trip;
    }
  | { kind: "item"; initial: Item; fresh: boolean; base: Trip }
  | { kind: "trip-settings"; base: Trip }
  | { kind: "travelers"; joining?: boolean; helping?: boolean }
  | { kind: "new" | "trips" | "share" | "account" | "legend" };
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong. Please try again.";

function commitmentName(item: Item) {
  return item.route ? item.route.from + " → " + item.route.to : item.title;
}
function commitmentTime(item: Item) {
  if (item.departure && item.arrival) return endpointLabel(item.departure) + " – " + endpointLabel(item.arrival);
  if (!item.date || !item.time || !item.endTime) return null;
  const startDay = addDays(item.date, Math.floor(timeMinutes(item.time) / 1440));
  const endDay = addDays(item.date, Math.floor(timeMinutes(item.endTime) / 1440));
  const endDate = startDay === endDay ? "" : formatDate(endDay) + " · ";
  return `${formatDate(startDay)} · ${formatTime(item.time)} – ${endDate}${formatTime(item.endTime)}`;
}

type BookingChange = { name: string; reservation: TimeRange; plan: Item };

function BookingComparison({ change }: { change: BookingChange }) {
  const { name, reservation, plan } = change;
  const start = localEndpoint(reservation.start);
  const end = localEndpoint(reservation.end);
  const sameZone = start.zone === end.zone && start.zone === plan.agendaZone;
  return <div className="booking-comparison">
    <strong>{name}</strong>
    <div><b>Reserved for</b> {formatDate(start.date)} · {formatTime(start.time)}
      {start.zone !== end.zone && " · " + start.zone} – {start.date !== end.date && formatDate(end.date) + " · "}
      {formatTime(end.time)}{!sameZone && " · " + end.zone}</div>
    <div><b>New plan</b> {commitmentTime(plan)}{!sameZone && !plan.departure && " · " + plan.agendaZone}</div>
    {sameZone && <small>{start.zone}</small>}
  </div>;
}

export default function Planner() {
  const [local, setLocal] = useState<Trip[]>([sampleTrip]),
    [cloud, setCloud] = useState<CloudTrip[]>([]),
    [account, setAccount] = useState<Awaited<ReturnType<typeof getAccount>>>(
      null,
    );
  const [selection, select] = useState(sampleTrip.id),
    [ready, setReady] = useState(false),
    [localBlocked, blockLocal] = useState(false),
    [busy, setBusy] = useState(false),
    lock = useRef(false);
  const [overlay, open] = useState<Overlay | null>(null),
    [error, setError] = useState(""),
    [tab, setTab] = useState<"agenda" | LibrarySection>("agenda");
  const appearance = useAppearance();
  const [styleRow, setStyleRow] = useState<HTMLDivElement | null>(null);
  const stayTrigger = useRef<{button: HTMLButtonElement; day?: string; stay?: string} | null>(null);
  const [comparison, setComparison] = useState<HTMLDivElement | null>(null);
  const [pager, setPager] = useState<HTMLDivElement | null>(null);
  const sidebarToggle = useRef<HTMLButtonElement>(null);
  const cloudEntry = cloud.find((c) => c.trip.id === selection);
  const all = [
    ...cloud.map((c) => c.trip),
    ...local.filter((t) => !cloud.some((c) => c.trip.id === t.id)),
  ];
  const trip =
    cloudEntry?.trip ||
    local.find((t) => t.id === selection) ||
    all[0] ||
    sampleTrip;
  const [reveal, setReveal] = useState<{ day: string; now?: boolean; entry?: string; region?: string }>();
  const [failedEdit, setFailedEdit] = useState<Overlay | null>(null);
  const [savedNotice, setSavedNotice] = useState("");
  useEffect(() => {
    if (tab !== "agenda" || !savedNotice) return;
    const timeout = window.setTimeout(() => setSavedNotice(""), 6000);
    return () => window.clearTimeout(timeout);
  }, [savedNotice, tab]);
  const historyKey = (account?.id ?? "local") + "/" + trip.id;
  const history = usePersonalHistory(historyKey);
  const [deferred, setDeferred] = useState<Set<string>>(() => new Set());
  const [result, setResult] = useState("");
  const [recoveryFailed, setRecoveryFailed] = useState(false);
  const panels = useVisitPanels(trip.id);
  const { panel } = panels;
  const group = useSelection(trip, () => {
    panels.switchTo();
    workspace.closeDrawer();
    agenda.setPanel(undefined);
    setSavedNotice("");
    setResult("");
  });
  const [libraryMemory] = useState(() => new Map<string, LibraryMemory>());
  function jump(day: string, entry?: string, region?: string) {
    workspace.closeDrawer();
    focus(day);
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
  const viewKey = "itinit.traveler-view." + (account?.id ?? "local") + "." + trip.id;
  const identity = cloudEntry ? (cloudEntry.access.selfId ?? undefined) : "local-traveler";
  const labels = useMemo(() => itineraryNames(trip, cloudEntry?.labels), [trip, cloudEntry]);
  const self = trip.travelers.find(t => t.id === identity);
  const profiles = [
    ...trip.travelers,
    // Old plans could be named before anyone was assigned. Keep them reachable.
    ...trip.splits.flatMap(s => s.paths.filter(p => !p.travelerIds.length)
      .map(p => ({ ...newRow(trip, p.id), name: p.name }))),
  ];
  const [view, setView] = useState<{ key: string; id: string }>();
  useEffect(() => {
    try { setView({ key: viewKey, id: sessionStorage.getItem(viewKey) ?? "" }); }
    catch { setView(undefined); }
  }, [viewKey]);
  const defaultPerson = self ?? trip.travelers[0] ??
    { ...newRow(trip, identity ?? "unassigned"), name: cloudEntry ? "Traveler" : "You" };
  const viewer = profiles.find(t => view?.key === viewKey && t.id === view.id) ??
    self ?? profiles[0] ?? defaultPerson;
  // A legacy path label can open a schedule, but it is never a guest's name or ID.
  const planningFor = trip.travelers.find(t => t.id === viewer.id) ?? defaultPerson;
  const travelerId = viewer.id;
  const agenda = useAgendaSettings(trip, account?.id ?? "local",travelerId);
  const layout = useWorkspaceLayout(agenda.days);
  const compact = layout.navigation === "compact";
  const workspace = useWorkspace("itinit.workspace." + (account?.id ?? "local") + "." + trip.id, compact);
  const [journeySearches] = useState(() => new Map<string,string>());
  const { day: focusDay, focus } = workspace;
  const workingDay =
    focusDay >= trip.startDate && focusDay <= trip.endDate
      ? focusDay
      : trip.startDate;

  function switchProfile(id: string) {
    group.cancel();
    panels.switchTo();
    open(null);
    setSavedNotice("");
    setResult("");
    setView({ key: viewKey, id });
    try { sessionStorage.setItem(viewKey, id); } catch { /* The current tab can still switch. */ }
  }
  function bookingNotice(item: Item) {
    if (item.reservedStay) return " · Reserved for " + dateRange(item.reservedStay);
    const original = item.mismatchedBookings?.[0]?.ticketTime;
    return original ? " · Reserved for " + endpointLabel(original.start) : "";
  }
  function attendanceNotice(item: Item) {
    if (!item.unusualAttendance || !item.attendeeIds?.length) return "";
    return " · Updated for " + travelerNames(trip, item.attendeeIds, identity, labels);
  }
  const entries = useMemo(() => agendaItems(trip), [trip]);
  const interest = useActivityInterest(
    trip.id,
    cloudEntry ? account?.id : undefined,
    ready,
  );
  const interestByActivity = useMemo(() => {
    const groups = new Map<string, ActivityInterest[]>();
    for (const person of interest.rows) {
      const group = groups.get(person.activityId);
      if (group) group.push(person);
      else groups.set(person.activityId, [person]);
    }
    return groups;
  }, [interest.rows]);
  const colorKey = "itinit.colors." + (account?.id ?? "local") + "." + trip.id;
  const [palette, setPalette] = useState<{
    key: string;
    colors: Palette;
  } | null>(null);
  const personalColors = palette?.key === colorKey ? palette.colors : {};
  const baseColors = designColors[appearance.design];
  const colors: Palette = { ...baseColors, ...personalColors };
  const [editingColors, editColors] = useState(false);
  useEffect(() => {
    try {
      const value = JSON.parse(localStorage.getItem(colorKey) || "{}");
      const colors = Object.fromEntries(
        Object.entries(value).filter(
          ([, color]) =>
            typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color),
        ),
      ) as Palette;
      setPalette({ key: colorKey, colors });
    } catch {
      setPalette(null);
    }
  }, [colorKey]);
  const [warning, setWarning] = useState<{
    count: number;
    booked: number;
    changes: BookingChange[];
    resolve: (yes: boolean) => void;
  } | null>(null);
  const [bookingReview, setBookingReview] = useState<{
    changes: BookingChange[]; editorId?: string; resolve: (ok: boolean) => void;
    stay?: { name: string; current: string; proposed: string; reservations: string[] };
  }>();
  const [attendanceReview, setAttendanceReview] = useState<{
    bookings: string[]; resolve: (yes: boolean) => void;
  }>();
  const [skipWarning, setSkipWarning] = useState(false);
  const [overlap, setOverlap] = useState<{
    visit: Item;
    commitments: Item[];
    resolve: (decision: "adjust" | "keep" | "cancel") => void;
  } | null>(null);
  const prefKey = "itinit.region-warning." + (account?.id || "local");
  useEffect(() => {
    let active = true;
    let activeTrip: string | null = null;
    let localSelection = false;
    try {
      const stored = readTrips() || [sampleTrip];
      setLocal(stored);
      activeTrip = localStorage.getItem("itinit.active");
      localSelection = stored.some((t) => t.id === activeTrip);
      select(activeTrip || stored[0]?.id || sampleTrip.id);
    } catch (e) {
      blockLocal(true);
      setError(message(e));
    }
    (async () => {
      try {
        if (cloudConfigured) {
          const user = await getAccount();
          if (!active) return;
          setAccount(user);
          if (user) {
            const entries = await loadCloudTrips();
            if (active) {
              setCloud(entries);
              const invited = entries.find((e) => e.access.prompt || e.automatic) ?? entries[0];
              if (invited && !localSelection && !entries.some((e) => e.trip.id === activeTrip))
                select(invited.trip.id);
            }
          }
        }
      } catch (e) {
        if (active) setError(message(e));
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  const deferKey = "itinit.defer." + historyKey;
  useEffect(() => {
    if (!ready || !cloudEntry?.access.prompt || overlay || deferred.has(deferKey)) return;
    try {
      if (sessionStorage.getItem(deferKey)) {
        setDeferred((keys) => new Set(keys).add(deferKey));
        return;
      }
    } catch {
      /* A failed preference can still be remembered in memory. */
    }
    open({ kind: "travelers", joining: true });
  }, [ready, cloudEntry, overlay, deferred, deferKey]);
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
    setSavedNotice("");
    setTab("agenda");
  };
  async function persist(
    next: Trip,
    create = false,
    forceCloud = false,
    base = trip,
    options: { recovery?: boolean; label?: string; reviewed?: string[]; traveler?: TravelerAction } = {},
  ) {
    if (!ready || lock.current) throw Error("Please wait for the current change to finish.");
    lock.current = true;
    setBusy(true);
    setFailedEdit(null);
    setSavedNotice("");
    setResult("");
    setError("");
    try {
      const step =
        !create && !options.recovery && !options.traveler && personalEdit(base, next, options.label);
      if (forceCloud || (!create && cloudEntry) || (create && account)) {
        const saved =
          options.traveler && cloudEntry
            ? await changeCloudTraveler(cloudEntry, options.traveler)
            : await saveCloudTrip(
                next,
                create ? null : (cloudEntry?.revision ?? null),
                create ? undefined : base,
                options.reviewed,
              );
        setCloud((prev) => [saved, ...prev.filter((c) => c.trip.id !== next.id)]);
        if (step) history.record(step);
        return saved.trip;
      } else {
        if (localBlocked)
          throw Error("Browser storage is unavailable. Open the planner with storage enabled.");
        const saveLocal = () => {
          const stored = readTrips() || local;
          const latest = stored.find((t) => t.id === next.id);
          if (!create && !latest) throw Error("Trip is missing.");
          const merged =
            options.traveler?.action === "delete"
              ? deleteTraveler(
                  base,
                  options.traveler.id,
                  options.traveler.confirmBookings,
                  ["local-traveler"],
                  latest,
                )
              : latest
                ? mergeEdit(base, next, latest, options.reviewed)
                : next;
          const updated = [...stored.filter((t) => t.id !== next.id), merged];
          writeTrips(updated);
          if (step) history.record(step);
          setLocal(updated);
          return merged;
        };
        if (navigator.locks) return await navigator.locks.request("itinit-workspace", saveLocal);
        return saveLocal();
      }
    } catch (e) {
      setFailedEdit(overlay);
      if (e instanceof CloudConflictError || (cloudEntry && options.traveler)) {
        const latest = await loadCloudTrips();
        setCloud(latest);
        const refreshed = latest.find((row) => row.trip.id === trip.id);
        if (!refreshed) {
          open(null);
          setActive(latest[0]?.trip.id ?? local[0]?.id ?? sampleTrip.id);
          setError("You no longer have access to that trip.");
        } else if (options.traveler && refreshed.revision !== cloudEntry?.revision) {
          // Never carry an override or a switch confirmation onto a newer review.
          throw new CloudConflictError();
        }
      } else if (!cloudEntry) {
        const stored = readTrips();
        if (stored) setLocal(stored);
      }
      throw e;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const edits = useActivityEdits(trip, busy, persist);
  function openStay(day: string, property?: string, existing?: Item, dates?: Dates) {
    workspace.closeDrawer();
    const initial = existing ?? { ...blankItem(day,null,"hotel"), activityId:property,
      title:trip.activities.find(a => a.id === property)?.name ?? "" };
    panels.visit({ kind:"item", base:trip, fresh:!existing, initial, travelerId,
      stayDates:dates, dirty:!!dates || !!property });
  }
  const show = (m: Overlay | (VisitEditor & { kind: "picker" })) => {
    if (group.active) group.cancel();
    setError("");
    if (m.kind === "split" && cloudEntry && !trip.travelers.length && (!m.mode || m.mode === "new")) {
      open({kind:"travelers"});
      return;
    }
    if (m.kind === "item" && m.initial.category === "hotel") {
      if (m.initial.date) return openStay(m.initial.date, m.initial.activityId, m.fresh ? undefined : m.initial);
      if (!m.fresh) return panels.switchTo({kind:"details",id:m.initial.id,visits:false});
    }
    if (m.kind === "picker" || (m.kind === "item" && m.initial.date &&
      m.initial.kind !== "block" && ["activity","food"].includes(m.initial.category))) {
      panels.visit({ ...m, travelerId, fromAgenda: tab === "agenda" });
      return;
    }
    open(m);
  };
  function openJourney(journey?: Journey, day = workingDay, time?: string, route?: Item["route"]) {
    workspace.closeDrawer();
    setError("");
    setSavedNotice("");
    const first = journey && transportLeg(trip, journey.legs[0]);
    const initial = blankItem(first?.date ?? day, time ?? null, "transport");
    panels.visit({
      kind: "item",
      base: trip,
      fresh: !journey,
      travelerId: planningFor.id,
      initial: { ...initial, id: journey?.id ?? initial.id, title: first?.label ?? "", route },
      journeyTimeLeg: !time ? journey?.legs.find((leg) => leg.pending)?.id : undefined,
      journeyDrop:
        journey && time ? { day, time, legId: journey.legs.find((l) => l.pending)?.id } : undefined,
      dirty: !!time || !!route,
    });
  }
  const edit = (id: string) => {
    const journey = journeysFor(trip).find(j => j.legs.some(l => l.id === id));
    if (journey) return openJourney(journey);
    const activity = trip.activities.find((a) => a.id === id);
    const item = activity
      ? libraryItem(trip, activity)
      : entries.find((i) => i.id === id);
    if (item) show({ kind: "item", initial: item, fresh: false, base: trip });
  };
  const add = (
    date: string | null,
    time?: string,
    category: Category = "activity",
    blockId?: string,
  ) =>
    show({
      kind: date && category === "activity" && !blockId ? "picker" : "item",
      initial: { ...blankItem(date, time || null, category), blockId },
      fresh: true,
      base: trip,
    });
  async function commitEdit(
    next: Trip,
    base: Trip,
    adjust?: (visit: Item) => void,
    editorId?: string,
    reviewedJourney = false,
    traveler?: TravelerAction,
  ) {
    validateTrip(next);
    const previous = new Map(base.visits.map(v => [v.id, v]));
    const changed = next.visits.filter(v => {
      const before = previous.get(v.id);
      return !before || before.time.start.instant !== v.time.start.instant ||
        before.time.end.instant !== v.time.end.instant;
    });
    const planned = agendaItems(next);
    const changes = changed.flatMap(v => {
      const original = previous.get(v.id);
      if (!original || (reviewedJourney && v.route)) return [];
      return original.bookings.map(booking => {
        const reservation = booking.ticketTime ?? original.flightTime ?? original.time;
        const name = base.activities.find(a => a.id === booking.activityId)?.name;
        const destination = planned.find(item => item.id === v.id)!;
        return { name: v.route ? commitmentName(destination) : name ?? destination.title, reservation, plan: destination };
      });
    });
    const moved = base.blocks.find((b) => {
      const after = next.blocks.find((i) => i.id === b.id);
      return after && after.time.start.instant !== b.time.start.instant;
    });
    for (const stay of base.stays) {
      if (!stay.bookings.length) continue;
      const after = next.stays.find(row => row.id === stay.id);
      if (!after) continue; // Removal has its own confirmation with every reference.
      const reservationChange = stay.bookings.some(b => !after.bookings.some(a => a.activityId === b.activityId && a.reference === b.reference));
      if (!reservationChange && sameDates(stay,after) && stay.activityId === after.activityId &&
        !!stay.comparing === !!after.comparing && samePeople(stay.travelerIds ?? [],after.travelerIds ?? [])) continue;
      const reservations = stay.bookings.map(b => {
        const name = base.activities.find(a => a.id === b.activityId)?.name;
        const kept = after.bookings.some(a => a.activityId === b.activityId);
        return [name,b.reference,dateRange(b.reserved ?? stay),kept ? "Reserved" : "Remove confirmation"].filter(Boolean).join(" · ");
      });
      const name = agendaItems(base).find(i => i.id === stay.id)!.title;
      const proposed = planned.find(i => i.id === stay.id)!.title;
      const ok = await new Promise<boolean>(resolve => setBookingReview({
        changes: [], stay: { name, reservations, current: dateRange(stay), proposed: proposed + " · " + dateRange(after) +
          (next.travelers.length ? " · " + (after.travelerIds ? travelerNames(next,after.travelerIds, undefined, labels) : "Everyone") : "") }, resolve,
      }));
      if (!ok) return false;
    }
    const beforePlan = agendaItems(base);
    const affected = planned.filter(item => {
      if (item.kind !== "visit" || !previous.has(item.id)) return false;
      const old = beforePlan.find(row => row.id === item.id)!;
      const prior = base.travelers.length ? old.attendeeIds! : next.travelers.map(p => p.id);
      return !samePeople(prior, item.attendeeIds!);
    });
    const bookings = affected.filter(row => row.booked && !(reviewedJourney && row.route)).map(row =>
      row.title + " · " + travelerNames(next, row.attendeeIds!, identity, labels));
    if (base.travelers.length && next.travelers.length > base.travelers.length) {
      for (const stay of next.stays.filter(s => !s.travelerIds))
        for (const b of stay.bookings)
          bookings.push(next.activities.find(a => a.id === b.activityId)!.name + " · " + formatDate(stay.checkIn));
      for (const leg of next.journeys.flatMap(j => j.legs))
        if (leg.pending?.booking && !leg.travelerIds)
          bookings.push(transportLeg(next,leg).label + " · " + formatDate(leg.pending.date));
    }
    if (bookings.length) {
      const ok = await new Promise<boolean>(resolve => setAttendanceReview({ bookings, resolve }));
      if (!ok) return false;
    }
    if (changes.length && !moved) {
      const ok = await new Promise<boolean>(resolve => setBookingReview({ changes, resolve, editorId }));
      if (!ok) return false;
    }
    if (moved) {
      const children = base.visits.filter(v => v.regionBlockId === moved.id);
      const skip = !changes.length && (account
        ? await getWarningPreference()
        : localStorage.getItem(prefKey) === "skip");
      if (children.length && !skip) {
        setSkipWarning(false);
        const ok = await new Promise<boolean>(resolve => setWarning({
          count: children.length, booked: children.filter(v => v.bookings.length).length, changes, resolve,
        }));
        if (!ok) return false;
      }
    }
    const changedBlocks = next.blocks.filter(block => {
      const old = base.blocks.find(row => row.id === block.id);
      return !old || old.time.start.instant !== block.time.start.instant ||
        old.time.end.instant !== block.time.end.instant;
    });
    const reviewed = new Set<string>();
    const newConflicts = affected.filter(item => !changed.some(row => row.id === item.id) &&
      item.conflictIds?.some(id => !beforePlan.find(row => row.id === item.id)?.conflictIds?.includes(id)));
    const reviewedPairs = new Set<string>();
    for (const movedEntry of [...changed, ...changedBlocks, ...newConflicts]) {
      const visit = planned.find(item => item.id === movedEntry.id);
      if (!visit?.conflictIds?.length) continue;
      // A region and the visits it carries can hit the same commitment.
      // Review that commitment once, retaining any region-only conflicts.
      const conflictIds = new Set(visit.conflictIds.filter(id => {
        const pair = JSON.stringify([id, visit.id].sort());
        if (reviewedPairs.has(pair) || (visit.kind === "block" && reviewed.has(id))) return false;
        reviewedPairs.add(pair);
        return true;
      }));
      if (conflictIds.size) {
        if (visit.blockId === moved?.id) conflictIds.forEach(id => reviewed.add(id));
        const commitments = planned
          .filter((item) => conflictIds.has(item.id))
          .sort((a, b) =>
            `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`),
          );
        const decision = await new Promise<"adjust" | "keep" | "cancel">(
          (resolve) => setOverlap({ visit, commitments, resolve }),
        );
        if (decision === "adjust") adjust?.(visit);
        if (decision !== "keep") return false;
      }
    }
    return await persist(next, false, false, base, {traveler});
  }
  async function changeTraveler(action: TravelerAction) {
    if (action.action === "dismiss") {
      try {
        await persist(trip, false, false, trip, { traveler: action });
        try {
          sessionStorage.removeItem(deferKey);
        } catch {
          /* Saved on the account. */
        }
      } catch {
        setDeferred((keys) => new Set(keys).add(deferKey));
        try {
          sessionStorage.setItem(deferKey, "1");
        } catch {
          /* Keep the agenda available. */
        }
      }
      open(null);
      return;
    }
    const saved =
      action.action === "create"
        ? await commitEdit(
            addTravelers(trip, [{ ...newRow(trip), name: action.name }]),
            trip,
            undefined,
            undefined,
            false,
            action,
          )
        : await persist(trip, false, false, trip, { traveler: action });
    if (!saved) return;
    open(null);
    try {
      sessionStorage.removeItem(deferKey);
    } catch {
      /* The account holds the latest choice. */
    }
    if (action.action === "create" || action.action === "claim" || action.action === "switch") {
      const person =
        action.action === "create"
          ? saved.travelers.find((t) => !trip.travelers.some((p) => p.id === t.id))
          : saved.travelers.find((t) => t.id === action.id);
      if (person) {
        switchProfile(person.id);
        setResult("Account linked to " + person.name);
      }
      return;
    }
    const name = trip.travelers.find((t) => t.id === action.id)?.name;
    if (action.action === "delete" && action.id === travelerId) switchProfile("");
    if (action.action === "assign") {
      setResult("Account linked to " + name);
    } else setResult(name + (action.action === "unlink" ? " · Account unlinked" : " · Traveler deleted"));
  }
  const saveItem = async (item: Item, editor?: VisitEditor) => {
    const base = editor?.base ?? (overlay?.kind === "item" ? overlay.base : trip);
    const next = applyItem(base, item, editor?.travelerId ?? travelerId);
    const saved = await commitEdit(next, base, undefined, editor?.initial.id);
    if (!saved) return;
    if (editor) panels.discard(editor);
    open(null);
    if (item.date) {
      const previous = new Set(
        [...base.visits, ...base.dayIdeas, ...base.stays, ...base.blocks].map(
          (row) => row.id,
        ),
      );
      const occurrence = agendaItems(next).find(
        (row) => row.id === item.id || !previous.has(row.id),
      );
      if (
        occurrence &&
        (tab === "agenda" ||
          item.category === "activity" ||
          item.category === "food")
      ) {
        showOnAgenda(occurrence);
        setSavedNotice(
          `${item.title} · ${formatDate(occurrence.date!)}${
            occurrence.time
              ? " · " + formatTime(occurrence.time)
              : item.category === "hotel"
              ? " · Overnight stay"
              : " · Anytime"
          }` + bookingNotice(occurrence) + attendanceNotice(occurrence),
        );
      } else jump(item.date);
    }
  };
  const move = async (
    id: string,
    day: string,
    time?: string,
    blockId?: string,
    origin?: "drag",
  ) => {
    try {
      const applied = await commitEdit(
        moveEntry(trip, id, day, time, blockId, undefined, travelerId),
        trip,
        (visit) => {
          const original = entries.find(item => item.id === id);
          if (original?.kind === "block" || original?.departure) return edit(id);
          const fromIdea = original?.kind === "idea";
          show({
            kind: "item",
            initial: { ...visit, id },
            fresh: !fromIdea && !trip.visits.some(v => v.id === id),
            base: trip,
          });
        },
      );
      if (applied) {
        const placed = agendaItems(applied).find(i => i.id === id ||
          (i.activityId === id && !entries.some(old => old.id === i.id)));
        if (placed?.kind === "idea" && !placed.blockId && !agenda.anytime) agenda.change({ anytime: true });
        if (origin !== "drag") jump(day, placed?.id);
        if (placed?.date) setSavedNotice(placed.title + " · " + formatDate(placed.date) +
          (placed.time ? " · " + formatTime(placed.time) : placed.kind === "idea" ? " · Anytime" : "") + bookingNotice(placed) + attendanceNotice(placed));
      }
    } catch (e) {
      setError(message(e));
    }
  };
  const disabled = !ready || busy;
  const toggleInterest = (id: string) => {
    void interest.toggle(
      id,
      cloudEntry?.needsRecordUpgrade ? async () => { await persist(trip); } : undefined,
    );
  };
  function renderInterest(activityId: string, name?: string) {
    const people = interestByActivity.get(activityId) ?? [];
    return (
      <div
        className="popup-interest"
        role="group"
        aria-label={name ? "Interest in " + name : "Activity interest"}
      >
        <InterestButton
          people={people}
          viewer={interest.viewer}
          disabled={disabled || interest.disabled}
          onToggle={() => toggleInterest(activityId)}
        />
        {interest.error && <span role="alert">{interest.error}</span>}
      </div>
    );
  }
  const days = tripDays(trip);
  const dateLabel =
    formatDate(trip.startDate, { month: "short", day: "numeric" }) +
    " – " +
    formatDate(trip.endDate, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  function navigate(next: typeof tab) {
    if (next === tab) return;
    group.cancel();
    setResult("");
    panels.switchTo();
    agenda.setPanel(undefined);
    agenda.setReview(false);
    setTab(next);
    setSavedNotice("");
    workspace.closeDrawer();
    if (tab === "agenda") setReveal(undefined);
  }
  const selected = panel?.kind === "details" ? edits.find(panel.id) : undefined;
  const [entriesInProgress, setEntriesInProgress] = useState<Record<string, ActivityActions["entry"]>>({});
  const entry = entriesInProgress[trip.id];
  const actions: ActivityActions = {
    group,
    entry, setEntry: value => setEntriesInProgress(prev => ({ ...prev, [trip.id]: value })),
    edits, selected: selected?.id ?? panels.active?.initial.activityId,
    details: (id, visits = false) => panels.switchTo({ kind: "details", id, visits }),
    manage: () => panels.switchTo({ kind: "general" }),
    create: async name => {
      const next = applyItem(trip, { ...blankItem(null,null,"activity"), title: name });
      const id = next.activities.at(-1)!.id;
      await persist(next);
      panels.switchTo({ kind: "details", id, visits: false, focus: tab === "agenda" ? "name" : undefined });
      return id;
    },
    schedule: a => {
      if (a.kind === "hotel") return openStay(workingDay,a.id);
      const values = edits.values(a);
      if (edits.draft(a.id)?.error) return actions.details(a.id);
      panels.visit({
        kind: "item", fresh: true, base: trip, travelerId,
        initial: {
          ...libraryItem(trip, a), id: newId(), date: workingDay, notes: "",
          title: values.title, suggestedDuration: Number(values.duration) || undefined,
          time: a.id.startsWith("reusable-activity-") ? "09:00" : null,
        },
      });
    },
  };
  const typePicker = !compact && (
    <select className="library-type" aria-label="Library type" value={workspace.section}
      onChange={event => {
        workspace.select(event.target.value as typeof workspace.section);
        // Each collection owns its filters and remounts with its saved search.
        requestAnimationFrame(() => document.querySelector<HTMLSelectElement>("#planning-sidebar .library-type")?.focus());
      }}>
      <option value="all">All types</option>
      <option value="activity">Activities</option>
      <option value="hotel">Stays</option>
      <option value="transport">Transport</option>
    </select>
  );
  const shelf = (full = false, section: LibrarySection = "activity") => section === "transport" ?
    <Transport key={trip.id} typePicker={!full && typePicker} trip={trip} person={travelerId} searches={journeySearches} disabled={disabled} full={full}
      drawer={compact} profiles={profileSwitch} selected={panels.active?.initial.id} notice={full ? savedNotice : ""} onOpen={openJourney}
      onExpand={() => {navigate("transport");document.getElementById("tab-transport")?.focus();}}/> : (
    <Library
      actions={actions}
      key={trip.id + (full ? section : workspace.section)}
      typePicker={!full && typePicker}
      mixed={!full && workspace.section === "all"}
      onJourney={openJourney}
      section={section}
      onExpand={() => {
        navigate(section);
        document.getElementById("tab-" + section)?.focus();
      }}
      entries={entries}
      travelerId={travelerId}
      onAddStay={id => openStay(workingDay,id)}
      onOpenStay={(id, activityId) => {
        const existing = entries.find(item => item.id === id);
        if (existing) openStay(existing.date!, undefined, { ...existing, activityId });
      }}
      onCompareHotels={stayCandidates => {
        const day = coverage(trip, travelerId).find(n => n.status === "Needs accommodation")?.day ?? workingDay;
        panels.visit({ kind: "item", base: trip, fresh: true, travelerId, dirty: true,
          initial: blankItem(day, null, "hotel"), stayCandidates });
      }}
      memory={libraryMemory}
      trip={trip}
      full={full}
      drawer={compact}
      disabled={disabled}
      colors={colors}
      interestByActivity={interestByActivity}
      viewer={interest.viewer}
      onToggleInterest={toggleInterest}
      interestDisabled={disabled || interest.disabled}
      onAdd={(kind) => add(null, undefined, kind)}
      onEdit={edit}
      onUseReusable={id => {
        const activity = reusableActivities(trip).find(a => a.id === id);
        if (activity) actions.schedule(activity);
      }}
    />
  );
  const saving = busy || interest.writing;
  const unavailable = localBlocked && !cloudEntry;
  const failed = edits.drafts.find(d => d.error);
  const [resumeId, setResumeId] = useState("");
  const draftFocus = useRef<"resume" | "visit" | "retry" | { journeyId?: string } | null>(null);
  useEffect(() => {
    const target = draftFocus.current;
    if (!target) return;
    // The overlap dialog and disabled journey rows can outlive the next animation frame.
    if (typeof target === "object" && (busy || panels.active || overlap)) return;
    if (target === "retry" && busy) return;
    draftFocus.current = null;
    if (typeof target === "object") {
      const row = target.journeyId && document.querySelector<HTMLButtonElement>(
        '.journeys.full [data-journey="' + CSS.escape(target.journeyId) + '"]',
      );
      (row || document.querySelector<HTMLButtonElement>(".journeys.full .library-new"))?.focus();
    }
    if (target === "resume") document.querySelector<HTMLButtonElement>(".paused-drafts button")?.focus();
    if (target === "visit") document.querySelector<HTMLElement>(
      ".visit-panel:not([hidden]) form :is(input,textarea,select):enabled",
    )?.focus();
    // Wait for React to re-enable submit after a failed write.
    if (target === "retry" && document.activeElement === document.body)
      document.querySelector<HTMLButtonElement>(".visit-panel:not([hidden]) form > footer .primary")?.focus();
  }, [panels.active, busy, overlap]);
  const paused = panels.drafts.filter(d => d !== panels.active);
  const otherDraft = paused.find(d => d.initial.id === resumeId) ?? paused[0];
  function draftLabel(d: VisitEditor) {
    const { category, title, date } = d.initial;
    const kind = category === "hotel" ? "stay" : category === "transport" ? "journey" : "visit";
    const person = profiles.length > 1 && d.travelerId && labels.get(d.travelerId);
    return [kind, title, date && formatDate(date), person].filter(Boolean).join(" · ");
  }
  const unsaved = !!(edits.drafts.length || panels.drafts.length || entry?.name);
  const unsavedAnywhere = !!group.review || edits.hasPending || panels.sessions.some(s => s.dirty) ||
    Object.values(entriesInProgress).some(e => e?.name);
  useEffect(() => {
    if (!unsavedAnywhere) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsavedAnywhere]);
  const editing = group.review || editingColors || warning || overlap || unsaved || panels.active ||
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
  const profileSwitch = (
    <div className="plan-switch">
      {profiles.length > 1 && (
        <label className="day-select">
          <select
            aria-label="Viewing itinerary"
            title={overview ? "Everyone · Read-only overview" : "Viewing " + (labels.get(viewer.id) ?? viewer.name) + "’s itinerary"}
            value={overview ? "" : travelerId}
            onChange={e => {
              if (e.target.selectedOptions[0].hasAttribute("data-overview")) return review("everyone");
              if (e.target.selectedOptions[0].hasAttribute("data-manage")) return show({ kind: "travelers" });
              if (overview) agenda.setReview(false);
              switchProfile(e.target.value);
            }}
          >
            {profiles.map((t) => (
              <option key={t.id} value={t.id}>
                {labels.get(t.id) ?? t.name}
                {t.id === identity && (labels.get(t.id) ?? t.name) !== "You" ? " (you)" : ""}
              </option>
            ))}
            {tab === "agenda" && (!compact || overview) &&
              <option value="" data-overview>Everyone · Overview</option>}
            {cloudEntry && !agenda.review && !group.active && <option value="manage" data-manage>Manage travelers…</option>}
          </select>
        </label>
      )}
      {(tab !== "agenda" || !agenda.review) && (
        <button
          type="button"
          className={profiles.length > 1 ? "icon" : "outline-new"}
          aria-label="Manage travelers"
          title="Manage travelers"
          disabled={disabled || group.active}
          onClick={() => show({ kind: "travelers" })}
        >
          <UserPlus size={16} />
          {profiles.length < 2 && "Travelers"}
        </button>
      )}
    </div>
  );
  const status = !ready ? "Loading…"
    : saving ? "Saving…"
    : unavailable ? "Storage unavailable"
    : recoveryFailed || group.review?.error || entry?.error || failed || panels.drafts.some(d => d.failed) || (overlay && failedEdit === overlay) ? "Not saved"
    : error ? "Check trip status"
    : interest.error ? "Check activity interest"
    : editing ? "Editing"
    : cloudEntry ? "Saved to cloud"
    : "Saved on this device";

  function finishReview(ok: boolean) {
    if (!ok && bookingReview?.editorId)
      requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(".visit-panel:not([hidden]) form > footer .primary")?.focus());
    bookingReview?.resolve(ok);
    setBookingReview(undefined);
  }
  const bookingDecision = bookingReview && <div className="form booking-decision">
    {bookingReview.stay && <>
      <strong>{bookingReview.stay.name}</strong>
      {bookingReview.stay.reservations.map(r => <span key={r}>{r}</span>)}
      <span>Current plan · {bookingReview.stay.current}</span>
      <span>New plan · {bookingReview.stay.proposed}</span>
    </>}
    {bookingReview.changes.map((change,i) => <BookingComparison key={i} change={change} />)}
    <strong>Moving the plan won’t change your reservation.</strong>
    <footer>
      <button autoFocus onClick={() => finishReview(false)}>Cancel</button>
      <button className="primary" onClick={() => finishReview(true)}>Confirm move</button>
    </footer>
  </div>;
  useEffect(() => {
    if (bookingReview?.editorId && bookingReview.editorId !== panels.active?.initial.id) finishReview(false);
  }, [bookingReview, panels.active]);
  const categoryKey = (
    <ul className="legend-categories" aria-label="Category key">
      {Object.entries(categoryNames).map(([id, name]) => (
        <li key={id}>
          <i aria-hidden="true" style={{ background: colors[id] }} />
          {name}
        </li>
      ))}
      {trip.categories.filter((category) => colors[category.id]).map(({ id, name }) => (
        <li key={id}>
          <i aria-hidden="true" style={{ background: colors[id] }} />
          {name}
        </li>
      ))}
    </ul>
  );

  const viewTools = (
    <div className="trip-view-tools">
      <Recovery
        key={historyKey}
        trip={trip}
        {...history}
        onFailure={setRecoveryFailed}
        disabled={
          disabled ||
          !!edits.drafts.length ||
          !!panels.active?.dirty ||
          group.active ||
          !!overlay ||
          !!warning ||
          !!overlap ||
          !!bookingReview ||
          !!attendanceReview ||
          editingColors ||
          agenda.review
        }
        save={async (next, notice, base) => {
          await persist(next, false, false, base, { recovery: true });
          if (panels.active || (selected && !next.activities.some((a) => a.id === selected.id)))
            panels.switchTo();
          setResult(notice);
        }}
      />
      <span className="save-state" role="status"
        data-problem={Boolean(unavailable || error || recoveryFailed || group.review?.error || entry?.error || failed || panels.drafts.some(d => d.failed) || interest.error || (overlay && failedEdit === overlay))}>
        {!ready || saving ? <LoaderCircle size={15} /> :
          cloudEntry ? <Cloud size={15} /> : <Laptop size={15} />}
        {status}
      </span>
      <div className="legend-trigger">
        <button className="legend-settings" onClick={() => show({ kind: "legend" })}>
          <PaletteIcon size={15} aria-hidden="true" /> Legend
        </button>
        {overlay?.kind !== "legend" && (
          <div className="legend-preview" aria-hidden="true">{categoryKey}</div>
        )}
      </div>
    </div>
  );
  const dates = dateLabel + " · " + days.length + (days.length === 1 ? " day" : " days");
  const openTrips = () => show({ kind: "trips" });
  const brand = (
    <a className="wordmark" href="/" aria-label="ItinIt home">
      <Swallow />
    </a>
  );
  const sections = (
    <nav className="tabs" aria-label="Trip sections">
      {!compact && brand}
      {([
        ["agenda", "Itinerary", CalendarDays],
        ["activity", "Activities", MapPin],
        ["hotel", "Accommodation", BedDouble],
        ["transport", "Transport", TrainFront],
      ] as const).map(([key, label, Icon]) => (
        <button
          key={key}
          id={"tab-" + key}
          aria-label={label}
          aria-current={tab === key ? "page" : undefined}
          onClick={() => navigate(key)}
        >
          {!compact && <Icon size={18} aria-hidden="true" />}
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );

  return (
    <ItineraryNames.Provider value={labels}>
      <div className="planner" data-navigation={layout.navigation} style={layout.style}>
        {!compact && sections}
        <header className="topbar">
          {compact && brand}
          {layout.navigation === "rail" && <span className="wordmark" aria-hidden="true">ItinIt</span>}
          <div className="trip-identity">
            <h1 aria-label={trip.title} title={trip.title}>
              {compact ? trip.title : (
                <button aria-label={`${trip.title} · My trips`} aria-haspopup="dialog" onClick={openTrips}>
                  <span>{trip.title}</span><ChevronDown size={14} aria-hidden="true" />
                </button>
              )}
            </h1>
            <p title={dates + " · " + trip.destination}>{dates}<span> · {trip.destination}</span></p>
          </div>
          {!compact && appearance.design !== "explorer" && appearance.illustration && (
            <TripArtwork design={appearance.design} destination={trip.destination} />
          )}
          {!compact && viewTools}
          <div className="trip-actions">
            {compact && <button onClick={openTrips}>My trips <ChevronDown size={13} /></button>}
            <button className="edit-trip" aria-label="Edit trip"
              disabled={disabled} onClick={() => show({ kind: "trip-settings", base: trip })}>
              {compact ? "Edit trip" : <Pencil size={16} />}
            </button>
            <button className="share-trip" aria-label="Share trip" onClick={() => show({ kind: "share" })}>
              {!compact && <Share2 size={15} />}<span>Share trip</span>
            </button>
            <button className="profile" aria-label="Account settings"
              title={account?.email || "Local workspace · Account settings"}
              onClick={() => show({ kind: "account" })}>
              {account ? (account.email || "T")[0].toUpperCase() : <CircleUserRound size={18} />}
            </button>
            <Appearance settings={appearance} />
          </div>
          {compact && sections}
          {compact && viewTools}
        </header>
        <main className="workspace">
          {cloudEntry?.automatic && <JoinedTrip entry={cloudEntry} busy={disabled}
            help={() => show({kind:"travelers", helping:true})}
            dismiss={() => void persist(trip,false,false,trip,{traveler:{action:"dismiss"}})
              .catch(e => setError(message(e)))}
          />}
          {cloudEntry?.access.prompt && deferred.has(deferKey) && (
            <div className="notice" role="status">
              You can keep planning. Your choice to decide later hasn’t synced.
              <button
                className="outline-new"
                disabled={disabled}
                onClick={() => void changeTraveler({ action: "dismiss" })}
              >
                Retry saving choice
              </button>
            </div>
          )}
          {result && <div className="saved-feedback group-result" role="status">
            <Check size={15}/><span>{result}</span>
            <button className="icon" aria-label="Dismiss update" onClick={()=>setResult("")}><X size={14}/></button>
          </div>}
          {error && (
            <div className="notice" role="alert">
              {error}
              <button
                className="icon"
                aria-label="Dismiss"
                onClick={() => setError("")}
              >
                <X size={15} />
              </button>
            </div>
          )}
          {interest.error && !error && !unavailable && (
            <div className="notice" role="alert">
              <span>Activity interest could not be updated. {interest.error}</span>
              <button className="outline-new" disabled={interest.writing} onClick={interest.refresh}>
                Reload interest
              </button>
            </div>
          )}
          {failed && selected?.id !== failed.id && panel?.kind !== "general" && (
            <div className="notice" role="alert">
              {edits.find(failed.id)?.name} · {failed.error}
              {edits.find(failed.id) ? <button className="outline-new" onClick={() => {
                navigate(edits.find(failed.id)?.kind === "hotel" ? "hotel" : "activity");
                panels.switchTo({ kind: "details", id: failed.id, visits: false, focus: "error" });
              }}>Review edits</button> : <button onClick={() => edits.discard(failed.id)}>Discard draft</button>}
            </div>
          )}
          {entry?.name && !(tab === "activity" || (tab === "agenda" && workspace.open && (workspace.section === "activity" || workspace.section === "all"))) &&
            <div className="draft-notice">Unfinished activity
              <button className="activity-link" onClick={() => navigate("activity")}>Resume</button>
            </div>}
          {otherDraft && <div className="draft-notice paused-drafts">
            {paused.length === 1 ? <span>Unsaved {draftLabel(otherDraft)}</span> : <>
              <span>{paused.length} unsaved drafts</span>
              <select aria-label="Unsaved drafts" value={otherDraft.initial.id} onChange={e => setResumeId(e.target.value)}>
                {paused.map((d, i) => <option key={d.initial.id} value={d.initial.id}>{i + 1}. {draftLabel(d)}</option>)}
              </select>
            </>}
            {otherDraft.journeyError && <span role="alert">{otherDraft.journeyError}</span>}
            <button className="activity-link" onClick={() => {
              if (otherDraft.initial.category === "transport") navigate("transport");
              else if (otherDraft.initial.category === "hotel") navigate("hotel");
              else if (otherDraft.fromAgenda || tab !== "activity") navigate("agenda");
              agenda.setReview(false);
              if (otherDraft.travelerId && otherDraft.travelerId !== travelerId &&
                profiles.some(p => p.id === otherDraft.travelerId)) switchProfile(otherDraft.travelerId);
              setResumeId("");
              draftFocus.current = "visit";
              panels.visit(otherDraft);
            }}>Resume</button>
          </div>}
          <div className="activity-stage">
          {tab !== "agenda" && (
            <div className="collection-view" onClickCapture={event => {
              if (tab !== "hotel") return;
              const button = (event.target as Element).closest("button");
              if (!button || button.closest(".stay-comparison")) return;
              stayTrigger.current = { button, day: button.closest<HTMLElement>("[data-night]")?.dataset.night,
                stay: button.closest<HTMLElement>("[data-stay]")?.dataset.stay };
            }}>
              {tab === "hotel" && (
                <Accommodation
                  key={trip.id + "/" + travelerId}
                  onDeparture={() => { navigate("agenda"); jump(trip.endDate); }}
                  workingDay={workingDay}
                  trip={trip}
                  disabled={disabled}
                  person={travelerId}
                  profiles={profileSwitch}
                  selected={panels.active?.initial.id}
                  editing={panels.active?.dirty && panels.active.initial.category === "hotel"}
                  comparisonRef={setComparison}
                  onEdit={(id,dates) => {
                    const existing = entries.find(i => i.id === id)!;
                    openStay(existing.date!,undefined,existing,dates);
                  }}
                  onAdd={openStay}
                />
              )}
              {shelf(true, tab)}
            </div>
          )}
          <div ref={layout.itinerary} className="itinerary" hidden={tab !== "agenda"}>
            <div className="agenda-tools">
            <div className="board-heading">
              <div className="agenda-nav">
                {!agenda.review && <button className="icon" ref={sidebarToggle}
                  aria-label={workspace.open ? "Collapse sidebar" : "Show sidebar"}
                  title={workspace.open ? "Collapse sidebar" : "Show sidebar"}
                  aria-expanded={workspace.open} aria-controls="planning-sidebar"
                  onClick={()=>{group.cancel();workspace.toggle();}}>
                  {workspace.open ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
                </button>}
                <div className="day-pager" ref={setPager} />
                {agenda.now && !overview && <button className="outline-new ag-today" title="Today · Go to the current local time"
                  onClick={() => {
                    const day = agenda.now!.day;
                    workspace.closeDrawer();
                    focus(day);
                    setReveal({ day, now: true });
                  }}>Now</button>}
                <span className="zone">
                  <Globe2 size={13} />
                  {entries.some((entry) => entry.landing && (!trip.travelers.length || entry.attendeeIds?.includes(travelerId)))
                    ? "Local time changes at each landing"
                    : trip.timeZone.replaceAll("_", " ") + " local time"}
                </span>
              </div>
              <div className="board-actions">
                {overview && <span className="overview-label">Read only</span>}
                {tab === "agenda" && profileSwitch}
                {!agenda.review && <SelectButton selection={group} disabled={disabled}/>}
                {!agenda.review && !group.active && <>
                  <button
                    type="button"
                    className="outline-new ag-extra ag-hint" aria-label="Add transport" data-hint="Add transport"
                    disabled={disabled}
                    draggable={!disabled && !agenda.list}
                    title={agenda.list ? undefined : "Click or drag onto the agenda"}
                    onDragStart={(event) => startDraftDrag(event, "transport")}
                    onClick={() => openJourney()}
                  >
                    <TrainFront size={16} aria-hidden="true" /> <span>Add transport</span>
                  </button>
                  <button
                    type="button"
                    className="outline-new ag-extra ag-hint" aria-label="Plan separately" data-hint="Plan separately"
                    disabled={disabled}
                    draggable={!disabled && !agenda.list}
                    title={agenda.list ? undefined : "Click or drag onto the agenda"}
                    onDragStart={(event) => startDraftDrag(event, "split")}
                    onClick={() => show({ kind: "split", base: trip })}
                  >
                    <Route size={16} aria-hidden="true" /> <span>Plan separately</span>
                  </button>
                </>}
                <AgendaControls styleRow={styleRow} settings={agenda} colors={colors} onReview={() => review(!agenda.review)} />
              </div>
            </div>
            {tab === "agenda" && <SelectionBar selection={group} disabled={disabled || !!edits.drafts.length}/>}
            <div className="ag-style-row" ref={setStyleRow} />
            {agenda.failedSettings && <div role="alert" className="notice">
              Your {agenda.failedSettings} changed for this session. This device couldn’t save it.
              <button className="outline-new" onClick={agenda.retry}>Retry</button>
            </div>}
            </div>
            <div className="board-layout">
              <aside inert={group.active && tab==="agenda"} id="planning-sidebar" aria-label="Planning sidebar" hidden={!workspace.open || agenda.review}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && !event.defaultPrevented && !event.currentTarget.querySelector(":popover-open")) {
                    workspace.toggle();
                    sidebarToggle.current?.focus();
                  }
                }}>
                {compact && <div className="seg" role="group" aria-label="Sidebar collection">
                  {([["activity", "Activities"], ["hotel", "Stays"], ["transport", "Transport"]] as const)
                    .map(([section, label]) => (
                      <button key={section} aria-label={label + " in sidebar"}
                        aria-pressed={workspace.section === section}
                        onClick={() => workspace.select(section)}>{label}</button>
                    ))}
                </div>}
                {tab === "agenda" && workspace.open && shelf(false, workspace.section === "all" ? "activity" : workspace.section)}
              </aside>
              <div className="calendar-wrap">
                <Agenda
                  key={trip.id}
                  pager={pager}
                  trip={trip}
                  selection={tab === "agenda" && !agenda.review ? group : undefined}
                  readOnly={!ready || agenda.review}
                  saving={busy}
                  settings={agenda}
                  now={overview ? undefined : agenda.now}
                  overview={overview}
                  cards={agenda.cards}
                  interest={interestByActivity}
                  onAnytime={() => agenda.change({ anytime: !agenda.anytime })}
                  onTransport={(day,time,from,to) => openJourney(undefined,day,time,{from,to})}
                  colors={colors}
                  travelerId={overview ? undefined : travelerId}
                  selfId={identity}
                  onAddDraft={(kind, day, time, journeyId) => {
                    if (kind === "split")
                      show({ kind: "split", slot: { day, time }, base: trip });
                    else if (journeyId) {
                      const journey = journeysFor(trip,travelerId).find(j=>j.id===journeyId && j.legs.some(l=>l.pending));
                      if (journey) openJourney(journey,day,time);
                    } else openJourney(undefined,day,time);
                  }}
                  onEditSplit={splitId =>
                    show({ kind: "split", splitId, mode: "preview", base: trip })
                  }
                  onResizeSplit={async (id, endTime) => {
                    try {
                      await commitEdit(resizeSplit(trip, id, endTime), trip);
                    } catch (e) {
                      setError(message(e));
                    }
                  }}
                  focusDay={workspace.loaded ? workingDay : undefined}
                  editingDay={tab === "agenda" && panels.active?.initial.kind === "visit"
                    ? panels.active.initial.date ?? undefined : undefined}
                  reveal={tab === "agenda" ? reveal : undefined}
                  onVisibleDay={(day) => {
                    if (tab === "agenda" && day !== workingDay && days.includes(day)) focus(day);
                  }}
                  onEdit={edit}
                  onAdd={add}
                  onMove={move}
                  onResize={async (id, endTime) => {
                    try {
                      const item = entries.find((i) => i.id === id);
                      if (item) {
                        const saved = await commitEdit(
                          applyItem(trip, { ...item, endTime }),
                          trip,
                          visit => show({ kind: "item", initial: visit, fresh: false, base: trip }),
                        );
                        if (saved && item.unusualAttendance) setSavedNotice(item.title + attendanceNotice(item));
                      }
                    } catch (e) {
                      setError(message(e));
                    }
                  }}
                />
                <div className="agenda-feedback" role="status" aria-atomic="true">
                  {savedNotice && (
                    <p className="saved-feedback">
                      <Check size={15} aria-hidden="true" /> <span>{savedNotice}</span>
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
          {selected && panel?.kind === "details" && (
            <aside className="activity-panel" role={selected.kind === "hotel" ? "dialog" : undefined}
              aria-label={selected.kind === "hotel" ? "Edit item" : "Activity details"} key={selected.id}>
              <ActivityPanel activity={selected} actions={actions} trip={trip} busy={disabled} entries={entries}
                focusVisits={panel.visits} focusField={panel.focus} close={() => panels.switchTo()}
                interest={renderInterest(selected.id)} edit={v => edit(v.id)} view={showOnAgenda}
                remove={async () => {
                  await persist(deleteEntry(trip, selected.id));
                  edits.discard(selected.id);
                  panels.switchTo();
                }} />
            </aside>
          )}
          {panel?.kind === "general" && <aside className="activity-panel" aria-label="General activities">
            <ManageGeneral trip={trip} actions={actions} busy={disabled} close={() => panels.switchTo()}/>
          </aside>}
          {panels.sessions.map(editor => {
            const { initial, base } = editor;
            const activity = initial.activityId ? edits.find(initial.activityId) : undefined;
            const title = editor.kind === "picker" ? "Add to " + formatDate(initial.date!, {
              weekday: "long", month: "short", day: "numeric",
            }) : editor.fresh ? "Add itinerary item" : "Edit visit";
            const cancel = () => {
              panels.discard(editor);
              if (tab === "transport" && initial.category === "transport") {
                draftFocus.current = { journeyId: initial.id };
                return;
              }
              if (tab === "agenda" && initial.kind === "visit" && !editor.fresh) {
                requestAnimationFrame(() => {
                  const card = document.querySelector<HTMLButtonElement>(
                    `.ag-board [data-ag-entry="${CSS.escape(initial.id)}"] .ag-event-title`,
                  );
                  (card ?? document.querySelector<HTMLElement>(".ag-scroll"))?.focus();
                });
                return;
              }
              if (tab === "hotel" && initial.category === "hotel") {
                const trigger = stayTrigger.current;
                requestAnimationFrame(() => {
                  // Resizing around the editor can remount the clicked date.
                  const stay = trigger?.stay ? '[data-stay="' + CSS.escape(trigger.stay) + '"] ' : "";
                  const date = trigger?.day && document.querySelector<HTMLButtonElement>(
                    stay + '[data-night="' + CSS.escape(trigger.day) + '"] button',
                  );
                  const button = date || trigger?.button;
                  if (button?.isConnected && !button.disabled) button.focus();
                  else document.querySelector<HTMLInputElement>(".hotel-library .search-input input")?.focus();
                });
                return;
              }
              if (activity) requestAnimationFrame(() => {
                const row = `[data-activity="${CSS.escape(activity.id)}"]`;
                const target = editor.fresh ? `${row} .library-schedule`
                  : `[data-occurrence="${CSS.escape(initial.id)}"] .idea-card`;
                document.querySelector<HTMLButtonElement>(`${row} .activity-title, ${target}`)?.focus();
              });
            };
            const close = () => {
              if (!editor.dirty) return cancel();
              panels.switchTo();
              setResumeId(initial.id);
              draftFocus.current = "resume";
            };
            const save = async (draft: Item) => {
              try { await saveItem(draft, editor); }
              catch (e) {
                draftFocus.current = "retry";
                panels.update(editor, { failed: true });
                throw e;
              }
            };
            if (initial.category === "transport")
              return (
                <section
                  key={base.id + "/" + initial.id}
                  role="dialog"
                  aria-modal="false"
                  aria-label={editor.fresh ? "Add journey" : "Edit journey"}
                  className="activity-panel journey-panel"
                  hidden={editor !== panels.active}
                >
                  <JourneyEditor
                    editor={editor}
                    visible={editor === panels.active}
                    busy={disabled}
                    cancel={cancel} close={close}
                    dirty={(journeyError) => {
                      if (!editor.dirty || editor.journeyError !== journeyError)
                        panels.update(editor, { journeyError });
                    }}
                    saveMode={async (mode, remove) => {
                      const changed = remove ? deleteEntry(base, mode.id) : saveMode(base, mode);
                      const saved = await persist(changed, false, false, base);
                      panels.update(editor, {
                        base: {
                          ...base,
                          activities: [
                            ...base.activities.filter((a) => a.id !== mode.id),
                            ...saved.activities.filter((a) => a.id === mode.id),
                          ],
                        },
                      });
                    }}
                    save={async (next, day, id) => {
                      try {
                        if (await commitEdit(next, base, undefined, undefined, true)) {
                          panels.discard(editor);
                          const journey = next.journeys.find(
                            (j) => j.id === initial.id || !base.journeys.some((b) => b.id === j.id),
                          );
                          const first = journey && transportLeg(next, journey.legs[0]);
                          const last = journey && transportLeg(next, journey.legs.at(-1)!);
                          const route =
                            first?.route && last?.route
                              ? first.route.from + " → " + last.route.to
                              : first?.label;
                          const who =
                            journey?.legs.length === 1 &&
                            first?.travelerIds &&
                            travelerNames(next, first.travelerIds, identity, labels);
                          setSavedNotice(
                            [first ? "Saved " + route : "Journey removed", formatDate(day), who]
                              .filter(Boolean)
                              .join(" · "),
                          );
                          if (tab === "transport") draftFocus.current = { journeyId: journey?.id };
                          if (tab === "agenda") {
                            const visible =
                              journey && journeysFor(next, travelerId).find((j) => j.id === journey.id);
                            const timed = visible?.legs.find((l) => !l.pending);
                            jump(timed ? transportLeg(next, timed).date : day, timed?.id ?? id);
                          }
                        }
                      } catch (e) {
                        panels.update(editor, { failed: true });
                        throw e;
                      }
                    }}
                  />
                </section>
              );
            if (initial.category === "hotel") return <section key={base.id + "/" + initial.id}
              role="dialog" aria-modal="false" aria-label={editor.fresh ? "Add itinerary item" : "Edit item"}
              className="activity-panel stay-panel" hidden={editor !== panels.active}>
              <StayEditor editor={editor} visible={editor === panels.active} comparison={comparison}
                cancel={cancel} close={close} busy={disabled} dirty={() => { if (!editor.dirty) panels.update(editor, {}); }}
                save={async (next,day) => {
                  try {
                    if (await commitEdit(next,base)) {
                      panels.discard(editor);
                      jump(day);
                      if (tab === "agenda") setSavedNotice("Overnight plan updated · " + formatDate(day));
                    }
                  } catch (e) { panels.update(editor,{failed:true}); throw e; }
                }}
                schedule={(day,time,kind,hotel) => {
                  const routine = reusableActivities(trip).find(a => a.id === "reusable-activity-"+kind)!;
                  panels.visit({kind:"item",fresh:true,base:trip,travelerId,initial:{
                    ...libraryItem(trip,routine),id:newId(),date:day,time,notes:hotel,
                  }});
                }}/>
            </section>;
            return <section key={base.id + "/" + initial.id} role="dialog" aria-modal="false" aria-label={title}
              hidden={editor !== panels.active} className="activity-panel visit-panel"
              onChangeCapture={() => { if (!editor.dirty) panels.update(editor, {}); }}
              onClickCapture={e => {
                if (!editor.dirty && (e.target as Element).closest(".seg button, .activity-suggestions button, .extra button, .form > div > .outline-new"))
                  panels.update(editor, {});
              }}>
              {editor.kind === "picker" ? <>
                <PanelHeader title={title} close={close} dirty={editor.dirty} disabled={busy}/>
                <ActivityPicker trip={base} initial={initial} busy={busy} onCancel={cancel}
                  onSave={save} onDetails={item => panels.update(editor, { kind: "item", initial: item })} />
              </> : <ItemForm initial={initial} trip={base} isNew={editor.fresh}
                travelerId={editor.travelerId ?? travelerId}
                onTransport={(day,time) => openJourney(undefined,day,time)}
                onSeparate={mode => {
                  const visit = base.visits.find(v => v.id === initial.id);
                  const split = visit && base.splits.find(s => timeOverlaps(s.time, visit.time));
                  show({ kind: "split", base, fromVisit: initial.id, mode, splitId: split?.id });
                }}
                dirty={editor.dirty}
                panel={{ close, title: activity?.name,
                  review: bookingReview?.editorId === initial.id ? bookingDecision : undefined, details: activity && trip.activities.some(a => a.id === activity.id)
                  ? () => actions.details(activity.id) : undefined }}
                busy={busy} workingDay={workingDay} onCancel={cancel} renderInterest={renderInterest}
                onSave={save} onDelete={async () => {
                  await persist(deleteEntry(base, initial.id), false, false, base);
                  cancel();
                }} />}
            </section>;
          })}
          </div>
        </main>
      </div>
      {group.review && (
        <GroupEdits
          selection={group}
          busy={busy}
          onSave={async (next, base, label, reviewed) => {
            await persist(next, false, false, base, { label, reviewed });
            group.cancel();
            setResult(label + " · Saved");
          }}
        />
      )}
      {editingColors && (
        <ColorEditor
          trip={trip}
          colors={personalColors}
          baseColors={baseColors}
          onClose={() => editColors(false)}
          onSave={(next) => {
            localStorage.setItem(colorKey, JSON.stringify(next));
            setPalette({ key: colorKey, colors: next });
          }}
        />
      )}
      {overlay?.kind === "item" && (
        <ItemForm
          initial={overlay.initial}
          trip={trip}
          isNew={overlay.fresh}
          busy={busy}
          workingDay={workingDay}
          onCancel={() => open(null)}
          renderInterest={renderInterest}
          onSave={saveItem}
          onDelete={async () => {
            await persist(
              deleteEntry(overlay.base, overlay.initial.id),
              false,
              false,
              overlay.base,
            );
            open(null);
          }}
        />
      )}
      {overlay?.kind === "travelers" && (
        <Travelers
          key={historyKey}
          trip={trip}
          entry={cloudEntry}
          joining={!!overlay.joining}
          helping={!!overlay.helping}
          refresh={async () => { setCloud(await loadCloudTrips()); }}
          busy={busy}
          accountName={cloudEntry ? account?.name : undefined}
          close={() => open(null)}
          change={changeTraveler}
          saveGuests={async (next) => {
            if (await commitEdit(next, trip)) {
              open(null);
              setResult("Travelers updated");
            }
          }}
        />
      )}
      {overlay?.kind === "split" && (
        <SplitEditor
          onCancel={() => open(null)}
          trip={overlay.base}
          initial={overlay.base.splits.find(s => s.id === overlay.splitId)}
          day={overlay.slot?.day ?? workingDay}
          startTime={overlay.slot?.time}
          busy={busy}
          viewer={!overlay.mode || overlay.mode === "new" ? planningFor : viewer}
          selfId={identity}
          fromVisit={overlay.fromVisit}
          onSwitch={switchProfile}
          mode={overlay.mode}
          onSave={async (next, notice) => {
            if (!(await commitEdit(next, overlay.base))) return;
            if (overlay.fromVisit && panels.active) panels.discard(panels.active);
            else panels.switchTo();
            open(null);
            setTab("agenda");
            const split = next.splits.find(s => s.id === overlay.splitId ||
              !overlay.base.splits.some(old => old.id === s.id));
            if (split && !overlay.base.splits.some(s => s.id === split.id &&
              split.time.start.instant === s.time.start.instant)) jump(clockFields(split.time).date, split.id);
            setSavedNotice(notice);
          }}
        />
      )}
      {attendanceReview && (
        <Dialog title="Review confirmed bookings" onClose={() => {
          attendanceReview.resolve(false); setAttendanceReview(undefined);
        }}>
          <div className="form">
            <p>Attendance is changing. Check the group size with each provider. Reservations stay unchanged.</p>
            <ul>{attendanceReview.bookings.map((text,i) => <li key={i}>{text}</li>)}</ul>
            <footer>
              <button onClick={() => { attendanceReview.resolve(false); setAttendanceReview(undefined); }}>Cancel</button>
              <button className="primary" onClick={() => {
                attendanceReview.resolve(true); setAttendanceReview(undefined);
              }}>Confirm attendance</button>
            </footer>
          </div>
        </Dialog>
      )}
      {overlay?.kind === "account" && account && (
        <AccountSettings account={account} close={()=>open(null)} saved={(updated,conflict)=>{
          setAccount(updated);
          setCloud(rows=>rows.map(row=>({
            ...row,
            labels:row.labels.map(l=>l.id===row.access.selfId ?
              {...l,name:updated.name,initial:Array.from(updated.last)[0]?.toUpperCase() ?? ""}:l),
            members:row.members?.map(m=>m.id===updated.id ? {...m,name:updated.name} : m)
          })));
          if (!conflict) {open(null);setResult("Account name saved");}
        }}/>
      )}
      {overlay && !(overlay.kind==="account" && account) && overlay.kind !== "item" && overlay.kind !== "split" && overlay.kind !== "travelers" && (
        <Dialog
          title={
            overlay.kind === "new"
              ? "Create a trip"
              : overlay.kind === "trip-settings"
              ? "Edit trip"
              : overlay.kind === "trips"
              ? "My trips"
              : overlay.kind === "share"
              ? "Share trip"
              : overlay.kind === "legend"
              ? "Legend"
              : "Workspace account"
          }
          headerActions={overlay.kind === "legend" && (
            <button className="outline-new" onClick={() => editColors(true)}>
              <PaletteIcon size={16} aria-hidden="true" /> Category colors
            </button>
          )}
          onClose={() => {
            if (!busy) open(null);
          }}
        >
          {overlay.kind === "legend" && <div className="form">{categoryKey}</div>}
          {(overlay.kind === "new" || overlay.kind === "trip-settings") && (
            <TripForm
              initial={
                overlay.kind === "trip-settings" ? overlay.base : undefined
              }
              busy={busy}
              onSave={async (t) => {
                if (overlay.kind === "trip-settings") {
                  await persist(t, false, false, overlay.base);
                  if (workingDay < t.startDate || workingDay > t.endDate) jump(t.startDate);
                } else {
                  await persist(t, true);
                  setActive(t.id);
                }
                open(null);
              }}
            />
          )}
          {overlay.kind === "trips" && (
            <div className="form">
              {all.map((t) => (
                <button
                  key={t.id}
                  className="trip-row"
                  onClick={() => {
                    setActive(t.id);
                    open(null);
                  }}
                >
                  <span className="shelf-symbol">
                    <Route size={18} />
                  </span>
                  <span>
                    <strong>{t.title}</strong>
                    <small>{t.destination} · {cloud.some(c => c.trip.id === t.id) ? "Cloud" : "This device"}</small>
                  </span>
                  {trip.id === t.id && <Check size={17} />}
                </button>
              ))}
              <button
                className="primary"
                disabled={disabled}
                onClick={() => open({ kind: "new" })}
              >
                <Plus size={16} />
                Create trip
              </button>
            </div>
          )}
          {overlay.kind === "account" && (
            <div className="form">
              <p>
                {cloudConfigured
                  ? "Sign in with Google to save trips online and invite friends."
                  : "Sign-in is unavailable here. You can still plan and save trips in this browser."}
              </p>
              {cloudConfigured && (
                <button
                  className="primary"
                  onClick={async () => {
                    try {
                      await signInGoogle();
                    } catch (e) {
                      setError(message(e));
                    }
                  }}
                >
                  <LogIn size={16} />
                  Continue with Google
                </button>
              )}
              {error && <p role="alert">{error}</p>}
            </div>
          )}
          {overlay.kind === "share" && (
            <Sharing
              key={trip.id}
              trip={trip}
              entry={cloudEntry}
              onRevoke={async () => setCloud(await loadCloudTrips())}
              account={!!account}
              onUpload={async () => {
                if (!account) return;
                const copy = cloudCopy(trip, account);
                await persist(copy, true, true);
                setActive(copy.id);
              }}
            />
          )}
        </Dialog>
      )}
      {bookingReview && !bookingReview.editorId && (
        <Dialog title={bookingReview.stay ? "Change a booked stay?" : "Move a booked visit?"}
          onClose={() => finishReview(false)}>{bookingDecision}</Dialog>
      )}
      {overlap && (
        <Dialog
          title="Overlapping commitments"
          onClose={() => {
            overlap.resolve("cancel");
            setOverlap(null);
          }}
        >
          <div className="form">
            <p>
              <strong>{commitmentName(overlap.visit)}</strong> overlaps{" "}
              {overlap.commitments.length === 1
                ? "this commitment."
                : "these commitments."}
            </p>
            <ul className="overlap-commitments">
              {overlap.commitments.map((item) => (
                <li key={item.id}>
                  <strong>{commitmentName(item)}</strong>
                  <span>{commitmentTime(item)}</span>
                </li>
              ))}
            </ul>
            <footer>
              <button
                type="button"
                onClick={() => {
                  overlap.resolve("adjust");
                  setOverlap(null);
                }}
              >
                Adjust time
              </button>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  overlap.resolve("keep");
                  setOverlap(null);
                }}
              >
                Keep overlap
              </button>
            </footer>
          </div>
        </Dialog>
      )}
      {warning && (
        <Dialog
          title="Move region block?"
          onClose={() => {
            warning.resolve(false);
            setWarning(null);
          }}
        >
          <div className="form">
            <p>
              Move this region and {warning.count} timed{" "}
              {warning.count === 1 ? "visit" : "visits"} together?{" "}
              {warning.booked > 0 &&
                warning.booked +
                  " booked. Check the reservation time with the venue."}
            </p>
            {warning.changes.map((change,i) => <BookingComparison key={i} change={change} />)}
            <label className="check">
              <input
                type="checkbox"
                checked={skipWarning}
                onChange={(e) => setSkipWarning(e.target.checked)}
              />
              Don’t warn me again for moves without bookings
            </label>
            <footer>
              <button
                onClick={() => {
                  warning.resolve(false);
                  setWarning(null);
                }}
              >
                Cancel
              </button>
              <button
                className="primary"
                onClick={async () => {
                  try {
                    if (skipWarning) {
                      if (account) await setWarningPreference();
                      else localStorage.setItem(prefKey, "skip");
                    }
                    warning.resolve(true);
                  } catch (e) {
                    setError(message(e));
                    warning.resolve(false);
                  } finally {
                    setWarning(null);
                  }
                }}
              >
                Move block
              </button>
            </footer>
          </div>
        </Dialog>
      )}
    </ItineraryNames.Provider>
  );
}

function Sharing({
  trip,
  entry,
  account,
  onRevoke,
  onUpload,
}: {
  trip: Trip;
  entry?: CloudTrip;
  account: boolean;
  onRevoke: () => Promise<void>;
  onUpload: () => Promise<void>;
}) {
  const [email, setEmail] = useState(""),
    [url, setUrl] = useState(""),
    [editors, setEditors] = useState<{ email: string; accepted: boolean }[]>(
      [],
    ),
    [status, setStatus] = useState(""),
    [pending, setPending] = useState(false);
  useEffect(() => {
    if (entry?.role === "owner")
      listEditors(trip.id)
        .then(setEditors)
        .catch((e) => setStatus(message(e)));
  }, [entry?.role, trip.id]);
  async function run(fn: () => Promise<void>) {
    if (pending) return;
    setPending(true);
    setStatus("");
    try {
      await fn();
    } catch (e) {
      setStatus(message(e));
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="form">
      {!entry ? (
        <>
          <p>
            {account
              ? "Save a cloud copy to share this trip with friends."
              : cloudConfigured
                ? "Sign in to create a shared copy of this trip."
                : "Sharing is unavailable here. This trip stays in this browser on this device."}
          </p>
          {cloudConfigured && (
            <button
              className="primary"
              disabled={pending}
              onClick={() => void run(account ? onUpload : signInGoogle)}
            >
              {account ? "Save a cloud copy" : "Continue with Google"}
            </button>
          )}
        </>
      ) : entry.role !== "owner" ? (
        <p>The trip owner manages editor invitations and view links.</p>
      ) : (
        <>
          <h3>Editor access</h3>
          <form
            className="invite"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await inviteEditor(trip.id, email);
                setEditors(await listEditors(trip.id));
                setEmail("");
                setStatus(
                  "Access granted. Ask your friend to sign in with that Google account.",
                );
              });
            }}
          >
            <input
              type="email"
              aria-label="Editor email address"
              placeholder="Friend’s Google email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button className="primary" disabled={pending}>
              <UserPlus size={15} />
              Invite
            </button>
          </form>
          {editors.map((ed) => (
            <div className="person" key={ed.email}>
              {ed.email}
              <button
                disabled={pending}
                aria-label={"Remove " + ed.email}
                className="icon"
                onClick={() =>
                  void run(async () => {
                    await removeEditor(trip.id, ed.email);
                    await onRevoke();
                    setStatus("Editor access removed. Any traveler link was removed too. Plans are unchanged.");
                    setEditors(await listEditors(trip.id));
                  })
                }
              >
                <X size={15} />
              </button>
            </div>
          ))}
          <hr />
          <h3>Read-only link</h3>
          <p>
            Anyone with the link can view the itinerary. Creating a new link
            replaces the previous one.
          </p>
          {url && (
            <label>
              View link
              <input readOnly value={url} />
            </label>
          )}
          <div className="buttons">
            <button
              disabled={pending}
              onClick={() =>
                void run(async () => setUrl(await enableViewLink(trip.id)))
              }
            >
              <Link2 size={15} />
              Create link
            </button>
            {url && (
              <button
                onClick={() =>
                  void run(async () => {
                    await navigator.clipboard.writeText(url);
                    setStatus("Link copied.");
                  })
                }
              >
                <Copy size={15} />
                Copy
              </button>
            )}
            <button
              disabled={pending}
              onClick={() =>
                void run(async () => {
                  await revokeViewLink(trip.id);
                  setUrl("");
                  setStatus("Public access disabled.");
                })
              }
            >
              <Unlink size={15} />
              Disable link
            </button>
          </div>
        </>
      )}
      {status && <p role="status">{status}</p>}
    </div>
  );
}
