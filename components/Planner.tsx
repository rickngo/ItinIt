"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Moon,
  Sun,
  PanelLeftClose,
  PanelLeftOpen,
  CircleUserRound,
  Pencil,
  ChevronDown,
  Plus,
  Share2,
  TrainFront,
  Compass,
  Check,
  Cloud,
  Laptop,
  ArrowUpRight,
  GalleryVerticalEnd,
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
import ActivityPicker from "./ActivityPicker";
import SplitEditor from "./SplitEditor";
import Agenda from "./Agenda";
import { useAppearance, useWorkspace } from "./useWorkspace";
import { startDraftDrag } from "./agendaDrag";
import { ColorEditor, defaults, type Palette } from "./CategoryColors";
import Library, { type LibrarySection, type LibraryMemory } from "./Library";
import { Accommodation, Transport } from "./TripLogistics";
import {
  applyItem,
  deleteEntry,
  moveEntry,
  mergeEdit,
  resizeSplit,
} from "@/lib/planning";
import { Dialog, ItemForm, TripForm, blankItem, categoryNames } from "./Forms";
import { sampleTrip } from "@/lib/seed";
import {
  readTrips,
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
  collections,
  clockFields,
  validateTrip,
  type Trip,
  type Item,
  type Category,
} from "@/lib/model";
import {
  cloudConfigured,
  getAccount,
  signInGoogle,
  signOut,
  loadCloudTrips,
  saveCloudTrip,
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
  | { kind: "picker"; initial: Item; fresh: true; base: Trip }
  | {
      kind: "split";
      splitId?: string;
      mode?: "move";
      slot?: { day: string; time: string };
      base: Trip;
    }
  | { kind: "item"; initial: Item; fresh: boolean; base: Trip }
  | { kind: "trip-settings"; base: Trip }
  | { kind: "new" | "trips" | "share" | "account" | "legend" };
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong. Please try again.";

function commitmentTime(item: Item) {
  if (!item.date || !item.time || !item.endTime) return null;
  const startDay = addDays(item.date, Math.floor(timeMinutes(item.time) / 1440));
  const endDay = addDays(item.date, Math.floor(timeMinutes(item.endTime) / 1440));
  const endDate = startDay === endDay ? "" : formatDate(endDay) + " · ";
  return `${formatDate(startDay)} · ${formatTime(item.time)} – ${endDate}${formatTime(item.endTime)}`;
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
  const workspace = useWorkspace("itinit.workspace." + (account?.id ?? "local") + "." + trip.id);
  const { day: focusDay, focus } = workspace;
  const workingDay =
    focusDay >= trip.startDate && focusDay <= trip.endDate
      ? focusDay
      : trip.startDate;
  const [reveal, setReveal] = useState<{ day: string; entry?: string; region?: string }>();
  const [failedEdit, setFailedEdit] = useState<Overlay | null>(null);
  const [savedNotice, setSavedNotice] = useState("");
  const [libraryMemory] = useState(() => new Map<string, LibraryMemory>());
  function jump(day: string, entry?: string, region?: string) {
    workspace.closeDrawer();
    focus(day);
    setReveal({ day, entry, region });
  }
  function showOnAgenda(item: Item) {
    if (!item.date) return;
    setTab("agenda");
    if (travelerId && item.pathId && !trip.splits.some(split =>
      split.paths.some(path => path.id === item.pathId && path.travelerIds.includes(travelerId)))) {
      setView({key: viewKey, id: ""});
    }
    jump(item.date, item.id, item.kind === "idea" ? item.blockId || undefined : undefined);
    open(null);
  }
  const viewKey =
    "itinit.traveler-view." + (account?.id ?? "local") + "." + trip.id;
  const [view, setView] = useState<{ key: string; id: string } | null>(null);
  useEffect(() => {
    try {
      setView({ key: viewKey, id: localStorage.getItem(viewKey) ?? "" });
    } catch {
      setView(null);
    }
  }, [viewKey]);
  const travelerId =
    view?.key === viewKey && trip.travelers.some((t) => t.id === view.id)
      ? view.id
      : "";
  const entries = useMemo(() => agendaItems(trip), [trip]);
  const interest = useActivityInterest(
    trip.id,
    cloudEntry ? account?.id : undefined,
    ready,
  );
  const interestViewerName = cloudEntry ? account?.name || "You" : "You";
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
  const colors = palette?.key === colorKey ? palette.colors : {};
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
    resolve: (yes: boolean) => void;
  } | null>(null);
  const [skipWarning, setSkipWarning] = useState(false);
  const [overlap, setOverlap] = useState<{
    visit: Item;
    commitments: Item[];
    resolve: (decision: "adjust" | "keep" | "cancel") => void;
  } | null>(null);
  const prefKey = "itinit.region-warning." + (account?.id || "local");
  useEffect(() => {
    let active = true;
    try {
      const stored = readTrips() || [sampleTrip];
      setLocal(stored);
      const prev = localStorage.getItem("itinit.active");
      select(prev || stored[0]?.id || sampleTrip.id);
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
            if (active) setCloud(entries);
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
  const setActive = (id: string) => {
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
  ) {
    if (!ready || lock.current)
      throw Error("Please wait for the current change to finish.");
    lock.current = true;
    setBusy(true);
    setFailedEdit(null);
    setSavedNotice("");
    setError("");
    try {
      if (forceCloud || (!create && cloudEntry) || (create && account)) {
        const saved = await saveCloudTrip(
          next,
          create ? null : (cloudEntry?.revision ?? null),
          create ? undefined : base,
        );
        setCloud((prev) => [
          saved,
          ...prev.filter((c) => c.trip.id !== next.id),
        ]);
      } else {
        if (localBlocked)
          throw Error(
            "Browser storage is unavailable. Open the planner with storage enabled.",
          );
        const saveLocal = () => {
          const stored = readTrips() || local;
          const latest = stored.find((t) => t.id === next.id);
          if (!create && !latest) throw Error("Trip is missing.");
          const merged = latest ? mergeEdit(base, next, latest) : next;
          const updated = [...stored.filter((t) => t.id !== next.id), merged];
          writeTrips(updated);
          setLocal(updated);
        };
        if (navigator.locks)
          await navigator.locks.request("itinit-workspace", saveLocal);
        else saveLocal();
      }
    } catch (e) {
      setFailedEdit(overlay);
      if (e instanceof CloudConflictError) setCloud(await loadCloudTrips());
      else if (!cloudEntry) {
        const stored = readTrips();
        if (stored) setLocal(stored);
      }
      throw e;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const show = (m: Overlay) => {
    setError("");
    open(m);
  };
  const edit = (id: string) => {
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
  ) {
    validateTrip(next);
    const addedVisit = next.visits.find(
      (visit) => !base.visits.some((original) => original.id === visit.id),
    );
    if (addedVisit) {
      const planned = agendaItems(next);
      const visit = planned.find((item) => item.id === addedVisit.id);
      if (visit?.conflictIds?.length) {
        const conflictIds = new Set(visit.conflictIds);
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
    const moved = base.blocks.find((b) => {
      const after = next.blocks.find((i) => i.id === b.id);
      return after && after.time.start.instant !== b.time.start.instant;
    });
    if (moved) {
      const children = base.visits.filter((v) => v.regionBlockId === moved.id);
      const skip = account
        ? await getWarningPreference()
        : localStorage.getItem(prefKey) === "skip";
      if (children.length && !skip) {
        setSkipWarning(false);
        const ok = await new Promise<boolean>((resolve) =>
          setWarning({
            count: children.length,
            booked: children.filter((v) => v.bookings.length).length,
            resolve,
          }),
        );
        if (!ok) return false;
      }
    }
    await persist(next, false, false, base);
    return true;
  }
  const saveItem = async (item: Item) => {
    const base =
      overlay?.kind === "item" || overlay?.kind === "picker"
        ? overlay.base
        : trip;
    const next = applyItem(base, item);
    if (!(await commitEdit(next, base))) return;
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
          }`,
        );
      } else jump(item.date);
    }
  };
  const move = async (
    id: string,
    day: string,
    time?: string,
    blockId?: string,
    pathId?: string,
  ) => {
    try {
      const applied = await commitEdit(
        moveEntry(trip, id, day, time, blockId, pathId),
        trip,
        (visit) => {
          const fromIdea = trip.dayIdeas.some((idea) => idea.id === id);
          show({
            kind: "item",
            initial: { ...visit, id },
            fresh: !fromIdea,
            base: trip,
          });
        },
      );
      if (applied) jump(day);
    } catch (e) {
      setError(message(e));
    }
  };
  const disabled = !ready || busy;
  const toggleInterest = (id: string) => {
    void interest.toggle(
      id,
      cloudEntry?.needsRecordUpgrade ? () => persist(trip) : undefined,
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
          viewerName={interestViewerName}
          disabled={disabled || interest.disabled}
          onToggle={() => toggleInterest(activityId)}
        />
        {interest.error && <span role="alert">{interest.error}</span>}
      </div>
    );
  }
  const days = tripDays(trip);
  const workingDayLabel = formatDate(workingDay, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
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
    setTab(next);
    setSavedNotice("");
    workspace.closeDrawer();
    if (tab === "agenda") setReveal(undefined);
  }
  const shelf = (full = false, section: LibrarySection = "activity") => (
    <Library
      key={trip.id + section}
      section={section}
      onExpand={() => {
        navigate(section);
        document.getElementById("tab-" + section)?.focus();
      }}
      entries={entries}
      onAddStay={() => add(workingDay, undefined, "hotel")}
      memory={libraryMemory}
      trip={trip}
      full={full}
      disabled={disabled}
      colors={colors}
      interestByActivity={interestByActivity}
      viewer={interest.viewer}
      viewerName={interestViewerName}
      onToggleInterest={toggleInterest}
      interestDisabled={disabled || interest.disabled}
      onAdd={(kind) => add(null, undefined, kind)}
      onEdit={edit}
      onUseTransportPreset={(title, subcategory, activityId) => show({
        kind: "item",
        initial: {
          ...blankItem(workingDay, "09:00", "transport"),
          activityId,
          title,
          subcategory,
        },
        fresh: true,
        base: trip,
      })}
      onUseReusable={(id) => {
        const activity = reusableActivities(trip).find(
          (entry) => entry.id === id,
        );
        if (!activity) return;
        show({
          kind: "item",
          initial: {
            ...libraryItem(trip, activity),
            id: newId(),
            date: workingDay,
            time: "09:00",
          },
          fresh: true,
          base: trip,
        });
      }}
    />
  );
  const saving = busy || interest.writing;
  const unavailable = localBlocked && !cloudEntry;
  const editing = editingColors || warning || overlap ||
    (overlay && ["new", "item", "picker", "split", "trip-settings"].includes(overlay.kind));
  const status = !ready ? "Loading…"
    : saving ? "Saving…"
    : unavailable ? "Storage unavailable"
    : overlay && failedEdit === overlay ? "Not saved"
    : error ? "Check trip status"
    : interest.error ? "Check activity interest"
    : editing ? "Editing"
    : cloudEntry ? "Saved to cloud"
    : "Saved on this device";

  const categoryKey = (
    <ul className="legend-categories" aria-label="Category key">
      {Object.entries(categoryNames).map(([id, name]) => (
        <li key={id}>
          <i aria-hidden="true" style={{ background: colors[id] || defaults[id as Category] }} />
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

  return (
    <>
      <div className="planner">
        <header className="topbar">
          <a className="wordmark" href="/" aria-label="ItinIt home">
            <span className="brand-icon"><Compass size={19} /></span>
            ItinIt
          </a>
          <div className="trip-identity">
            <h1 title={trip.title}>{trip.title}</h1>
            <p>{dateLabel} · {days.length} {days.length === 1 ? "day" : "days"} · {trip.destination}</p>
          </div>
          <div className="trip-actions">
            <button onClick={() => show({ kind: "trips" })}>
              <GalleryVerticalEnd size={15} /> My trips <ChevronDown size={13} />
            </button>
            <button disabled={disabled} onClick={() => show({ kind: "trip-settings", base: trip })}>
              <Pencil size={14} /> Edit trip
            </button>
            <button onClick={() => show({ kind: "share" })}>
              <Share2 size={15} /> Share trip
            </button>
            <button className="profile" aria-label="Account settings"
              title={account?.email || "Local workspace · Account settings"}
              onClick={() => show({ kind: "account" })}>
              {account ? (account.email || "T")[0].toUpperCase() : <CircleUserRound size={18} />}
            </button>
            <button aria-label={appearance.dark ? "Switch to light mode" : "Switch to dark mode"}
              title="Switch appearance" onClick={appearance.toggle}>
              {appearance.dark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>
        <main className="workspace">
          <div className="viewbar">
            <nav className="tabs" aria-label="Trip sections">
              {(
                [
                  ["agenda", "Itinerary"],
                  ["activity", "Activities"],
                  ["hotel", "Accommodation"],
                  ["transport", "Transport"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  id={"tab-" + key}
                  aria-current={tab === key ? "page" : undefined}
                  onClick={() => navigate(key)}
                >
                  {label}
                </button>
              ))}
            </nav>
            <div className="trip-view-tools">
              <span className="save-state" role="status"
                data-problem={Boolean(unavailable || error || interest.error || (overlay && failedEdit === overlay))}>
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
          </div>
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
          {tab !== "agenda" && (
            <div className="collection-view">
              {tab === "hotel" && (
                <Accommodation
                  workingDay={workingDay}
                  trip={trip}
                  disabled={disabled}
                  onEdit={edit}
                  onAdd={(day) => add(day, undefined, "hotel")}
                />
              )}
              {tab === "transport" && (
                <Transport
                  entries={entries}
                  disabled={disabled}
                  onEdit={edit}
                  onAdd={() => add(workingDay, "09:00", "transport")}
                />
              )}
              {shelf(true, tab)}
            </div>
          )}
          <div className="itinerary" hidden={tab !== "agenda"}>
            <div className="board-heading">
              <div className="agenda-nav">
                <button className="icon" ref={sidebarToggle}
                  aria-label={workspace.open ? "Collapse sidebar" : "Show sidebar"}
                  title={workspace.open ? "Collapse sidebar" : "Show sidebar"}
                  aria-expanded={workspace.open} aria-controls="planning-sidebar"
                  onClick={workspace.toggle}>
                  {workspace.open ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
                </button>
                <div className="day-pager" ref={setPager} />
                <h2 aria-label={`Trip agenda · ${workingDayLabel}`}>{workingDayLabel}</h2>
                <span className="zone">
                  <Globe2 size={13} />
                  {entries.some((entry) => entry.landing)
                    ? "Local time changes at each landing"
                    : trip.timeZone.replaceAll("_", " ") + " local time"}
                </span>
              </div>
              <div className="board-actions">
                {trip.travelers.length > 0 && (
                  <label className="day-select">
                    <select
                      aria-label="Itinerary view"
                      value={travelerId}
                      onChange={(event) => {
                        const id = event.target.value;
                        setView({ key: viewKey, id });
                        try {
                          localStorage.setItem(viewKey, id);
                        } catch {}
                      }}
                    >
                      <option value="">Whole group</option>
                      {trip.travelers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button
                  type="button"
                  className="outline-new"
                  disabled={disabled}
                  draggable={!disabled}
                  title="Click or drag onto the agenda"
                  onDragStart={(event) => startDraftDrag(event, "transport")}
                  onClick={() => add(workingDay, "09:00", "transport")}
                >
                  <TrainFront size={16} aria-hidden="true" /> Add transport
                </button>
                <button
                  type="button"
                  className="outline-new"
                  disabled={disabled}
                  draggable={!disabled}
                  title="Click or drag onto the agenda"
                  onDragStart={(event) => startDraftDrag(event, "split")}
                  onClick={() => show({ kind: "split", base: trip })}
                >
                  <Route size={16} aria-hidden="true" /> Split group
                </button>
              </div>
            </div>
            {savedNotice && (
              <p className="saved-feedback" role="status">
                <Check size={15} /> {savedNotice}
              </p>
            )}
            <div className="board-layout">
              <aside id="planning-sidebar" aria-label="Planning sidebar" hidden={!workspace.open}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && !event.defaultPrevented) {
                    workspace.toggle();
                    sidebarToggle.current?.focus();
                  }
                }}>
                <div className="seg" role="group" aria-label="Sidebar collection">
                  {([["activity", "Activities"], ["hotel", "Stays"], ["transport", "Transport"]] as const)
                    .map(([section, label]) => (
                      <button key={section} aria-label={label + " in sidebar"}
                        aria-pressed={workspace.section === section}
                        onClick={() => workspace.select(section)}>{label}</button>
                    ))}
                </div>
                {tab === "agenda" && workspace.open && shelf(false, workspace.section)}
              </aside>
              <div className="calendar-wrap">
                <Agenda
                  key={trip.id}
                  pager={pager}
                  trip={trip}
                  readOnly={disabled}
                  colors={colors}
                  travelerId={travelerId || undefined}
                  onAddDraft={(kind, day, time) => {
                    if (kind === "split")
                      show({ kind: "split", slot: { day, time }, base: trip });
                    else add(day, time, "transport");
                  }}
                  onEditSplit={(splitId, mode) =>
                    show({ kind: "split", splitId, mode, base: trip })
                  }
                  onResizeSplit={async (id, endTime) => {
                    try {
                      await commitEdit(resizeSplit(trip, id, endTime), trip);
                    } catch (e) {
                      setError(message(e));
                    }
                  }}
                  onAddPathVisit={(date, time, pathId) => {
                    const split = trip.splits.find((s) =>
                      s.paths.some((p) => p.id === pathId),
                    );
                    if (!split) return;
                    const initial = blankItem(date, time, "activity");
                    const { endTime } = clockFields(split.time);
                    if (initial.endTime && initial.endTime > endTime)
                      initial.endTime = endTime;
                    show({
                      kind: "item",
                      initial: { ...initial, pathId },
                      base: trip,
                      fresh: true,
                    });
                  }}
                  focusDay={workspace.loaded ? workingDay : undefined}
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
                      if (item)
                        await commitEdit(
                          applyItem(trip, { ...item, endTime }),
                          trip,
                        );
                    } catch (e) {
                      setError(message(e));
                    }
                  }}
                />
              </div>
            </div>
          </div>
        </main>
      </div>
      {editingColors && (
        <ColorEditor
          trip={trip}
          colors={colors}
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
      {overlay?.kind === "split" && (
        <SplitEditor
          onCancel={() => open(null)}
          trip={overlay.base}
          initial={overlay.base.splits.find(
            (s) => s.id === overlay.splitId,
          )}
          day={overlay.slot?.day ?? workingDay}
          startTime={overlay.slot?.time}
          busy={busy}
          mode={overlay.mode}
          onSave={async (next) => {
            if (!(await commitEdit(next, overlay.base))) return;
            open(null);
            const previous = overlay.base.splits.find(
              (s) => s.id === overlay.splitId,
            );
            const split = previous
              ? next.splits.find((s) => s.id === previous.id)
              : next.splits.find(
                  (s) => !overlay.base.splits.some((old) => old.id === s.id),
                );
            if (split && split.time.start.instant !== previous?.time.start.instant) {
              const { date, time } = clockFields(split.time);
              jump(date, split.id);
              if (overlay.mode === "move") {
                setSavedNotice(
                  `${split.title} · ${formatDate(date)} · ${formatTime(time)}`,
                );
              }
            }
          }}
          onDelete={
            overlay.splitId
              ? async () => {
                  if (
                    await commitEdit(
                      {
                        ...overlay.base,
                        splits: overlay.base.splits.filter(
                          (s) => s.id !== overlay.splitId,
                        ),
                      },
                      overlay.base,
                    )
                  )
                    open(null);
                }
              : undefined
          }
        />
      )}
      {overlay && overlay.kind !== "item" && overlay.kind !== "split" && (
        <Dialog
          title={
            overlay.kind === "picker"
              ? "Add to " +
                formatDate(overlay.initial.date!, {
                  weekday: "long",
                  month: "short",
                  day: "numeric",
                })
              : overlay.kind === "new"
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
          {overlay.kind === "picker" && (
            <ActivityPicker
              initial={overlay.initial}
              trip={overlay.base}
              busy={busy}
              onCancel={() => open(null)}
              onSave={saveItem}
              onDetails={(initial) =>
                show({ ...overlay, kind: "item", initial })
              }
            />
          )}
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
                    <small>{t.destination}</small>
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
                {account
                  ? account.email
                  : cloudConfigured
                  ? "Sign in with Google to save trips online and invite friends."
                  : "Your trips are saved in this browser. Google sign-in is available when Supabase is configured."}
              </p>
              {(cloudConfigured || account) && (
                <button
                  className="primary"
                  onClick={async () => {
                    try {
                      if (account) {
                        await signOut();
                        window.location.reload();
                      } else await signInGoogle();
                    } catch (e) {
                      setError(message(e));
                    }
                  }}
                >
                  <LogIn size={16} />
                  {account ? "Sign out" : "Continue with Google"}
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
              account={!!account}
              onUpload={async () => {
                const copy = structuredClone(trip);
                copy.id = newId();
                for (const k of collections)
                  for (const r of copy[k]) r.tripId = copy.id;
                await persist(copy, true, true);
                setActive(copy.id);
              }}
            />
          )}
        </Dialog>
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
              <strong>{overlap.visit.title}</strong> overlaps{" "}
              {overlap.commitments.length === 1
                ? "this commitment."
                : "these commitments."}
            </p>
            <ul className="overlap-commitments">
              {overlap.commitments.map((item) => (
                <li key={item.id}>
                  <strong>{item.title}</strong>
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
            <label className="check">
              <input
                type="checkbox"
                checked={skipWarning}
                onChange={(e) => setSkipWarning(e.target.checked)}
              />
              Don’t warn me again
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
    </>
  );
}

function Sharing({
  trip,
  entry,
  account,
  onUpload,
}: {
  trip: Trip;
  entry?: CloudTrip;
  account: boolean;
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
                : "This trip is saved on this device. Cloud sharing requires a configured Supabase project."}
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
