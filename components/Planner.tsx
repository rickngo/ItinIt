"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  PanelLeftClose,
  PanelLeftOpen,
  CalendarDays,
  MapPin,
  BedDouble,
  Pencil,
  Share2,
  ChevronDown,
  Plus,
  TrainFront,
  Check,
  FilePen,
  Clock3,
  TriangleAlert,
  Luggage,
  Route,
  Users,
  X,
  LoaderCircle,
  Palette as PaletteIcon,
} from "lucide-react";
import { InterestButton, useActivityInterest } from "./ActivityInterest";
import { Hints } from "./Hints";
import ActivityPanel, { ManageGeneral, PanelHeader } from "./ActivityPanel";
import type { ActivityActions } from "./ActivityCollection";
import { useActivityEdits } from "./useActivityEdits";
import { changeReview } from "./changeReview";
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
import { PausedDrafts } from "./PausedDrafts";
import SplitEditor, { type PlanMode } from "./SplitEditor";
import Agenda from "./Agenda";
import { AgendaControls, ViewSettings, useAgendaSettings, viewSettingsPage } from "./AgendaSettings";
import { SettingsMenu, useAppearance } from "./Appearance";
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
  saveMode,
  deleteEntry,
  foreseeEdit,
  keepMine,
  moveEntry,
  personalEdit,
  resizeSplit,
  sameTrip,
} from "@/lib/planning";
import { Dialog } from "./Dialog";
import { ItemForm, TripForm } from "./Forms";
import { blankItem, categoryNames } from "./items";
import {
  journeysFor,
  transportLeg,
  endpointLabel,
  type Journey,
  travelerNames,
  itineraryNames,
  samePeople,
  timeOverlaps,
  newRow,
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
  saveCloudTrip,
  changeCloudTraveler,
  getWarningPreference,
  setWarningPreference,
  CloudConflictError,
  TripAccessError,
  type Account,
  type CloudTrip,
  type ActivityInterest,
} from "@/lib/cloud";
import { eraseOffline, keepOffline } from "@/lib/offline";
import { zoneName } from "@/lib/timeZones";
import { useTrips, type TripsStore } from "./useTrips";
import { EarlierEditError, useSaveQueue } from "./useSaveQueue";
import { useOfflineShell } from "./useOfflineShell";
import { useOnline, useQuiet } from "./useQuiet";
import { hasRecord, sameRecord } from "./liveChanges";
import { NoTrips, Opening, SignIn, Unavailable } from "./Welcome";
import { OfflineTrip } from "./OfflineTrip";
import { Sharing } from "./Sharing";
import { RemoveTrip } from "./RemoveTrip";
type SaveOptions = {
  recovery?: boolean;
  label?: string;
  reviewed?: string[];
  traveler?: TravelerAction;
  /** Shows the change right away and saves it while the planner stays usable. */
  background?: boolean;
  /** Also saves in the background. The form leaves the screen, and returns if its save fails. */
  editor?: VisitEditor;
  /** Runs once the change is on screen. */
  shown?: () => void;
};
/** What happens when the traveler prefers the version that was saved first. */
type EditOptions = Pick<SaveOptions, "traveler" | "background" | "editor" | "shown"> & {
  theirs?: () => void;
};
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
  | { kind: "new" | "trips" | "share" | "account" | "legend" | "remove" };
const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Please try again.");
/** Names what stayed as it was, with a way to try again once the change could be sent. */
const failure = (what: string, e: unknown, retry?: () => void) => ({
  text: "Couldn’t " + what + ". " + message(e).replace(/^Couldn’t connect\. | and try again(?=\.$)/g, ""),
  retry,
});

function commitmentName(item: Item) {
  return item.route ? item.route.from + " → " + item.route.to : item.title;
}
function commitmentTime(item: Item) {
  if (item.departure && item.arrival)
    return endpointLabel(item.departure) + " – " + endpointLabel(item.arrival);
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
  return (
    <div className="booking-comparison">
      <strong>{name}</strong>
      <div>
        <b>Reserved for</b> {formatDate(start.date)} · {formatTime(start.time)}
        {start.zone !== end.zone && " · " + zoneName(start.zone)} –{" "}
        {start.date !== end.date && formatDate(end.date) + " · "}
        {formatTime(end.time)}
        {!sameZone && " · " + zoneName(end.zone)}
      </div>
      <div>
        <b>New plan</b> {commitmentTime(plan)}
        {!sameZone && !plan.departure && " · " + zoneName(plan.agendaZone!)}
      </div>
      {sameZone && <small>{zoneName(start.zone)}</small>}
    </div>
  );
}

export default function Planner() {
  const store = useTrips();
  const appearance = useAppearance();
  useOfflineShell();
  const { account, trips, offline } = store;
  if (offline) return <OfflineTrip copy={offline} design={appearance.design} />;
  if (store.error) return <Unavailable message={store.error} retry={store.open} />;
  if (cloudConfigured && !trips) return <Opening />;
  if (!account || !trips) return <SignIn />;
  if (!trips.length) return <NoTrips account={account} store={store} />;
  return <Workspace key={account.id} store={store} account={account} cloud={trips} appearance={appearance} />;
}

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

function Workspace({
  store,
  account,
  cloud,
  appearance,
}: {
  store: TripsStore;
  account: Account;
  cloud: CloudTrip[];
  appearance: ReturnType<typeof useAppearance>;
}) {
  const { setAccount, setTrips: setCloud, incoming } = store;
  const [selection, select] = useState(() => openingTrip(cloud));
  const saves = useSaveQueue(store);
  const { busy, writing } = saves;
  const online = useOnline();
  const [overlay, open] = useState<Overlay | null>(null),
    [error, setError] = useState<{ text: string; retry?: () => void } | null>(null),
    [tab, setTab] = useState<"agenda" | LibrarySection>("agenda");
  const stayTrigger = useRef<{ button: HTMLButtonElement; day?: string; stay?: string } | null>(null);
  const [comparison, setComparison] = useState<HTMLDivElement | null>(null);
  const sidebarToggle = useRef<HTMLButtonElement>(null);
  const cloudEntry = cloud.find((c) => c.trip.id === selection) ?? cloud[0];
  const trip = saves.shown(cloudEntry.trip);
  const [reveal, setReveal] = useState<{ day: string; now?: boolean; entry?: string; region?: string }>();
  const [failedEdit, setFailedEdit] = useState<Overlay | null>(null);
  const historyKey = account.id + "/" + trip.id;
  const history = usePersonalHistory(historyKey);
  const [deferred, setDeferred] = useState<Set<string>>(() => new Set());
  const [result, setResult] = useState("");
  useEffect(() => {
    if (!result) return;
    const timeout = window.setTimeout(() => setResult(""), 6000);
    return () => window.clearTimeout(timeout);
  }, [result]);
  const [recoveryFailed, setRecoveryFailed] = useState(false);
  const panels = useVisitPanels(trip.id);
  const { panel } = panels;
  const group = useSelection(trip, () => {
    panels.switchTo();
    workspace.closeDrawer();
    agenda.setPanel(undefined);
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
  const viewKey = "itinit.traveler-view." + account.id + "." + trip.id;
  const identity = cloudEntry.access.selfId ?? undefined;
  const labels = useMemo(() => itineraryNames(trip, cloudEntry.labels), [trip, cloudEntry]);
  const self = trip.travelers.find((t) => t.id === identity);
  const profiles = [
    ...trip.travelers,
    // Old plans could be named before anyone was assigned. Keep them reachable.
    ...trip.splits.flatMap((s) =>
      s.paths.filter((p) => !p.travelerIds.length).map((p) => ({ ...newRow(trip, p.id), name: p.name })),
    ),
  ];
  const [view, setView] = useState<{ key: string; id: string }>();
  useEffect(() => {
    try {
      setView({ key: viewKey, id: sessionStorage.getItem(viewKey) ?? "" });
    } catch {
      setView(undefined);
    }
  }, [viewKey]);
  const defaultPerson = self ??
    trip.travelers[0] ?? { ...newRow(trip, identity ?? "unassigned"), name: "Traveler" };
  const viewer =
    profiles.find((t) => view?.key === viewKey && t.id === view.id) ?? self ?? profiles[0] ?? defaultPerson;
  // A legacy path label can open a schedule, but it is never a guest's name or ID.
  const planningFor = trip.travelers.find((t) => t.id === viewer.id) ?? defaultPerson;
  const travelerId = viewer.id;
  const agenda = useAgendaSettings(trip, account.id, travelerId);
  const layout = useWorkspaceLayout();
  const compact = layout.navigation === "compact";
  const workspace = useWorkspace("itinit.workspace." + account.id + "." + trip.id, compact);
  const [journeySearches] = useState(() => new Map<string, string>());
  const { day: focusDay, focus } = workspace;
  const workingDay = focusDay >= trip.startDate && focusDay <= trip.endDate ? focusDay : trip.startDate;

  function switchProfile(id: string) {
    group.cancel();
    panels.switchTo();
    open(null);
    setResult("");
    setView({ key: viewKey, id });
    try {
      sessionStorage.setItem(viewKey, id);
    } catch {
      /* The current tab can still switch. */
    }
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
  const interest = useActivityInterest(trip.id, account.id, store.interestSignal);
  const interestByActivity = useMemo(() => {
    const groups = new Map<string, ActivityInterest[]>();
    for (const person of interest.rows) {
      const group = groups.get(person.activityId);
      if (group) group.push(person);
      else groups.set(person.activityId, [person]);
    }
    return groups;
  }, [interest.rows]);
  const colorKey = "itinit.colors." + account.id + "." + trip.id;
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
          ([, color]) => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color),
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
    changes: BookingChange[];
    editorId?: string;
    resolve: (ok: boolean) => void;
    stay?: { name: string; current: string; proposed: string; reservations: string[] };
  }>();
  const [attendanceReview, setAttendanceReview] = useState<{
    bookings: string[];
    resolve: (yes: boolean) => void;
  }>();
  const [skipWarning, setSkipWarning] = useState(false);
  const [overlap, setOverlap] = useState<{
    visit: Item;
    commitments: Item[];
    resolve: (decision: "adjust" | "keep" | "cancel") => void;
  } | null>(null);
  const [clash, setClash] = useState<{ theirs: string[]; resolve: (choice?: "mine" | "theirs") => void }>();
  const deferKey = "itinit.defer." + historyKey;
  useEffect(() => {
    if (!cloudEntry.access.prompt || overlay || deferred.has(deferKey)) return;
    try {
      if (sessionStorage.getItem(deferKey)) {
        setDeferred((keys) => new Set(keys).add(deferKey));
        return;
      }
    } catch {
      /* A failed preference can still be remembered in memory. */
    }
    open({ kind: "travelers", joining: true });
  }, [cloudEntry, overlay, deferred, deferKey]);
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
  async function persist(next: Trip, create = false, base = trip, options: SaveOptions = {}) {
    const { traveler, editor } = options;
    const background = !!(options.background || editor);
    let plan: Trip | undefined;
    if (background)
      try {
        plan = foreseeEdit(base, next, saves.current(cloudEntry.trip), options.reviewed);
      } catch {
        // The server has the last word, and its answer explains the conflict.
      }
    const step = !create && !options.recovery && !traveler && personalEdit(base, next, options.label);
    const restoreHistory = history.snapshot();
    const sent = saves.run(trip.id, write, background, plan);
    setFailedEdit(null);
    setResult("");
    setError(null);
    const shown = () => {
      if (step) history.record(step);
      options.shown?.();
    };
    if (editor) panels.send(editor);
    if (plan) shown();
    try {
      const saved = await sent;
      if (!plan) shown();
      return saved.trip;
    } catch (e) {
      // An edit that was waiting is already gone from the history that the failed one restored.
      if (plan && !(e instanceof EarlierEditError)) restoreHistory();
      if (editor) panels.bringBack(editor);
      setFailedEdit(overlay);
      throw e;
    }

    async function write() {
      try {
        const saved = traveler
          ? await changeCloudTraveler(cloudEntry, traveler)
          : await saveCloudTrip(
              next,
              create ? null : cloudEntry.revision,
              create ? undefined : base,
              options.reviewed,
            );
        // Keep the plan on screen when the server agrees, so that nothing is drawn again.
        if (plan && sameTrip(plan, saved.trip)) saved.trip = plan;
        store.wrote(saved);
        setCloud((prev = []) => [saved, ...prev.filter((c) => c.trip.id !== next.id)]);
        return saved;
      } catch (e) {
        if (e instanceof CloudConflictError || e instanceof TripAccessError || traveler) {
          const latest = await store.reload();
          const refreshed = latest.find((row) => row.trip.id === trip.id);
          // Without the trip, wait for any draft to be copied or discarded.
          if (!refreshed) {
            store.hold(latest);
            throw new TripAccessError();
          }
          store.apply(latest);
          // Never carry an override or a switch confirmation onto a newer review.
          if (traveler && refreshed.revision !== cloudEntry.revision) throw new CloudConflictError();
          if (e instanceof CloudConflictError) e.latest = refreshed.trip;
        }
        throw e;
      }
    }
  }
  /** Saves an edit. When someone else changed the same thing first, the traveler picks a version. */
  async function settle(
    next: Trip,
    base: Trip,
    { theirs, ...options }: EditOptions = {},
  ): Promise<Trip | undefined> {
    try {
      return await persist(next, false, base, options);
    } catch (e) {
      if (!(e instanceof CloudConflictError) || !e.latest || options.traveler) throw e;
      const { latest } = e;
      let mine: Trip;
      try {
        mine = keepMine(base, next, latest);
      } catch {
        throw e;
      }
      const choice = await new Promise<"mine" | "theirs" | undefined>((resolve) =>
        setClash({ theirs: changeReview(mine, latest, labels).rows, resolve }),
      );
      setClash(undefined);
      if (choice === "theirs") theirs?.();
      return choice === "mine" ? settle(mine, latest, { theirs, ...options }) : undefined;
    }
  }
  const edits = useActivityEdits(trip, writing, (next) => persist(next, false, trip, { background: true }));
  function openStay(day: string, property?: string, existing?: Item, dates?: Dates, name = "") {
    workspace.closeDrawer();
    const initial = existing ?? {
      ...blankItem(day, null, "hotel"),
      activityId: property,
      title: trip.activities.find((a) => a.id === property)?.name ?? name,
    };
    panels.visit({
      kind: "item",
      base: trip,
      fresh: !existing,
      initial,
      travelerId,
      stayDates: dates,
      dirty: !!dates,
    });
  }
  const show = (m: Overlay | (VisitEditor & { kind: "picker" })) => {
    if (group.active) group.cancel();
    setError(null);
    if (m.kind === "split" && !trip.travelers.length && (!m.mode || m.mode === "new")) {
      open({ kind: "travelers" });
      return;
    }
    if (m.kind === "item" && m.initial.category === "hotel") {
      if (m.initial.date)
        return openStay(m.initial.date, m.initial.activityId, m.fresh ? undefined : m.initial);
      if (!m.fresh) return panels.switchTo({ kind: "details", id: m.initial.id, visits: false });
    }
    if (
      m.kind === "picker" ||
      (m.kind === "item" &&
        m.initial.date &&
        m.initial.kind !== "block" &&
        ["activity", "food"].includes(m.initial.category))
    ) {
      panels.visit({ ...m, travelerId, fromAgenda: tab === "agenda" });
      return;
    }
    open(m);
  };
  function openJourney(journey?: Journey, day = workingDay, time?: string, route?: Item["route"]) {
    workspace.closeDrawer();
    setError(null);
    setResult("");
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
    const journey = journeysFor(trip).find((j) => j.legs.some((l) => l.id === id));
    if (journey) return openJourney(journey);
    const activity = trip.activities.find((a) => a.id === id);
    const item = activity ? libraryItem(trip, activity) : entries.find((i) => i.id === id);
    if (item) show({ kind: "item", initial: item, fresh: false, base: trip });
  };
  const add = (date: string | null, time?: string, category: Category = "activity", blockId?: string) =>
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
    options: EditOptions = {},
  ) {
    validateTrip(next);
    const previous = new Map(base.visits.map((v) => [v.id, v]));
    const changed = next.visits.filter((v) => {
      const before = previous.get(v.id);
      return (
        !before ||
        before.time.start.instant !== v.time.start.instant ||
        before.time.end.instant !== v.time.end.instant
      );
    });
    const planned = agendaItems(next);
    const changes = changed.flatMap((v) => {
      const original = previous.get(v.id);
      if (!original || (reviewedJourney && v.route)) return [];
      return original.bookings.map((booking) => {
        const reservation = booking.ticketTime ?? original.flightTime ?? original.time;
        const name = base.activities.find((a) => a.id === booking.activityId)?.name;
        const destination = planned.find((item) => item.id === v.id)!;
        return {
          name: v.route ? commitmentName(destination) : (name ?? destination.title),
          reservation,
          plan: destination,
        };
      });
    });
    const moved = base.blocks.find((b) => {
      const after = next.blocks.find((i) => i.id === b.id);
      return after && after.time.start.instant !== b.time.start.instant;
    });
    for (const stay of base.stays) {
      if (!stay.bookings.length) continue;
      const after = next.stays.find((row) => row.id === stay.id);
      if (!after) continue; // Removal has its own confirmation with every reference.
      const reservationChange = stay.bookings.some(
        (b) => !after.bookings.some((a) => a.activityId === b.activityId && a.reference === b.reference),
      );
      if (
        !reservationChange &&
        sameDates(stay, after) &&
        stay.activityId === after.activityId &&
        !!stay.comparing === !!after.comparing &&
        samePeople(stay.travelerIds ?? [], after.travelerIds ?? [])
      )
        continue;
      const reservations = stay.bookings.map((b) => {
        const name = base.activities.find((a) => a.id === b.activityId)?.name;
        const kept = after.bookings.some((a) => a.activityId === b.activityId);
        return [name, b.reference, dateRange(b.reserved ?? stay), kept ? "Reserved" : "Remove confirmation"]
          .filter(Boolean)
          .join(" · ");
      });
      const name = agendaItems(base).find((i) => i.id === stay.id)!.title;
      const proposed = planned.find((i) => i.id === stay.id)!.title;
      const ok = await new Promise<boolean>((resolve) =>
        setBookingReview({
          changes: [],
          stay: {
            name,
            reservations,
            current: dateRange(stay),
            proposed:
              proposed +
              " · " +
              dateRange(after) +
              (next.travelers.length
                ? " · " +
                  (after.travelerIds ? travelerNames(next, after.travelerIds, undefined, labels) : "Everyone")
                : ""),
          },
          resolve,
        }),
      );
      if (!ok) return false;
    }
    const beforePlan = agendaItems(base);
    const affected = planned.filter((item) => {
      if (item.kind !== "visit" || !previous.has(item.id)) return false;
      const old = beforePlan.find((row) => row.id === item.id)!;
      const prior = base.travelers.length ? old.attendeeIds! : next.travelers.map((p) => p.id);
      return !samePeople(prior, item.attendeeIds!);
    });
    const bookings = affected
      .filter((row) => row.booked && !(reviewedJourney && row.route))
      .map((row) => row.title + " · " + travelerNames(next, row.attendeeIds!, identity, labels));
    if (base.travelers.length && next.travelers.length > base.travelers.length) {
      for (const stay of next.stays.filter((s) => !s.travelerIds))
        for (const b of stay.bookings)
          bookings.push(
            next.activities.find((a) => a.id === b.activityId)!.name + " · " + formatDate(stay.checkIn),
          );
      for (const leg of next.journeys.flatMap((j) => j.legs))
        if (leg.pending?.booking && !leg.travelerIds)
          bookings.push(transportLeg(next, leg).label + " · " + formatDate(leg.pending.date));
    }
    if (bookings.length) {
      const ok = await new Promise<boolean>((resolve) => setAttendanceReview({ bookings, resolve }));
      if (!ok) return false;
    }
    if (changes.length && !moved) {
      const ok = await new Promise<boolean>((resolve) => setBookingReview({ changes, resolve, editorId }));
      if (!ok) return false;
    }
    if (moved) {
      const children = base.visits.filter((v) => v.regionBlockId === moved.id);
      const skip = !changes.length && (await getWarningPreference());
      if (children.length && !skip) {
        setSkipWarning(false);
        const ok = await new Promise<boolean>((resolve) =>
          setWarning({
            count: children.length,
            booked: children.filter((v) => v.bookings.length).length,
            changes,
            resolve,
          }),
        );
        if (!ok) return false;
      }
    }
    const changedBlocks = next.blocks.filter((block) => {
      const old = base.blocks.find((row) => row.id === block.id);
      return (
        !old ||
        old.time.start.instant !== block.time.start.instant ||
        old.time.end.instant !== block.time.end.instant
      );
    });
    const reviewed = new Set<string>();
    const newConflicts = affected.filter(
      (item) =>
        !changed.some((row) => row.id === item.id) &&
        item.conflictIds?.some(
          (id) => !beforePlan.find((row) => row.id === item.id)?.conflictIds?.includes(id),
        ),
    );
    const reviewedPairs = new Set<string>();
    for (const movedEntry of [...changed, ...changedBlocks, ...newConflicts]) {
      const visit = planned.find((item) => item.id === movedEntry.id);
      if (!visit?.conflictIds?.length) continue;
      // A region and the visits it carries can hit the same commitment.
      // Review that commitment once, retaining any region-only conflicts.
      const conflictIds = new Set(
        visit.conflictIds.filter((id) => {
          const pair = JSON.stringify([id, visit.id].sort());
          if (reviewedPairs.has(pair) || (visit.kind === "block" && reviewed.has(id))) return false;
          reviewedPairs.add(pair);
          return true;
        }),
      );
      if (conflictIds.size) {
        if (visit.blockId === moved?.id) conflictIds.forEach((id) => reviewed.add(id));
        const commitments = planned
          .filter((item) => conflictIds.has(item.id))
          .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
        const decision = await new Promise<"adjust" | "keep" | "cancel">((resolve) =>
          setOverlap({ visit, commitments, resolve }),
        );
        if (decision === "adjust") adjust?.(visit);
        if (decision !== "keep") return false;
      }
    }
    return await settle(next, base, options);
  }
  async function changeTraveler(action: TravelerAction) {
    if (action.action === "dismiss") {
      try {
        await persist(trip, false, trip, { traveler: action });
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
            { traveler: action },
          )
        : await persist(trip, false, trip, { traveler: action });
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
    let occurrence: Item | undefined;
    if (item.date) {
      const previous = new Set(
        [...base.visits, ...base.dayIdeas, ...base.stays, ...base.blocks].map((row) => row.id),
      );
      occurrence = agendaItems(next).find((row) => row.id === item.id || !previous.has(row.id));
      if (tab !== "agenda" && item.category !== "activity" && item.category !== "food")
        occurrence = undefined;
    }
    const reveal = () => {
      open(null);
      if (occurrence) showOnAgenda(occurrence);
      else if (item.date) jump(item.date);
    };
    const saved = await commitEdit(next, base, undefined, editor?.initial.id, false, {
      editor,
      shown: editor && reveal,
      theirs: () => (editor ? panels.discard(editor) : open(null)),
    });
    if (!saved) return;
    if (editor) sentForm(editor);
    else reveal();
    if (occurrence)
      setResult(
        `${item.title} · ${formatDate(occurrence.date!)}${
          occurrence.time
            ? " · " + formatTime(occurrence.time)
            : item.category === "hotel"
              ? " · Overnight stay"
              : " · Anytime"
        }` +
          bookingNotice(occurrence) +
          attendanceNotice(occurrence),
      );
  };
  /** A saved form is no longer needed. Leave whatever was opened since alone. */
  const sentForm = (editor: VisitEditor) => panels.discard({ ...editor, saving: true });
  /** Tells what stayed as it was. Edits that were waiting for a failed one join its message. */
  function report(what: string, e: unknown, retry?: () => void) {
    const problem = failure(what, e, retry);
    setError((shown) =>
      shown && e instanceof EarlierEditError
        ? {
            text: shown.text + " " + problem.text,
            retry: () => {
              shown.retry?.();
              problem.retry?.();
            },
          }
        : problem,
    );
  }
  const move = async (id: string, day: string, time?: string, blockId?: string, origin?: "drag") => {
    const planned = entries.find((item) => item.id === id);
    const name = planned
      ? commitmentName(planned)
      : (trip.activities.find((a) => a.id === id)?.name ?? "this");
    let retry: (() => void) | undefined;
    try {
      const next = moveEntry(trip, id, day, time, blockId, undefined, travelerId);
      retry = () => void move(id, day, time, blockId, origin);
      const placed = agendaItems(next).find(
        (i) => i.id === id || (i.activityId === id && !entries.some((old) => old.id === i.id)),
      );
      const applied = await commitEdit(
        next,
        trip,
        (visit) => {
          const original = entries.find((item) => item.id === id);
          if (original?.kind === "block" || original?.departure) return edit(id);
          const fromIdea = original?.kind === "idea";
          show({
            kind: "item",
            initial: { ...visit, id },
            fresh: !fromIdea && !trip.visits.some((v) => v.id === id),
            base: trip,
          });
        },
        undefined,
        false,
        {
          background: true,
          shown: () => {
            if (placed?.kind === "idea" && !placed.blockId && !agenda.anytime)
              agenda.change({ anytime: true });
            if (origin !== "drag") jump(day, placed?.id);
          },
        },
      );
      if (applied && placed?.date)
        setResult(
          placed.title +
            " · " +
            formatDate(placed.date) +
            (placed.time ? " · " + formatTime(placed.time) : placed.kind === "idea" ? " · Anytime" : "") +
            bookingNotice(placed) +
            attendanceNotice(placed),
        );
    } catch (e) {
      report((planned ? "move " : "schedule ") + name, e, retry);
    }
  };
  const resize = async (id: string, endTime: string) => {
    const item = entries.find((i) => i.id === id);
    if (!item) return;
    let retry: (() => void) | undefined;
    try {
      const next = applyItem(trip, { ...item, endTime });
      retry = () => void resize(id, endTime);
      const saved = await commitEdit(
        next,
        trip,
        (visit) => show({ kind: "item", initial: visit, fresh: false, base: trip }),
        undefined,
        false,
        { background: true },
      );
      if (saved && item.unusualAttendance) setResult(item.title + attendanceNotice(item));
    } catch (e) {
      report("change " + commitmentName(item), e, retry);
    }
  };
  const resizePlans = async (id: string, endTime: string) => {
    let retry: (() => void) | undefined;
    try {
      const next = resizeSplit(trip, id, endTime);
      retry = () => void resizePlans(id, endTime);
      await commitEdit(next, trip, undefined, undefined, false, { background: true });
    } catch (e) {
      report("change the separate plans", e, retry);
    }
  };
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
    workspace.closeDrawer();
    if (tab === "agenda") setReveal(undefined);
  }
  const selected = panel?.kind === "details" ? edits.find(panel.id) : undefined;
  const [entriesInProgress, setEntriesInProgress] = useState<Record<string, ActivityActions["entry"]>>({});
  const entry = entriesInProgress[trip.id];
  const actions: ActivityActions = {
    group,
    entry,
    setEntry: (value) => setEntriesInProgress((prev) => ({ ...prev, [trip.id]: value })),
    edits,
    selected: selected?.id ?? panels.active?.initial.activityId,
    details: (id, visits = false) => panels.switchTo({ kind: "details", id, visits }),
    manage: () => panels.switchTo({ kind: "general" }),
    create: async (name, added) => {
      const next = applyItem(trip, { ...blankItem(null, null, "activity"), title: name });
      const id = next.activities.at(-1)!.id;
      try {
        await persist(next, false, trip, {
          background: true,
          shown: () => {
            panels.switchTo({
              kind: "details",
              id,
              visits: false,
              focus: tab === "agenda" ? "name" : undefined,
            });
            added(id);
          },
        });
      } catch (e) {
        edits.discard(id);
        throw e;
      }
    },
    schedule: (a) => {
      if (a.kind === "hotel") return openStay(workingDay, a.id);
      const values = edits.values(a);
      if (edits.draft(a.id)?.error) return actions.details(a.id);
      panels.visit({
        kind: "item",
        fresh: true,
        base: trip,
        travelerId,
        initial: {
          ...libraryItem(trip, a),
          id: newId(),
          date: workingDay,
          notes: "",
          title: values.title,
          suggestedDuration: Number(values.duration) || undefined,
          time: a.id.startsWith("reusable-activity-") ? "09:00" : null,
        },
      });
    },
  };
  const typePicker = !compact && (
    <select
      className="library-type"
      aria-label="Library type"
      value={workspace.section}
      onChange={(event) => {
        workspace.select(event.target.value as typeof workspace.section);
        // Each collection owns its filters and remounts with its saved search.
        requestAnimationFrame(() =>
          document.querySelector<HTMLSelectElement>("#planning-sidebar .library-type")?.focus(),
        );
      }}
    >
      <option value="all">All types</option>
      <option value="activity">Activities</option>
      <option value="hotel">Stays</option>
      <option value="transport">Transport</option>
    </select>
  );
  const shelf = (full = false, section: LibrarySection = "activity") =>
    section === "transport" ? (
      <Transport
        key={trip.id}
        typePicker={!full && typePicker}
        trip={trip}
        person={travelerId}
        searches={journeySearches}
        disabled={disabled}
        full={full}
        drawer={compact}
        profiles={profileSwitch}
        selected={panels.active?.initial.id}
        onOpen={openJourney}
        onExpand={() => {
          navigate("transport");
          document.getElementById("tab-transport")?.focus();
        }}
      />
    ) : (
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
        onAddStay={(id) => openStay(workingDay, id)}
        onOpenStay={(id, activityId) => {
          const existing = entries.find((item) => item.id === id);
          if (existing) openStay(existing.date!, undefined, { ...existing, activityId });
        }}
        onCompareHotels={(stayCandidates) => {
          const day =
            coverage(trip, travelerId).find((n) => n.status === "Needs accommodation")?.day ?? workingDay;
          panels.visit({
            kind: "item",
            base: trip,
            fresh: true,
            travelerId,
            dirty: true,
            initial: blankItem(day, null, "hotel"),
            stayCandidates,
          });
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
        onUseReusable={(id) => {
          const activity = reusableActivities(trip).find((a) => a.id === id);
          if (activity) actions.schedule(activity);
        }}
      />
    );
  const saving = writing || interest.writing;
  // Escape closes the details panel, keeping a draft like its close button does.
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        group.active ||
        document.querySelector("dialog[open], :popover-open")
      )
        return;
      document
        .querySelector<HTMLButtonElement>('.activity-panel:not([hidden]) [aria-label="Close panel"]:enabled')
        ?.click();
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [group.active]);
  const failed = edits.drafts.find((d) => d.error);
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
      const row =
        target.journeyId &&
        document.querySelector<HTMLButtonElement>(
          '.journeys.full [data-journey="' + CSS.escape(target.journeyId) + '"]',
        );
      (row || document.querySelector<HTMLButtonElement>(".journeys.full .library-new"))?.focus();
    }
    if (target === "resume") document.querySelector<HTMLButtonElement>(".resume-draft")?.focus();
    if (target === "visit")
      document
        .querySelector<HTMLElement>(".visit-panel:not([hidden]) form :is(input,textarea,select):enabled")
        ?.focus();
    // Wait for React to re-enable submit after a failed write.
    if (target === "retry" && document.activeElement === document.body)
      document.querySelector<HTMLButtonElement>(".visit-panel:not([hidden]) form > footer .primary")?.focus();
  }, [panels.active, busy, overlap]);
  const paused = panels.drafts.filter((d) => d !== panels.active);
  const otherDraft = paused.find((d) => d.initial.id === resumeId) ?? paused[0];
  function draftLabel(d: VisitEditor) {
    const { category, title, date } = d.initial;
    const kind = category === "hotel" ? "stay" : category === "transport" ? "transport" : "visit";
    const person = profiles.length > 1 && d.travelerId && labels.get(d.travelerId);
    return [kind, title, date && formatDate(date), person].filter(Boolean).join(" · ");
  }
  const sideOpen = !!panels.active || panel?.kind === "general" || (panel?.kind === "details" && !!selected);
  const unfinished =
    !!entry?.name &&
    !(
      tab === "activity" ||
      (tab === "agenda" &&
        workspace.open &&
        (workspace.section === "activity" || workspace.section === "all"))
    );
  function resume(draft: VisitEditor) {
    if (draft.initial.category === "transport") navigate("transport");
    else if (draft.initial.category === "hotel") navigate("hotel");
    else if (draft.fromAgenda || tab !== "activity") navigate("agenda");
    agenda.setReview(false);
    if (
      draft.travelerId &&
      draft.travelerId !== travelerId &&
      profiles.some((p) => p.id === draft.travelerId)
    )
      switchProfile(draft.travelerId);
    setResumeId("");
    draftFocus.current = "visit";
    panels.visit(draft);
  }
  const otherDrafts = otherDraft && (
    <div className="draft-notice paused-drafts">
      {paused.length === 1 ? (
        <span>Unsaved {draftLabel(otherDraft)}</span>
      ) : (
        <select
          aria-label="Unsaved drafts"
          value={otherDraft.initial.id}
          onChange={(e) => setResumeId(e.target.value)}
        >
          {paused.map((d) => (
            <option key={d.initial.id} value={d.initial.id}>
              Unsaved {draftLabel(d)}
            </option>
          ))}
        </select>
      )}
      {otherDraft.journeyError && <span role="alert">{otherDraft.journeyError}</span>}
      <button type="button" className="activity-link" onClick={() => resume(otherDraft)}>
        Resume
      </button>
    </div>
  );
  // With no panel open, unsaved work is one icon in the header. Nothing on the page moves.
  const resumable = sideOpen ? undefined : otherDraft;
  // Closing a panel returns keyboard focus to whatever opened it, unless the panel already chose a place.
  const beforePanel = useRef<HTMLElement | null>(null);
  const panelWasOpen = useRef(false);
  useEffect(() => {
    const remember = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest(".activity-panel, dialog, [popover]")) beforePanel.current = target;
    };
    document.addEventListener("focusin", remember);
    return () => document.removeEventListener("focusin", remember);
  }, []);
  useEffect(() => {
    if (sideOpen) {
      panelWasOpen.current = true;
      return;
    }
    if (!panelWasOpen.current || busy) return;
    panelWasOpen.current = false;
    // Two frames, so that a panel's own choice of focus wins.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (document.activeElement !== document.body) return;
        const before = beforePanel.current;
        const entry = before?.closest<HTMLElement>("[data-ag-entry]")?.dataset.agEntry;
        const target = before?.isConnected
          ? before
          : entry && document.querySelector<HTMLElement>(`[data-ag-entry="${CSS.escape(entry)}"] button`);
        (target || document.querySelector<HTMLElement>("[role=tab][aria-selected=true]"))?.focus({
          preventScroll: true,
        });
      }),
    );
  }, [sideOpen, busy]);
  const unsaved = !!(edits.drafts.length || panels.drafts.length || entry?.name);
  const unsavedAnywhere =
    writing ||
    !!group.review ||
    edits.hasPending ||
    panels.sessions.some((s) => s.dirty) ||
    Object.values(entriesInProgress).some((e) => e?.name);
  useEffect(() => {
    if (!unsavedAnywhere) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsavedAnywhere]);
  // Friends' changes wait while they could move or replace something in use.
  // Open visit, stay and journey forms are safe: each keeps the plan it started from.
  const quiet = useQuiet(!!incoming);
  const gone = !!incoming && !incoming.some((c) => c.trip.id === trip.id);
  const held =
    !!incoming &&
    (writing ||
      group.active ||
      editingColors ||
      !!warning ||
      !!overlap ||
      !!bookingReview ||
      !!attendanceReview ||
      edits.drafts.some((d) => !d.error) ||
      (!!overlay && ["item", "split", "trip-settings", "travelers"].includes(overlay.kind)) ||
      // A draft for a trip that is gone stays readable until it is discarded.
      (gone && unsaved));
  useEffect(() => {
    if (!incoming || held || !quiet()) return;
    if (gone) {
      const title = trip.title;
      edits.forget(trip.id);
      panels.forget(trip.id);
      open(null);
      if (incoming.length) {
        setActive(incoming[0].trip.id);
        setResult("“" + title + "” was deleted or is no longer shared with you");
      } else eraseOffline();
    } else {
      const added = incoming.find(
        (c) => c.role === "editor" && !cloud.some((old) => old.trip.id === c.trip.id),
      );
      if (added) setResult("“" + added.trip.title + "” is now in My trips");
    }
    store.apply(incoming);
  });
  // An untouched panel follows the plan it shows. Leave it alone once a field is in use.
  const shown = useRef(trip);
  useEffect(() => {
    // A form's own save ends with closing it.
    if (busy) return;
    const before = shown.current;
    shown.current = trip;
    const panel = panels.active;
    if (before === trip || before.id !== trip.id || !panel || panel.dirty || panel.fresh) return;
    const { id } = panel.initial;
    if (sameRecord(before, trip, id)) return;
    if (!hasRecord(trip, id)) return panels.discard(panel);
    if (document.activeElement?.closest(".activity-panel :is(input,textarea,select)")) return;
    const journey = trip.journeys.find((j) => j.id === id);
    if (journey) openJourney(journey);
    else edit(id);
  });
  const { loadedAt } = store;
  useEffect(() => keepOffline(account, cloudEntry), [account, cloudEntry, loadedAt]);
  const editing =
    group.review ||
    editingColors ||
    warning ||
    overlap ||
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
  const profileSwitch = (
    <div className="plan-switch">
      {profiles.length > 1 && (
        <label className="day-select">
          <select
            aria-label="Viewing itinerary"
            value={overview ? "" : travelerId}
            onChange={(e) => {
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
            {tab === "agenda" && (!compact || overview) && (
              <option value="" data-overview>
                Everyone · Overview
              </option>
            )}
            {!agenda.review && !group.active && (
              <option value="manage" data-manage>
                Manage travelers…
              </option>
            )}
          </select>
        </label>
      )}
      {(tab !== "agenda" || !agenda.review) && (
        <button
          type="button"
          className="icon"
          aria-label="Manage travelers"
          data-hint="Manage travelers"
          disabled={disabled || group.active}
          onClick={() => show({ kind: "travelers" })}
        >
          <Users size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
  const status = saving
    ? "Saving…"
    : recoveryFailed ||
        group.review?.error ||
        entry?.error ||
        failed ||
        panels.drafts.some((d) => d.failed) ||
        (overlay && failedEdit === overlay)
      ? "Not saved"
      : !online
        ? "Offline"
        : error
          ? "Check trip status"
          : interest.error
            ? "Check activity interest"
            : editing
              ? "Editing"
              : "Saved";

  function finishReview(ok: boolean) {
    if (!ok && bookingReview?.editorId)
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLButtonElement>(".visit-panel:not([hidden]) form > footer .primary")
          ?.focus(),
      );
    bookingReview?.resolve(ok);
    setBookingReview(undefined);
  }
  const bookingDecision = bookingReview && (
    <div className="form booking-decision">
      {bookingReview.stay && (
        <>
          <strong>{bookingReview.stay.name}</strong>
          {bookingReview.stay.reservations.map((r) => (
            <span key={r}>{r}</span>
          ))}
          <span>Current plan · {bookingReview.stay.current}</span>
          <span>New plan · {bookingReview.stay.proposed}</span>
        </>
      )}
      {bookingReview.changes.map((change, i) => (
        <BookingComparison key={i} change={change} />
      ))}
      <strong>Your booking won’t change.</strong>
      <footer>
        <button autoFocus onClick={() => finishReview(false)}>
          Cancel
        </button>
        <button className="primary" onClick={() => finishReview(true)}>
          Confirm move
        </button>
      </footer>
    </div>
  );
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
      {trip.categories
        .filter((category) => colors[category.id])
        .map(({ id, name }) => (
          <li key={id}>
            <i aria-hidden="true" style={{ background: colors[id] }} />
            {name}
          </li>
        ))}
    </ul>
  );

  const saveProblem = Boolean(
    !online ||
    error ||
    recoveryFailed ||
    group.review?.error ||
    entry?.error ||
    failed ||
    panels.drafts.some((d) => d.failed) ||
    interest.error ||
    (overlay && failedEdit === overlay),
  );
  const resumeLabel = !resumable
    ? "Unfinished activity"
    : paused.length > 1
      ? paused.length + " unsaved drafts"
      : "Unsaved " + draftLabel(resumable);
  const viewTools = (
    <div className="trip-view-tools">
      {/* These come and go, so they sit first and leave the other buttons in place. */}
      <span
        className="save-state"
        role="status"
        data-problem={saveProblem}
        data-offline={status === "Offline"}
        data-hint={status}
      >
        {saving ? <LoaderCircle size={16} /> : saveProblem ? <TriangleAlert size={16} /> : null}
        <span className="save-state-message">{status}</span>
      </span>
      {(resumable || (unfinished && !sideOpen)) && (
        <button
          type="button"
          className="icon resume-draft"
          aria-label="Resume"
          aria-description={resumeLabel}
          data-hint={resumeLabel}
          onClick={() => (resumable ? resume(resumable) : navigate("activity"))}
        >
          <FilePen size={16} aria-hidden="true" />
        </button>
      )}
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
        save={async (next, notice, base, shown) => {
          await persist(next, false, base, {
            recovery: true,
            background: true,
            shown: () => {
              shown();
              if (panels.active || (selected && !next.activities.some((a) => a.id === selected.id)))
                panels.switchTo();
            },
          });
          setResult(notice);
        }}
      />
      <div className="legend-trigger">
        <button
          className="legend-settings"
          aria-label="Legend"
          data-hint="Legend"
          onClick={() => show({ kind: "legend" })}
        >
          <PaletteIcon size={16} aria-hidden="true" />
        </button>
        {overlay?.kind !== "legend" && (
          <div className="legend-preview" aria-hidden="true">
            {categoryKey}
          </div>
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
      {(
        [
          ["agenda", "Itinerary", CalendarDays],
          ["activity", "Activities", MapPin],
          ["hotel", "Stays", BedDouble],
          ["transport", "Transport", TrainFront],
        ] as const
      ).map(([key, label, Icon]) => (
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
          {layout.navigation === "rail" && (
            <span className="wordmark" aria-hidden="true">
              ItinIt
            </span>
          )}
          <div className="trip-identity">
            <h1 aria-label={trip.title}>
              {compact ? (
                trip.title
              ) : (
                <button aria-label={`${trip.title} · My trips`} aria-haspopup="dialog" onClick={openTrips}>
                  <span>{trip.title}</span>
                  <ChevronDown size={14} aria-hidden="true" />
                </button>
              )}
            </h1>
            <p>
              {dates}
              <span> · {trip.destination}</span>
            </p>
          </div>
          {!compact && appearance.design !== "explorer" && appearance.illustration && (
            <TripArtwork design={appearance.design} destination={trip.destination} />
          )}
          {!compact && viewTools}
          <div className="trip-actions">
            {compact && (
              <button onClick={openTrips}>
                My trips <ChevronDown size={14} />
              </button>
            )}
            <button
              className="edit-trip"
              aria-label="Edit trip"
              data-hint="Edit trip"
              disabled={disabled}
              onClick={() => show({ kind: "trip-settings", base: trip })}
            >
              {compact ? "Edit trip" : <Pencil size={16} />}
            </button>
            {cloudEntry.role === "owner" && (
              <button
                className="share-trip"
                aria-label="Share trip"
                data-hint="Share trip"
                onClick={() => show({ kind: "share" })}
              >
                <Share2 size={16} aria-hidden="true" />
              </button>
            )}
            <button
              className="profile"
              aria-label="Account settings"
              data-hint="Account settings"
              onClick={() => show({ kind: "account" })}
            >
              <span className="initial">{account.name[0].toUpperCase()}</span>
            </button>
            <SettingsMenu
              appearance={appearance}
              onClose={() => agenda.setPanel(undefined)}
              page={tab === "agenda" ? viewSettingsPage(agenda, colors) : undefined}
            >
              {tab === "agenda" && <ViewSettings settings={agenda} />}
            </SettingsMenu>
          </div>
          {compact && sections}
          {compact && viewTools}
        </header>
        <Hints />
        <main className="workspace">
          <div className="workspace-messages">
            {cloudEntry.automatic && (
              <JoinedTrip
                entry={cloudEntry}
                busy={disabled}
                help={() => show({ kind: "travelers", helping: true })}
                dismiss={() =>
                  void persist(trip, false, trip, { traveler: { action: "dismiss" } }).catch((e) =>
                    setError({ text: message(e) }),
                  )
                }
              />
            )}
            {cloudEntry.access.prompt && deferred.has(deferKey) && (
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
            {gone && unsaved && (
              <div className="notice" role="alert">
                You no longer have access to this trip. Copy anything you need, then discard your unsaved
                changes.
              </div>
            )}
            <div role="status" aria-atomic="true">
              {result && (
                <p className="saved-feedback">
                  <Check size={16} aria-hidden="true" /> <span>{result}</span>
                </p>
              )}
            </div>
            {error && (
              <div className="notice" role="alert">
                {error.text}
                {error.retry && (
                  <button className="outline-new" disabled={busy} onClick={error.retry}>
                    Retry
                  </button>
                )}
                <button className="icon" aria-label="Dismiss" onClick={() => setError(null)}>
                  <X size={16} />
                </button>
              </div>
            )}
            {online && interest.error && !error && (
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
                {edits.find(failed.id) ? (
                  <button
                    className="outline-new"
                    onClick={() => {
                      navigate(edits.find(failed.id)?.kind === "hotel" ? "hotel" : "activity");
                      panels.switchTo({ kind: "details", id: failed.id, visits: false, focus: "error" });
                    }}
                  >
                    Review edits
                  </button>
                ) : (
                  <button onClick={() => edits.discard(failed.id)}>Discard draft</button>
                )}
              </div>
            )}
            {tab === "agenda" && agenda.failedSettings && (
              <div role="alert" className="notice">
                Your {agenda.failedSettings} changed for this session. This device couldn’t save it.
                <button className="outline-new" onClick={agenda.retry}>
                  Retry
                </button>
              </div>
            )}
          </div>
          <PausedDrafts.Provider value={otherDrafts}>
            <div className="activity-stage">
              {tab !== "agenda" && (
                <div
                  className="collection-view"
                  onClickCapture={(event) => {
                    if (tab !== "hotel") return;
                    const button = (event.target as Element).closest("button");
                    if (!button || button.closest(".stay-comparison")) return;
                    stayTrigger.current = {
                      button,
                      day: button.closest<HTMLElement>("[data-night]")?.dataset.night,
                      stay: button.closest<HTMLElement>("[data-stay]")?.dataset.stay,
                    };
                  }}
                >
                  {tab === "hotel" && (
                    <Accommodation
                      key={trip.id + "/" + travelerId}
                      onDeparture={() => {
                        navigate("agenda");
                        jump(trip.endDate);
                      }}
                      workingDay={workingDay}
                      trip={trip}
                      disabled={disabled}
                      person={travelerId}
                      profiles={profileSwitch}
                      selected={panels.active?.initial.id}
                      comparisonRef={setComparison}
                      onEdit={(id, dates) => {
                        const existing = entries.find((i) => i.id === id)!;
                        openStay(existing.date!, undefined, existing, dates);
                      }}
                      onAdd={openStay}
                    />
                  )}
                  {shelf(true, tab)}
                </div>
              )}
              <div className="itinerary" hidden={tab !== "agenda"}>
                <div className="agenda-tools">
                  <div className="board-heading">
                    <div className="agenda-nav">
                      {!agenda.review && (
                        <button
                          className="icon"
                          ref={sidebarToggle}
                          aria-label={workspace.open ? "Collapse sidebar" : "Show sidebar"}
                          data-hint={workspace.open ? "Collapse sidebar" : "Show sidebar"}
                          aria-expanded={workspace.open}
                          aria-controls="planning-sidebar"
                          onClick={() => {
                            group.cancel();
                            workspace.toggle();
                          }}
                        >
                          {workspace.open ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
                        </button>
                      )}
                      {agenda.now && !overview && (
                        <button
                          className="outline-new ag-today"
                          aria-label="Now"
                          data-hint="Now"
                          onClick={() => {
                            const day = agenda.now!.day;
                            workspace.closeDrawer();
                            focus(day);
                            setReveal({ day, now: true });
                          }}
                        >
                          <Clock3 size={16} />
                        </button>
                      )}
                    </div>
                    {tab === "agenda" && (
                      <SelectionBar selection={group} disabled={disabled || !!edits.drafts.length} />
                    )}
                    <div className="board-actions">
                      {overview && <span className="overview-label">Read only</span>}
                      {tab === "agenda" && profileSwitch}
                      {!agenda.review && <SelectButton selection={group} disabled={disabled} />}
                      {!agenda.review && (
                        <>
                          <button
                            type="button"
                            className="outline-new ag-extra"
                            aria-label="Add transport"
                            data-hint="Add transport"
                            disabled={disabled || group.active}
                            draggable={!disabled && !group.active && !agenda.list}
                            onDragStart={(event) => startDraftDrag(event, "transport")}
                            onClick={() => openJourney()}
                          >
                            <TrainFront size={16} aria-hidden="true" /> <span>Add transport</span>
                          </button>
                          <button
                            type="button"
                            className="outline-new ag-extra"
                            aria-label="Plan separately"
                            data-hint="Plan separately"
                            disabled={disabled || group.active}
                            draggable={!disabled && !group.active && !agenda.list}
                            onDragStart={(event) => startDraftDrag(event, "split")}
                            onClick={() => show({ kind: "split", base: trip })}
                          >
                            <Route size={16} aria-hidden="true" /> <span>Plan separately</span>
                          </button>
                        </>
                      )}
                      <AgendaControls settings={agenda} onReview={() => review(!agenda.review)} />
                    </div>
                  </div>
                </div>
                <div className="board-layout">
                  <aside
                    inert={group.active && tab === "agenda"}
                    id="planning-sidebar"
                    aria-label="Planning sidebar"
                    hidden={!workspace.open || agenda.review}
                    onKeyDown={(event) => {
                      if (
                        compact &&
                        event.key === "Escape" &&
                        !event.defaultPrevented &&
                        !event.currentTarget.querySelector(":popover-open")
                      ) {
                        workspace.toggle();
                        sidebarToggle.current?.focus();
                      }
                    }}
                  >
                    {compact && (
                      <div className="seg" role="group" aria-label="Sidebar collection">
                        {(
                          [
                            ["activity", "Activities"],
                            ["hotel", "Stays"],
                            ["transport", "Transport"],
                          ] as const
                        ).map(([section, label]) => (
                          <button
                            key={section}
                            aria-label={label + " in sidebar"}
                            aria-pressed={workspace.section === section}
                            onClick={() => workspace.select(section)}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                    {tab === "agenda" &&
                      workspace.open &&
                      shelf(false, workspace.section === "all" ? "activity" : workspace.section)}
                  </aside>
                  <div className="calendar-wrap">
                    <Agenda
                      key={trip.id}
                      workspaceAgenda
                      trip={trip}
                      selection={tab === "agenda" && !agenda.review ? group : undefined}
                      readOnly={agenda.review}
                      saving={busy}
                      settings={agenda}
                      now={overview ? undefined : agenda.now}
                      overview={overview}
                      cards={agenda.cards}
                      interest={interestByActivity}
                      onAnytime={() => agenda.change({ anytime: !agenda.anytime })}
                      onTransport={(day, time, from, to) => openJourney(undefined, day, time, { from, to })}
                      colors={colors}
                      travelerId={overview ? undefined : travelerId}
                      selfId={identity}
                      onAddDraft={(kind, day, time, journeyId) => {
                        if (kind === "split") show({ kind: "split", slot: { day, time }, base: trip });
                        else if (journeyId) {
                          const journey = journeysFor(trip, travelerId).find(
                            (j) => j.id === journeyId && j.legs.some((l) => l.pending),
                          );
                          if (journey) openJourney(journey, day, time);
                        } else openJourney(undefined, day, time);
                      }}
                      onEditSplit={(splitId) => show({ kind: "split", splitId, mode: "preview", base: trip })}
                      onResizeSplit={resizePlans}
                      focusDay={workspace.loaded ? workingDay : undefined}
                      editingDay={tab === "agenda" ? (panels.active?.initial.date ?? undefined) : undefined}
                      panelOpen={
                        !!panels.active ||
                        panel?.kind === "general" ||
                        (panel?.kind === "details" && !!selected)
                      }
                      reveal={tab === "agenda" ? reveal : undefined}
                      onVisibleDay={(day) => {
                        if (tab === "agenda" && day !== workingDay && days.includes(day)) focus(day);
                      }}
                      onEdit={edit}
                      onAdd={add}
                      onMove={move}
                      onResize={resize}
                    />
                  </div>
                </div>
              </div>
              {selected && panel?.kind === "details" && (
                <aside
                  className="activity-panel"
                  role={selected.kind === "hotel" ? "dialog" : undefined}
                  aria-label={selected.kind === "hotel" ? "Hotel details" : "Activity details"}
                  key={selected.id}
                >
                  <ActivityPanel
                    activity={selected}
                    actions={actions}
                    trip={trip}
                    busy={disabled}
                    entries={entries}
                    focusVisits={panel.visits}
                    focusField={panel.focus}
                    close={() => panels.switchTo()}
                    interest={renderInterest(selected.id)}
                    edit={(v) => edit(v.id)}
                    view={showOnAgenda}
                    remove={async () => {
                      await persist(deleteEntry(trip, selected.id));
                      edits.discard(selected.id);
                      panels.switchTo();
                    }}
                  />
                </aside>
              )}
              {panel?.kind === "general" && (
                <aside className="activity-panel" aria-label="Reusable activities">
                  <ManageGeneral
                    trip={trip}
                    actions={actions}
                    busy={disabled}
                    close={() => panels.switchTo()}
                  />
                </aside>
              )}
              {panels.sessions
                .map((editor) => {
                  const { initial, base } = editor;
                  const activity = initial.activityId ? edits.find(initial.activityId) : undefined;
                  const title =
                    editor.kind === "picker"
                      ? "Add to " +
                        formatDate(initial.date!, {
                          weekday: "long",
                          month: "short",
                          day: "numeric",
                        })
                      : editor.fresh
                        ? "Add to itinerary"
                        : "Edit visit";
                  const cancel = () => {
                    panels.discard(editor);
                    leave();
                  };
                  const leave = () => {
                    if (tab === "transport" && initial.category === "transport") {
                      draftFocus.current = { journeyId: initial.id };
                      return;
                    }
                    if (tab === "agenda" && initial.kind === "visit" && !editor.fresh) {
                      requestAnimationFrame(() => {
                        const card = document.querySelector<HTMLButtonElement>(
                          `.ag-board [data-ag-entry="${CSS.escape(initial.id)}"] .ag-event-title`,
                        );
                        (card ?? document.querySelector<HTMLElement>(".ag-scroll"))?.focus({
                          preventScroll: true,
                        });
                      });
                      return;
                    }
                    if (tab === "hotel" && initial.category === "hotel") {
                      const trigger = stayTrigger.current;
                      requestAnimationFrame(() => {
                        // Resizing around the editor can remount the clicked date.
                        const stay = trigger?.stay ? '[data-stay="' + CSS.escape(trigger.stay) + '"] ' : "";
                        const date =
                          trigger?.day &&
                          document.querySelector<HTMLButtonElement>(
                            stay + '[data-night="' + CSS.escape(trigger.day) + '"] button',
                          );
                        const button = date || trigger?.button;
                        if (button?.isConnected && !button.disabled) button.focus();
                        else
                          document
                            .querySelector<HTMLInputElement>(".hotel-library .search-input input")
                            ?.focus();
                      });
                      return;
                    }
                    if (activity)
                      requestAnimationFrame(() => {
                        const row = `[data-activity="${CSS.escape(activity.id)}"]`;
                        const target = editor.fresh
                          ? `${row} .library-schedule`
                          : `[data-occurrence="${CSS.escape(initial.id)}"] .idea-card`;
                        document
                          .querySelector<HTMLButtonElement>(`${row} .activity-title, ${target}`)
                          ?.focus();
                      });
                  };
                  const close = () => {
                    if (!editor.dirty) return cancel();
                    panels.switchTo();
                    setResumeId(initial.id);
                    draftFocus.current = "resume";
                  };
                  const save = async (draft: Item) => {
                    try {
                      await saveItem(draft, editor);
                    } catch (e) {
                      draftFocus.current = "retry";
                      panels.update(editor, { failed: true });
                      throw e;
                    }
                  };
                  if (initial.category === "transport")
                    return (
                      <section
                        key={base.id + "/" + initial.id + "/" + editor.serial}
                        role="dialog"
                        aria-modal="false"
                        aria-label={editor.fresh ? "Add transport" : "Edit transport"}
                        className="activity-panel journey-panel"
                        hidden={editor !== panels.active}
                      >
                        <JourneyEditor
                          editor={editor}
                          visible={editor === panels.active}
                          busy={disabled || !!editor.saving}
                          cancel={cancel}
                          close={close}
                          dirty={(journeyError) => {
                            if (!editor.dirty || editor.journeyError !== journeyError)
                              panels.update(editor, { journeyError });
                          }}
                          saveMode={async (mode, remove) => {
                            const changed = remove ? deleteEntry(base, mode.id) : saveMode(base, mode);
                            const saved = await persist(changed, false, base);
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
                              const journey = next.journeys.find(
                                (j) => j.id === initial.id || !base.journeys.some((b) => b.id === j.id),
                              );
                              const reveal = () => {
                                if (tab === "transport") draftFocus.current = { journeyId: journey?.id };
                                if (tab !== "agenda") return;
                                const visible =
                                  journey && journeysFor(next, travelerId).find((j) => j.id === journey.id);
                                const timed = visible?.legs.find((l) => !l.pending);
                                jump(timed ? transportLeg(next, timed).date : day, timed?.id ?? id);
                              };
                              if (
                                await commitEdit(next, base, undefined, undefined, true, {
                                  editor,
                                  shown: reveal,
                                  theirs: () => panels.discard(editor),
                                })
                              ) {
                                sentForm(editor);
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
                                setResult(
                                  [first ? "Saved " + route : "Transport removed", formatDate(day), who]
                                    .filter(Boolean)
                                    .join(" · "),
                                );
                              }
                            } catch (e) {
                              panels.update(editor, { failed: true });
                              throw e;
                            }
                          }}
                        />
                      </section>
                    );
                  if (initial.category === "hotel")
                    return (
                      <section
                        key={base.id + "/" + initial.id + "/" + editor.serial}
                        role="dialog"
                        aria-modal="false"
                        aria-label={editor.fresh ? "Add stay" : "Edit stay"}
                        className="activity-panel stay-panel"
                        hidden={editor !== panels.active}
                      >
                        <StayEditor
                          editor={editor}
                          visible={editor === panels.active}
                          comparison={comparison}
                          cancel={cancel}
                          close={close}
                          busy={disabled || !!editor.saving}
                          dirty={() => {
                            if (!editor.dirty) panels.update(editor, {});
                          }}
                          save={async (next, day) => {
                            try {
                              if (
                                await commitEdit(next, base, undefined, undefined, false, {
                                  editor,
                                  shown: () => jump(day),
                                  theirs: () => panels.discard(editor),
                                })
                              ) {
                                sentForm(editor);
                                setResult("Stay saved · " + formatDate(day));
                              }
                            } catch (e) {
                              panels.update(editor, { failed: true });
                              throw e;
                            }
                          }}
                          schedule={(day, time, kind, hotel) => {
                            const routine = reusableActivities(trip).find(
                              (a) => a.id === "reusable-activity-" + kind,
                            )!;
                            panels.visit({
                              kind: "item",
                              fresh: true,
                              base: trip,
                              travelerId,
                              initial: {
                                ...libraryItem(trip, routine),
                                id: newId(),
                                date: day,
                                time,
                                notes: hotel,
                              },
                            });
                          }}
                        />
                      </section>
                    );
                  return (
                    <section
                      key={base.id + "/" + initial.id + "/" + editor.serial}
                      role="dialog"
                      aria-modal="false"
                      aria-label={title}
                      hidden={editor !== panels.active}
                      className="activity-panel visit-panel"
                      onChangeCapture={() => {
                        if (!editor.dirty) panels.update(editor, {});
                      }}
                      onClickCapture={(e) => {
                        if (
                          !editor.dirty &&
                          (e.target as Element).closest(
                            ".seg button, .activity-suggestions button, .extra button, .form > div > .outline-new",
                          )
                        )
                          panels.update(editor, {});
                      }}
                    >
                      {editor.kind === "picker" ? (
                        <>
                          <PanelHeader title={title} close={close} dirty={editor.dirty} disabled={busy} />
                          <ActivityPicker
                            trip={base}
                            initial={initial}
                            busy={disabled || !!editor.saving}
                            onCancel={cancel}
                            onSave={save}
                            onDetails={(item) => panels.update(editor, { kind: "item", initial: item })}
                          />
                        </>
                      ) : (
                        <ItemForm
                          initial={initial}
                          trip={base}
                          isNew={editor.fresh}
                          travelerId={editor.travelerId ?? travelerId}
                          onTransport={(day, time, started) => {
                            if (!started) panels.discard(editor);
                            openJourney(undefined, day, time);
                          }}
                          onStay={(day, name) => {
                            panels.discard(editor);
                            openStay(day, undefined, undefined, undefined, name);
                          }}
                          onSeparate={(mode) => {
                            const visit = base.visits.find((v) => v.id === initial.id);
                            const split = visit && base.splits.find((s) => timeOverlaps(s.time, visit.time));
                            show({ kind: "split", base, fromVisit: initial.id, mode, splitId: split?.id });
                          }}
                          dirty={editor.dirty}
                          panel={{
                            close,
                            title: activity?.name,
                            review: bookingReview?.editorId === initial.id ? bookingDecision : undefined,
                            details:
                              activity && trip.activities.some((a) => a.id === activity.id)
                                ? () => actions.details(activity.id)
                                : undefined,
                          }}
                          busy={disabled || !!editor.saving}
                          workingDay={workingDay}
                          onCancel={cancel}
                          renderInterest={renderInterest}
                          onSave={save}
                          onDelete={async () => {
                            if (
                              await settle(deleteEntry(base, initial.id), base, {
                                editor,
                                shown: leave,
                                theirs: () => panels.discard(editor),
                              })
                            )
                              sentForm(editor);
                          }}
                        />
                      )}
                    </section>
                  );
                })
                .map((section, i) => (
                  <PausedDrafts.Provider
                    key={section.key}
                    value={panels.sessions[i] === panels.active ? otherDrafts : null}
                  >
                    {section}
                  </PausedDrafts.Provider>
                ))}
            </div>
          </PausedDrafts.Provider>
        </main>
      </div>
      {group.review && (
        <GroupEdits
          selection={group}
          busy={busy}
          onSave={async (next, base, label, reviewed) => {
            await persist(next, false, base, { label, reviewed });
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
            if (
              await settle(deleteEntry(overlay.base, overlay.initial.id), overlay.base, {
                theirs: () => open(null),
              })
            )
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
          refresh={async () => store.apply(await store.reload())}
          busy={writing}
          accountName={account.name}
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
          initial={overlay.base.splits.find((s) => s.id === overlay.splitId)}
          day={overlay.slot?.day ?? workingDay}
          startTime={overlay.slot?.time}
          busy={busy}
          viewer={!overlay.mode || overlay.mode === "new" ? planningFor : viewer}
          selfId={identity}
          fromVisit={overlay.fromVisit}
          onSwitch={switchProfile}
          mode={overlay.mode}
          onSave={async (next, notice) => {
            if (
              !(await commitEdit(next, overlay.base, undefined, undefined, false, {
                theirs: () => open(null),
              }))
            )
              return;
            if (overlay.fromVisit && panels.active) panels.discard(panels.active);
            else panels.switchTo();
            open(null);
            setTab("agenda");
            const split = next.splits.find(
              (s) => s.id === overlay.splitId || !overlay.base.splits.some((old) => old.id === s.id),
            );
            if (
              split &&
              !overlay.base.splits.some(
                (s) => s.id === split.id && split.time.start.instant === s.time.start.instant,
              )
            )
              jump(clockFields(split.time).date, split.id);
            setResult(notice);
          }}
        />
      )}
      {attendanceReview && (
        <Dialog
          title="Review confirmed bookings"
          onClose={() => {
            attendanceReview.resolve(false);
            setAttendanceReview(undefined);
          }}
        >
          <div className="form">
            <p>Your booking won’t change. Check the group size with the venue.</p>
            <ul>
              {attendanceReview.bookings.map((text, i) => (
                <li key={i}>{text}</li>
              ))}
            </ul>
            <footer>
              <button
                onClick={() => {
                  attendanceReview.resolve(false);
                  setAttendanceReview(undefined);
                }}
              >
                Cancel
              </button>
              <button
                className="primary"
                onClick={() => {
                  attendanceReview.resolve(true);
                  setAttendanceReview(undefined);
                }}
              >
                Confirm attendance
              </button>
            </footer>
          </div>
        </Dialog>
      )}
      {overlay?.kind === "account" && (
        <AccountSettings
          account={account}
          close={() => open(null)}
          saved={(updated, conflict) => {
            setAccount(updated);
            setCloud((rows = []) =>
              rows.map((row) => ({
                ...row,
                labels: row.labels.map((l) =>
                  l.id === row.access.selfId
                    ? { ...l, name: updated.name, initial: Array.from(updated.last)[0]?.toUpperCase() ?? "" }
                    : l,
                ),
                members: row.members?.map((m) => (m.id === updated.id ? { ...m, name: updated.name } : m)),
              })),
            );
            if (!conflict) {
              open(null);
              setResult("Account name saved");
            }
          }}
        />
      )}
      {overlay?.kind === "remove" && (
        <RemoveTrip
          entry={cloudEntry}
          account={account}
          close={() => open(null)}
          removed={(id) => {
            const rest = cloud.filter((c) => c.trip.id !== id);
            store.wrote();
            panels.forget(id);
            if (rest.length) setActive(rest[0].trip.id);
            open(null);
            setCloud(rest);
            if (!rest.length) eraseOffline();
          }}
        />
      )}
      {overlay &&
        overlay.kind !== "account" &&
        overlay.kind !== "remove" &&
        overlay.kind !== "item" &&
        overlay.kind !== "split" &&
        overlay.kind !== "travelers" && (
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
                      : "Legend"
            }
            headerActions={
              overlay.kind === "legend" && (
                <button className="outline-new" onClick={() => editColors(true)}>
                  <PaletteIcon size={16} aria-hidden="true" /> Category colors
                </button>
              )
            }
            onClose={() => {
              if (!busy) open(null);
            }}
          >
            {overlay.kind === "legend" && <div className="form">{categoryKey}</div>}
            {(overlay.kind === "new" || overlay.kind === "trip-settings") && (
              <TripForm
                initial={overlay.kind === "trip-settings" ? overlay.base : undefined}
                busy={busy}
                extra={
                  overlay.kind === "trip-settings" && (
                    <button
                      type="button"
                      className="danger footer-leading"
                      disabled={busy}
                      onClick={() => open({ kind: "remove" })}
                    >
                      {cloudEntry.role === "owner" ? "Delete trip" : "Leave trip"}
                    </button>
                  )
                }
                onSave={async (t) => {
                  if (overlay.kind === "trip-settings") {
                    if (!(await settle(t, overlay.base, { theirs: () => open(null) }))) return;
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
                {cloud.map(({ trip: t }) => (
                  <button
                    key={t.id}
                    className="trip-row"
                    onClick={() => {
                      setActive(t.id);
                      open(null);
                    }}
                  >
                    <span className="shelf-symbol">
                      <Luggage size={16} />
                    </span>
                    <span>
                      <strong>{t.title}</strong>
                      <small>
                        {dateRange({ checkIn: t.startDate, checkOut: t.endDate })} · {t.destination}
                      </small>
                    </span>
                    {trip.id === t.id && <Check size={16} />}
                  </button>
                ))}
                <button className="primary" disabled={disabled} onClick={() => open({ kind: "new" })}>
                  <Plus size={16} />
                  Create trip
                </button>
              </div>
            )}
            {overlay.kind === "share" && (
              <Sharing
                key={trip.id}
                entry={cloudEntry}
                onRevoke={async () => store.apply(await store.reload())}
              />
            )}
          </Dialog>
        )}
      {bookingReview && !bookingReview.editorId && (
        <Dialog
          title={bookingReview.stay ? "Change a booked stay?" : "Move a booked visit?"}
          onClose={() => finishReview(false)}
        >
          {bookingDecision}
        </Dialog>
      )}
      {clash && (
        <Dialog title="Someone else changed this too" onClose={() => clash.resolve()}>
          <div className="form">
            {clash.theirs.length > 0 && (
              <>
                <strong>Their version</strong>
                <ul>
                  {clash.theirs.map((row, i) => (
                    <li key={i}>{row}</li>
                  ))}
                </ul>
              </>
            )}
            <footer>
              <button type="button" onClick={() => clash.resolve("theirs")}>
                Use theirs
              </button>
              <button type="button" className="primary" onClick={() => clash.resolve("mine")}>
                Keep mine
              </button>
            </footer>
          </div>
        </Dialog>
      )}
      {overlap && (
        <Dialog
          title={commitmentName(overlap.visit) + " overlaps"}
          onClose={() => {
            overlap.resolve("cancel");
            setOverlap(null);
          }}
        >
          <div className="form">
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
          title="Move outing?"
          onClose={() => {
            warning.resolve(false);
            setWarning(null);
          }}
        >
          <div className="form">
            <p>
              Moves {warning.count} {warning.count === 1 ? "visit" : "visits"} with it
              {warning.booked > 0 && ". " + warning.booked + " booked: check the time with the venue"}.
            </p>
            {warning.changes.map((change, i) => (
              <BookingComparison key={i} change={change} />
            ))}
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
                    if (skipWarning) await setWarningPreference();
                    warning.resolve(true);
                  } catch (e) {
                    setError({ text: message(e) });
                    warning.resolve(false);
                  } finally {
                    setWarning(null);
                  }
                }}
              >
                Move outing
              </button>
            </footer>
          </div>
        </Dialog>
      )}
    </ItineraryNames.Provider>
  );
}
