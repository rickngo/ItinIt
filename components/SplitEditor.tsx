import { useItineraryNames } from "./ItineraryNames";
import { useMemo, useState, type ReactNode } from "react";
import { Check, ChevronRight, Plus, UserPlus } from "lucide-react";
import { Dialog } from "./Dialog";
import {
  addDays,
  agendaItems,
  attendees,
  samePeople,
  fitsSplit,
  formatDate,
  formatTime,
  itemTitle,
  localEndpoint,
  makeRange,
  newRow,
  pathFor,
  ticketEndpoint,
  timeOverlaps,
  travelerNames,
  zoneForClock,
  type Split,
  type TimeRange,
  type Traveler,
  type Trip,
} from "@/lib/model";
import {
  affectedVisits,
  changeAttendance,
  changeMembers,
  moveSplit,
  planSeparately,
  removePlan,
  splitVisits,
  type VisitAction,
} from "@/lib/planning";
import "./split-editor.css";

export type PlanMode = "new" | "preview" | "edit" | "move" | "remove" | "attendance" | "independent";
type Props = {
  trip: Trip;
  viewer: Traveler;
  selfId?: string;
  initial?: Split;
  fromVisit?: string;
  day: string;
  startTime?: string;
  busy: boolean;
  mode?: PlanMode;
  onSave: (next: Trip, notice: string) => Promise<void>;
  onSwitch: (id: string) => void;
  onCancel: () => void;
};

function People({
  people,
  selected,
  fixed,
  self,
  onChange,
}: {
  people: Traveler[];
  selected: string[];
  fixed?: string;
  self?: string;
  onChange: (ids: string[]) => void;
}) {
  return (
    <div className="plan-people">
      {people.map((p) => {
        const checked = selected.includes(p.id);
        return (
          <button
            type="button"
            key={p.id}
            aria-pressed={checked}
            disabled={fixed === p.id}
            className="outline-new"
            onClick={() => onChange(checked ? selected.filter((id) => id !== p.id) : [...selected, p.id])}
          >
            {checked && <Check size={14} aria-hidden="true" />}
            {p.name}
            {p.id === self && p.name !== "You" ? " (you)" : ""}
          </button>
        );
      })}
    </div>
  );
}

export function GuestEntry({
  people,
  add,
  name,
  setName,
}: {
  people: Traveler[];
  add: (name: string) => void;
  name: string;
  setName: (name: string) => void;
}) {
  const duplicate = people.some((p) => p.name.toLowerCase() === name.trim().toLowerCase());
  function submit() {
    if (!name.trim() || duplicate) return;
    add(name.trim());
    setName("");
  }
  return (
    <div>
      <div className="plan-add">
        <input
          aria-label="Traveler name"
          placeholder="Guest name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
        />
        <button className="outline-new" type="button" disabled={!name.trim() || duplicate} onClick={submit}>
          <Plus size={16} /> Add traveler
        </button>
      </div>
      {duplicate ? (
        <small role="alert">That name is already on this trip.</small>
      ) : (
        name.trim() && <small>Press Enter or Add traveler to include this guest.</small>
      )}
    </div>
  );
}

function periodLabel(time: TimeRange) {
  const start = localEndpoint(time.start);
  const end = localEndpoint(time.end);
  return (
    formatDate(start.date) +
    " · " +
    formatTime(start.time) +
    " – " +
    (start.date === end.date ? "" : formatDate(end.date) + " · ") +
    formatTime(end.time)
  );
}

function period(trip: Trip, date: string, start: string, until: string, end: string) {
  try {
    const time = {
      start: ticketEndpoint(date, start, zoneForClock(trip, date, start)),
      end: ticketEndpoint(until, end, zoneForClock(trip, until, end)),
    };
    if (Date.parse(time.start.instant) < Date.parse(time.end.instant)) return time;
  } catch {
    /* Incomplete inputs and skipped hours have no preview. */
  }
}

const actions = {
  fresh: "Start fresh",
  shared: "Keep shared",
  copy: "Make a copy",
  take: "Take into this plan",
};

export default function SplitEditor(props: Props) {
  const { trip, initial, day, startTime, viewer, selfId, busy, onCancel, onSwitch, onSave, fromVisit } =
    props;
  const labels = useItineraryNames();
  const [mode, setMode] = useState<PlanMode>(props.mode ?? "new");
  const visit = trip.visits.find((v) => v.id === fromVisit);
  const seed =
    initial?.time ??
    visit?.time ??
    makeRange(day, startTime ?? "10:00", null, zoneForClock(trip, day, startTime ?? "10:00"));
  const [start, setStart] = useState(() => localEndpoint(seed.start));
  const [end, setEnd] = useState(() => localEndpoint(seed.end));
  const time = period(trip, start.date, start.time, end.date, end.time);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const [guests, setGuests] = useState<Traveler[]>(() =>
    !trip.travelers.length && mode === "new" ? [viewer] : [],
  );
  const people = [...trip.travelers.map((p) => ({ ...p, name: labels.get(p.id) ?? p.name })), ...guests];
  const [addOpen, setAddOpen] = useState(people.length < 2);
  const [joining, setJoining] = useState([viewer.id]);
  const [action, setAction] = useState<VisitAction>("fresh");
  const [keep, setKeep] = useState(true);
  const [choices, setChoices] = useState<Record<string, VisitAction>>({});
  const [unschedule, setUnschedule] = useState(false);
  const current = initial && pathFor(initial, viewer.id);
  const separate = initial?.paths.slice(1) ?? [];
  const [pathId, setPathId] = useState(
    current && current !== initial?.paths[0] ? current.id : separate[0]?.id,
  );
  const path = separate.find((p) => p.id === pathId);
  const [members, setMembers] = useState(path?.travelerIds ?? []);
  const attending = visit ? attendees(trip, visit) : [];
  const [selected, setSelected] = useState(attending);
  const entries = useMemo(() => new Map(agendaItems(trip).map((i) => [i.id, i])), [trip]);
  const label = (id: string) => itemTitle(entries.get(id)!);
  const names = (ids: string[]) => travelerNames({ ...trip, travelers: people }, ids, selfId);
  const planName = (p: Split["paths"][number]) => names(p.travelerIds) || p.name;
  const mine = viewer.id === selfId;
  const saving = (next: () => Trip, notice: string) => async () => {
    if (busy) return;
    setError("");
    try {
      await onSave(next(), notice);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t save. Try again.");
    }
  };
  function dialog(
    title: string,
    content: ReactNode,
    confirm?: string,
    submit?: () => void,
    disabled = false,
    cancel = onCancel,
  ) {
    return (
      <Dialog
        key={mode}
        title={title}
        onClose={() => {
          if (!busy) onCancel();
        }}
      >
        <div
          className="form plan-form"
          onChangeCapture={() => setError("")}
          onClickCapture={() => setError("")}
        >
          {content}
          <footer>
            {error && (
              <div role="alert" className="error">
                {error}
              </div>
            )}
            <button type="button" disabled={busy} onClick={cancel}>
              {confirm ? "Cancel" : "Close"}
            </button>
            {confirm && (
              <button
                type="button"
                disabled={disabled || busy || Boolean(pending.trim())}
                className={mode === "remove" ? "danger" : "primary"}
                onClick={submit}
              >
                {busy ? "Saving…" : confirm}
              </button>
            )}
          </footer>
        </div>
      </Dialog>
    );
  }
  const fields = (
    <div className="plan-period">
      <label>
        Start date
        <input
          type="date"
          min={trip.startDate}
          max={trip.endDate}
          value={start.date}
          onChange={(e) => {
            const date = e.target.value;
            if (start.date === end.date || end.date < date) setEnd({ ...end, date });
            setStart({ ...start, date });
          }}
        />
      </label>
      <label>
        Start time
        <input
          type="time"
          value={start.time}
          onChange={(e) => setStart({ ...start, time: e.target.value })}
        />
      </label>
      {mode !== "move" && (
        <>
          <label>
            End date
            <input
              type="date"
              min={start.date}
              max={addDays(trip.endDate, 1)}
              value={end.date}
              onChange={(e) => setEnd({ ...end, date: e.target.value })}
            />
          </label>
          <label>
            End time
            <input type="time" value={end.time} onChange={(e) => setEnd({ ...end, time: e.target.value })} />
          </label>
          {!time && <small role="alert">Choose valid local times with the end after the start.</small>}
        </>
      )}
    </div>
  );
  const guestEntry = (
    <GuestEntry
      people={people}
      name={pending}
      setName={setPending}
      add={(name) => setGuests([...guests, { ...newRow(trip), name }])}
    />
  );
  if (visit && initial && (mode === "attendance" || mode === "independent")) {
    const copy = mode === "independent";
    const remaining = attending.filter((id) => !selected.includes(id));
    const booked = visit.bookings.length > 0;
    return dialog(
      copy ? "Make independent" : "Customize attendance",
      <>
        <div>
          <strong>{label(visit.id)}</strong>
          <small>{periodLabel(visit.time)}</small>
        </div>
        <div>
          <strong>{copy ? "Who gets a separate copy?" : "Attending"}</strong>
          <People
            people={copy ? people.filter((p) => attending.includes(p.id)) : people}
            self={selfId}
            selected={selected}
            onChange={setSelected}
          />
        </div>
        {copy && (
          <>
            <p>
              {selected.length
                ? names(selected) + " will get a separate visit with the same times and visit notes."
                : "Choose who will separate."}
            </p>
            <p>
              {remaining.length
                ? names(remaining) + " will keep the original" + (booked ? " and its reservation." : ".")
                : "Leave at least one attendee on the original visit."}
            </p>
          </>
        )}
        {booked && <small>Your booking won’t change.</small>}
        {!fitsSplit(initial.time, visit.time) && (
          <small>This visit crosses the split. Your choice applies to the entire visit.</small>
        )}
        {!copy && attending.length > 1 && !samePeople(attending, selected) && (
          <small>Save your attendance changes before making a separate copy.</small>
        )}
        {!copy && attending.length > 1 && (
          <button
            className="activity-link"
            disabled={!samePeople(attending, selected)}
            onClick={() => {
              const group = attending.filter((id) => current?.travelerIds.includes(id));
              setSelected(group.length && group.length < attending.length ? group : [viewer.id]);
              setMode("independent");
              setError("");
            }}
          >
            Make independent
          </button>
        )}
      </>,
      copy ? "Create independent visit" : "Save attendance",
      saving(
        () => changeAttendance(trip, initial.id, visit.id, selected, copy),
        label(visit.id) + (copy ? " · Independent visit for " : " · Attending · ") + names(selected),
      ),
      !selected.length || (copy && !remaining.length),
    );
  }
  if (initial && mode === "preview") {
    return dialog(
      "Separate plans",
      <>
        <div>
          <strong>{current ? planName(current) : (labels.get(viewer.id) ?? viewer.name)}</strong>
          <small>{periodLabel(initial.time)}</small>
        </div>
        <div className="plan-tools">
          <button className="outline-new" onClick={() => setMode("edit")}>
            Edit plans
          </button>
          <button className="outline-new" onClick={() => setMode("move")}>
            Move split
          </button>
          {current && current.travelerIds.length > 1 && (
            <button className="outline-new" onClick={() => setMode("new")}>
              Plan separately
            </button>
          )}
        </div>
        <strong>Other plans</strong>
        {initial.paths
          .filter((p) => p !== current)
          .map((p) => {
            const rows = trip.visits
              .filter((v) => timeOverlaps(initial.time, v.time))
              .sort((a, b) => Date.parse(a.time.start.instant) - Date.parse(b.time.start.instant))
              .flatMap((v) => {
                const all = attendees(trip, v);
                const group = p.travelerIds.filter((id) => all.includes(id));
                if (!group.length && (p.travelerIds.length || !p.visitIds.includes(v.id))) return [];
                return [{ v, group, shared: all.includes(viewer.id) }];
              });
            const links = new Set(rows.flatMap((row) => (row.group.length ? [row.group[0]] : [])));
            if (!links.size) links.add(p.travelerIds[0] ?? p.id);
            return (
              <section key={p.id} className="plan-preview">
                <strong>{planName(p)}</strong>
                {!rows.length && <small>No visits planned</small>}
                {rows.map(({ v, group, shared }) => (
                  <div key={v.id}>
                    {label(v.id)}
                    <small>
                      {periodLabel(v.time)}
                      {shared && " · Shared"}
                      {group.length < p.travelerIds.length && " · Attending · " + names(group)}
                    </small>
                  </div>
                ))}
                {[...links].map((id) => (
                  <button key={id} className="activity-link" onClick={() => onSwitch(id)}>
                    View{" "}
                    {id === selfId ? "your itinerary" : id === p.id ? p.name : names([id]) + "’s itinerary"}
                    <ChevronRight size={14} />
                  </button>
                ))}
              </section>
            );
          })}
      </>,
    );
  }
  if (initial && mode === "move") {
    const rows = splitVisits(trip, initial);
    return dialog(
      "Move split",
      <>
        {fields}
        <p>
          {rows.length} {rows.length === 1 ? "visit moves" : "visits move"} with the split. Each keeps its
          duration.
        </p>
        {rows.some((v) => v.bookings.length) && <small>Your bookings won’t change.</small>}
      </>,
      "Move split",
      saving(() => moveSplit(trip, initial.id, start.date, start.time), "Separate plans moved"),
      !start.time || !start.date,
    );
  }
  if (initial && path && mode === "remove") {
    const last = initial.paths.length === 2;
    const removable = trip.visits.filter(
      (v) =>
        path.visitIds.includes(v.id) &&
        !v.bookings.length &&
        !v.attendance?.include.length &&
        !v.route &&
        v.plan.kind === "activity",
    );
    return dialog(
      last ? "End separate plans?" : "Remove separate plan?",
      <>
        <p>
          {last
            ? "Everyone will follow the same itinerary again."
            : planName(path) +
              " will return to the original plan. Their visits will be shared with everyone."}
        </p>
        {last && (
          <label>
            What happens to the visits?
            <select
              value={unschedule ? "library" : "keep"}
              onChange={(e) => setUnschedule(e.target.value === "library")}
            >
              <option value="keep">Keep all visits on the agenda</option>
              {!!removable.length && (
                <option value="library">Return separate unbooked activities to the library</option>
              )}
            </select>
          </label>
        )}
        {unschedule && (
          <p>Remove these visits and their visit notes · {removable.map((v) => label(v.id)).join(", ")}</p>
        )}
        <small>Travelers stay on the trip. Confirmed bookings stay on the agenda.</small>
      </>,
      last ? "End separate plans" : "Remove plan",
      saving(
        () => removePlan(trip, initial.id, pathId, unschedule),
        last ? "Everyone is together again" : "Separate plan removed",
      ),
      false,
      () => setMode("edit"),
    );
  }
  if (initial && path && mode === "edit") {
    const empty = initial.paths.find(
      (p) =>
        p !== path &&
        p.travelerIds.length &&
        p.travelerIds.every((id) => members.includes(id)) &&
        (p !== initial.paths[0] || path.travelerIds.every((id) => members.includes(id))),
    );
    return dialog(
      "Edit separate plans",
      <>
        {fields}
        {separate.length > 1 && (
          <label>
            Separate plan
            <select
              value={pathId}
              onChange={(e) => {
                setPathId(e.target.value);
                setMembers(separate.find((p) => p.id === e.target.value)!.travelerIds);
              }}
            >
              {separate.map((p) => (
                <option key={p.id} value={p.id}>
                  {planName(p)}
                </option>
              ))}
            </select>
          </label>
        )}
        <div>
          <strong>Who’s in this plan?</strong>
          <People people={people} self={selfId} selected={members} onChange={setMembers} />
          {!members.length ? (
            <small role="alert">Keep someone in this plan or remove it below.</small>
          ) : empty ? (
            <small role="alert">
              Leave someone in{" "}
              {empty === initial.paths[0] ? "the original plan" : planName(empty) + "’s plan"}.
            </small>
          ) : (
            <small>
              Travelers who leave return to the original plan. Linked guests stay on their visits.
            </small>
          )}
        </div>
        <button
          className="activity-link plan-remove"
          onClick={() => {
            setMode("remove");
            setError("");
          }}
        >
          {separate.length === 1 ? "End separate plans" : "Remove plan"}
        </button>
      </>,
      "Save changes",
      saving(() => changeMembers(trip, initial.id, pathId, members, time!), "Separate plans updated"),
      !time || !members.length || !!empty,
    );
  }
  const existing = time && trip.splits.find((s) => timeOverlaps(s.time, time));
  const source =
    existing &&
    (pathFor(existing, viewer.id) ??
      (guests.some((p) => p.id === viewer.id) ? existing.paths[0] : undefined));
  const available = source
    ? people.filter(
        (p) => source.travelerIds.includes(p.id) || (source === existing?.paths[0] && guests.includes(p)),
      )
    : people;
  const chosen = joining.filter((id) => available.some((p) => p.id === id));
  const rest = available.filter((p) => !chosen.includes(p.id));
  const affected = time ? affectedVisits(trip, time, viewer.id).filter((v) => v !== visit) : [];
  const inside = affected.filter((v) => fitsSplit(time!, v.time));
  const crossing = affected.filter((v) => !fitsSplit(time!, v.time));
  const booked = inside.filter((v) => v.bookings.length && !choices[v.id]);
  const custom = affected.filter((v) => choices[v.id]);
  const boundaries = crossing.filter((v) => !choices[v.id]);
  const mismatch =
    existing &&
    time &&
    (time.start.instant !== existing.time.start.instant || time.end.instant !== existing.time.end.instant);
  const confirm = mine ? "Plan separately" : "Create " + (labels.get(viewer.id) ?? viewer.name) + "’s plan";
  return dialog(
    "Plan separately",
    <>
      {fields}
      {mismatch && (
        <div>
          These times overlap separate plans.
          <button
            className="activity-link"
            onClick={() => {
              setStart(localEndpoint(existing.time.start));
              setEnd(localEndpoint(existing.time.end));
            }}
          >
            Use {periodLabel(existing.time)}
          </button>
        </div>
      )}
      <div>
        <strong>Who’s joining {mine ? "you" : (labels.get(viewer.id) ?? viewer.name)}?</strong>
        <People people={available} selected={chosen} fixed={viewer.id} self={selfId} onChange={setJoining} />
        <small>
          {rest.length
            ? (existing ? "Staying together" : "Original plan") + " · " + names(rest.map((p) => p.id))
            : people.length < 2
              ? "Add a traveler to start planning separately."
              : "Leave at least one other traveler in the current plan."}
        </small>
      </div>
      {(!source || source === existing?.paths[0]) &&
        (addOpen ? (
          guestEntry
        ) : (
          <button type="button" className="activity-link" onClick={() => setAddOpen(true)}>
            <UserPlus size={16} />
            Add guest
          </button>
        ))}
      {visit && (
        <div>
          <strong>{label(visit.id)}</strong>
          <small>This visit goes with {names(chosen)}.</small>
        </div>
      )}
      {!!inside.length && (
        <>
          <div>
            <strong>
              {inside.length} existing {inside.length === 1 ? "activity" : "activities"}
            </strong>
            <small>{inside.map((v) => label(v.id)).join(" · ")}</small>
            <select
              aria-label="Existing activities"
              value={action}
              onChange={(e) => {
                setAction(e.target.value as VisitAction);
              }}
            >
              {(["fresh", "shared", "copy"] as const).map((a) => (
                <option key={a} value={a}>
                  {actions[a]}
                </option>
              ))}
            </select>
            <small>
              {action === "fresh"
                ? "Leave visits with the others."
                : action === "shared"
                  ? "Changes to a shared visit apply to all attendees."
                  : "Copies keep times and visit notes without booking details."}
            </small>
          </div>
          {!!booked.length && action !== "shared" && (
            <div>
              <label className="check">
                <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
                Keep and link confirmed bookings ({booked.length})
              </label>
              <small>
                {booked.map((v) => label(v.id)).join(", ")} ·{" "}
                {keep ? "Shared" : "Reservation stays with the others"}
              </small>
            </div>
          )}
        </>
      )}
      {!!boundaries.length && (
        <p>
          Crosses the split · {boundaries.map((v) => label(v.id)).join(", ")}. These visits stay shared.
          Adjust the period or reassign a whole visit under Customize.
        </p>
      )}
      {!!custom.length && (
        <div>
          {custom.map((v) => (
            <small key={v.id}>
              {label(v.id)}
              {v.bookings.length > 0 && " · Booked"}
              {crossing.includes(v) && " · Crosses the split"} · {actions[choices[v.id]]}
            </small>
          ))}
          <button className="activity-link" onClick={() => setChoices({})}>
            Reset custom choices
          </button>
        </div>
      )}
      {!!affected.length && (
        <details>
          <summary>Customize</summary>
          <div className="extra">
            {affected.map((v) => (
              <label key={v.id}>
                {label(v.id)} · {periodLabel(v.time)}
                <select
                  value={
                    choices[v.id] ?? (crossing.includes(v) || (keep && v.bookings.length) ? "shared" : action)
                  }
                  onChange={(e) => setChoices({ ...choices, [v.id]: e.target.value as VisitAction })}
                >
                  {Object.entries(actions).map(([value, title]) => (
                    <option key={value} value={value}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </details>
      )}
    </>,
    confirm,
    saving(
      () =>
        planSeparately(trip, {
          time: time!,
          joining: chosen,
          guests,
          forId: viewer.id,
          action,
          choices,
          keepBookings: keep,
          fromVisit,
        }),
      "Separate plans · " + names(chosen),
    ),
    !time || !!mismatch || !rest.length,
  );
}
