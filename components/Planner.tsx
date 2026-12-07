"use client";
import { useEffect, useRef, useState } from "react";
import {
  Map,
  MapPin,
  ChevronDown,
  ChevronRight,
  Plus,
  CalendarDays,
  Share2,
  Bookmark,
  BedDouble,
  Utensils,
  TrainFront,
  Compass,
  Check,
  Cloud,
  Laptop,
  ArrowUpRight,
  GalleryVerticalEnd,
  Globe2,
  Layers3,
  Route,
  GripVertical,
  LogIn,
  Copy,
  Link2,
  Unlink,
  UserPlus,
  X,
  LoaderCircle,
} from "lucide-react";
import Agenda from "./Agenda";
import Library from "./Library";
import { applyItem, deleteEntry, moveEntry, mergeEdit } from "@/lib/planning";
import { Dialog, ItemForm, NewTrip, blankItem, categoryNames } from "./Forms";
import { sampleTrip } from "@/lib/seed";
import {
  readTrips,
  writeTrips,
  addDays,
  tripDays,
  formatDate,
  newId,
  agendaItems,
  libraryItem,
  collections,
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
} from "@/lib/cloud";
const icons = {
  activity: Compass,
  hotel: BedDouble,
  food: Utensils,
  transport: TrainFront,
};
type Overlay =
  | { kind: "item"; initial: Item; fresh: boolean; base: Trip }
  | { kind: "new" | "trips" | "share" | "account" };
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong. Please try again.";
export default function Planner() {
  const [local, setLocal] = useState<Trip[]>([sampleTrip]),
    [cloud, setCloud] = useState<CloudTrip[]>([]),
    [account, setAccount] = useState<{ id: string; email: string } | null>(
      null,
    );
  const [selection, select] = useState(sampleTrip.id),
    [ready, setReady] = useState(false),
    [localBlocked, blockLocal] = useState(false),
    [busy, setBusy] = useState(false),
    lock = useRef(false);
  const [overlay, open] = useState<Overlay | null>(null),
    [error, setError] = useState(""),
    [tab, setTab] = useState<"agenda" | "ideas">("agenda"),
    [focusDay, focus] = useState("");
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
  const entries = agendaItems(trip);
  const [warning, setWarning] = useState<{
    count: number;
    booked: number;
    resolve: (yes: boolean) => void;
  } | null>(null);
  const [skipWarning, setSkipWarning] = useState(false);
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
    focus("");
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
      kind: "item",
      initial: { ...blankItem(date, time || null, category), blockId },
      fresh: true,
      base: trip,
    });
  async function commitEdit(next: Trip, base: Trip) {
    validateTrip(next);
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
    const base = overlay?.kind === "item" ? overlay.base : trip;
    if (await commitEdit(applyItem(base, item), base)) open(null);
  };
  const move = async (
    id: string,
    day: string,
    time?: string,
    blockId?: string,
  ) => {
    try {
      await commitEdit(moveEntry(trip, id, day, time, blockId), trip);
    } catch (e) {
      setError(message(e));
    }
  };
  const disabled = !ready || busy;
  const days = tripDays(trip);
  const dateLabel =
    formatDate(trip.startDate, { month: "short", day: "numeric" }) +
    " – " +
    formatDate(trip.endDate, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  const shelf = (full = false) => (
    <Library
      key={trip.id}
      trip={trip}
      full={full}
      disabled={disabled}
      onAdd={() => add(null)}
      onEdit={edit}
    />
  );
  return (
    <>
      <header className="topbar">
        <div className="topinner">
          <a className="wordmark" href="/" aria-label="ItinIt home">
            <span className="brand-icon">
              <Map size={23} strokeWidth={1.8} />
            </span>
            ItinIt<span className="brand-period">.</span>
          </a>
          <span className="nav-divider" />
          <button className="my-trips" onClick={() => show({ kind: "trips" })}>
            <GalleryVerticalEnd size={16} /> My trips <ChevronDown size={14} />
          </button>
          <button
            className="profile"
            aria-label="Account settings"
            onClick={() => show({ kind: "account" })}
          >
            <span>
              {account ? (
                (account.email || "T")[0].toUpperCase()
              ) : (
                <Compass size={18} />
              )}
            </span>
            <b>{account ? account.email.split("@")[0] : "Local workspace"}</b>
            <ChevronDown size={14} />
          </button>
        </div>
      </header>
      <main className="workspace">
        <nav className="breadcrumbs">
          <button onClick={() => show({ kind: "trips" })}>My trips</button>
          <ChevronRight size={13} />
          <span>{trip.title}</span>
        </nav>
        <section
          className={
            "hero " +
            (trip.id === sampleTrip.id || trip.destination === "Kyoto, Japan"
              ? "kyoto"
              : "")
          }
        >
          <div className="heroinfo">
            <span className="hero-place">
              <MapPin size={14} />
              {trip.destination}
            </span>
            <h1>{trip.title}</h1>
            <div className="herometa">
              <span>
                <CalendarDays size={15} />
                {dateLabel}
              </span>
              <i />{" "}
              <span>
                {days.length} {days.length === 1 ? "day" : "days"}
              </span>
            </div>
          </div>
          <button className="share" onClick={() => show({ kind: "share" })}>
            <Share2 size={15} />
            Share trip
          </button>
        </section>
        <div className="viewbar">
          <div className="tabs">
            <button
              className={tab === "agenda" ? "active" : ""}
              onClick={() => setTab("agenda")}
            >
              <CalendarDays size={16} />
              Itinerary
            </button>
            <button
              className={tab === "ideas" ? "active" : ""}
              onClick={() => setTab("ideas")}
            >
              <Bookmark size={16} />
              Activity library <small>{trip.activities.length}</small>
            </button>
          </div>
          <span className="save-state">
            {busy ? (
              <LoaderCircle size={15} />
            ) : cloudEntry ? (
              <Cloud size={15} />
            ) : (
              <Laptop size={15} />
            )}{" "}
            {busy
              ? "Saving…"
              : cloudEntry
                ? "Cloud workspace"
                : "Saved on this device"}
          </span>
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
        {tab === "ideas" ? (
          shelf(true)
        ) : (
          <>
            <div className="board-heading">
              <div>
                <h2>Trip agenda</h2>
                <span className="zone">
                  <Globe2 size={13} />
                  {trip.timeZone.replaceAll("_", " ")} local time
                </span>
              </div>
              <div className="board-actions">
                <label className="day-select">
                  <CalendarDays size={15} />
                  <select
                    aria-label="Jump to day"
                    value={focusDay}
                    onChange={(e) => focus(e.target.value)}
                  >
                    <option value="">Jump to day</option>
                    {days.map((d) => (
                      <option key={d} value={d}>
                        {formatDate(d, {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                        })}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="primary"
                  disabled={disabled}
                  onClick={() => add(focusDay || trip.startDate)}
                >
                  <Plus size={17} />
                  Add activity
                </button>
              </div>
            </div>
            <div className="board-layout">
              <div className="calendar-wrap">
                <Agenda
                  key={trip.id}
                  trip={trip}
                  readOnly={disabled}
                  focusDay={focusDay}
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
              <aside>
                {shelf()}
                <section className="legend">
                  <h3>Categories</h3>
                  {(Object.keys(categoryNames) as Category[]).map((c) => (
                    <span key={c}>
                      <i className={c} />
                      {categoryNames[c]}
                    </span>
                  ))}
                </section>
              </aside>
            </div>
          </>
        )}
      </main>
      {overlay && (
        <Dialog
          title={
            overlay.kind === "item"
              ? overlay.fresh
                ? overlay.initial.date
                  ? "Add activity"
                  : "Save an idea"
                : "Edit item"
              : overlay.kind === "new"
                ? "Create a trip"
                : overlay.kind === "trips"
                  ? "My trips"
                  : overlay.kind === "share"
                    ? "Share trip"
                    : "Workspace account"
          }
          onClose={() => {
            if (!busy) open(null);
          }}
        >
          {overlay.kind === "item" && (
            <ItemForm
              initial={overlay.initial}
              trip={trip}
              isNew={overlay.fresh}
              busy={busy}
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
          {overlay.kind === "new" && (
            <NewTrip
              busy={busy}
              onSave={async (t) => {
                await persist(t, true);
                setActive(t.id);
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
