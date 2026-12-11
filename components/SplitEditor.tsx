import { RequiredLabel } from "./RequiredLabel";
import { useId, useMemo, useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Dialog } from "./Forms";
import {
  agendaItems,
  clockFields,
  DEFAULT_VISIT_DURATION,
  fitsSplit,
  formatTime,
  itemTitle,
  makeRange,
  zoneForClock,
  newId,
  newRow,
  timeMinutes,
  timeOverlaps,
  type Split,
  type Trip,
} from "@/lib/model";
import { isCalendarDate } from "@/lib/legacy";
import { moveSplit } from "@/lib/planning";
import "./split-editor.css";

type Path = Split["paths"][number];
type Assignment = "travelerIds" | "visitIds";
type Confirmation =
  | { kind: "path"; path: Path }
  | { kind: "time"; next: Trip; releasedIds: string[] }
  | { kind: "delete" };

function blankPath(): Path {
  return { id: newId(), name: "", travelerIds: [], visitIds: [] };
}

function hasAssignments(path: Path) {
  return path.travelerIds.length > 0 || path.visitIds.length > 0;
}

function timeLabel(time: string) {
  return formatTime(time) + (timeMinutes(time) >= 1440 ? " next day" : "");
}

export default function SplitEditor({
  trip,
  initial,
  day,
  startTime,
  busy,
  mode,
  onSave,
  onCancel,
  onDelete,
}: {
  trip: Trip;
  initial?: Split;
  day: string;
  startTime?: string;
  busy: boolean;
  mode?: "move";
  onSave: (next: Trip) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => Promise<void>;
}) {
  const initialClock = initial ? clockFields(initial.time) : null;
  const startMinutes = timeMinutes(initialClock?.time ?? startTime ?? "13:00");
  const endMinutes = initialClock
    ? timeMinutes(initialClock.endTime)
    : Math.min(startMinutes + DEFAULT_VISIT_DURATION, 2879);
  const [row] = useState(() => initial ?? newRow(trip));
  const [title, setTitle] = useState(initial?.title ?? "");
  const [date, setDate] = useState(initialClock?.date ?? day);
  const [start, setStart] = useState(formatInputTime(startMinutes));
  const [end, setEnd] = useState(formatInputTime(endMinutes));
  const [late, setLate] = useState(startMinutes >= 1440);
  const [paths, setPaths] = useState(
    () => initial?.paths ?? [blankPath(), blankPath()],
  );
  const [newTravelers, setNewTravelers] = useState<Trip["travelers"]>([]);
  const [travelerName, setTravelerName] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const idPrefix = useId();

  const visitItems = useMemo(
    () => new Map(agendaItems(trip).map((item) => [item.id, item])),
    [trip],
  );
  const travelers = [...trip.travelers, ...newTravelers];
  const time = mode === "move" ? null : localRange(date, start, end, late, trip);
  const eligibleVisits = trip.visits
    .filter(
      (visit) => time && !visit.regionBlockId && fitsSplit(time, visit.time),
    )
    .sort(
      (a, b) =>
        Date.parse(a.time.start.instant) - Date.parse(b.time.start.instant),
    );
  const eligibleIds = new Set(eligibleVisits.map((visit) => visit.id));
  const releasedIds = paths.flatMap((path) =>
    path.visitIds.filter((id) => !eligibleIds.has(id)),
  );

  function assign(key: Assignment, id: string, pathId: string) {
    setPaths((current) =>
      current.map((path) => ({
        ...path,
        [key]:
          path.id === pathId
            ? [...new Set([...path[key], id])]
            : path[key].filter((entry) => entry !== id),
      })),
    );
  }

  function addTraveler() {
    const name = travelerName.trim();
    if (!name) return;
    const traveler = { ...newRow(trip), name };
    setNewTravelers((current) => [...current, traveler]);
    setTravelerName("");
    setError("");
  }

  function removePath(id: string) {
    setPaths((current) => current.filter((path) => path.id !== id));
    setConfirm(null);
  }

  function reorderPath(index: number, offset: -1 | 1) {
    setPaths((current) => {
      const reordered = [...current];
      const neighbor = index + offset;
      [reordered[index], reordered[neighbor]] = [
        reordered[neighbor],
        reordered[index],
      ];
      return reordered;
    });
  }

  async function save(next: Trip) {
    setError("");
    try {
      await onSave(next);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save the split.",
      );
    }
  }

  async function deleteSplit() {
    setError("");
    try {
      await onDelete?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete the split.",
      );
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const name = title.trim();
    if (!name) return setError("Enter a name for the split.");
    if (!isCalendarDate(date) || date < trip.startDate || date > trip.endDate)
      return setError("Choose a date within the trip.");
    if (!time)
      return setError("Choose a start and end time within one itinerary day.");
    const overlap = trip.splits.find(
      (split) => split.id !== initial?.id && timeOverlaps(split.time, time),
    );
    if (overlap)
      return setError(
        `This time overlaps ${overlap.title}. Choose a different time.`,
      );
    const names = paths.map((path) => path.name.trim());
    if (names.some((name) => !name)) return setError("Name each path.");
    if (new Set(names.map((name) => name.toLowerCase())).size !== names.length)
      return setError("Use a different name for each path.");
    if (travelerName.trim())
      return setError(
        "Select Add traveler to include the name you entered, or clear the traveler name.",
      );

    const split: Split = {
      ...row,
      title: name,
      time,
      paths: paths.map((path, index) => ({
        ...path,
        name: names[index],
        visitIds: path.visitIds.filter((id) => eligibleIds.has(id)),
      })),
    };
    const next = {
      ...trip,
      travelers,
      splits: initial
        ? trip.splits.map((prior) => (prior.id === split.id ? split : prior))
        : [...trip.splits, split],
    };
    if (releasedIds.length) {
      setError("");
      setConfirm({ kind: "time", next, releasedIds });
      return;
    }
    await save(next);
  }

  function assignment(
    key: Assignment,
    id: string,
    name: string,
    description?: string,
  ) {
    const descriptionId = idPrefix + "-" + key + "-" + id;
    return (
      <label className="split-assignment" key={id}>
        <span>
          {name}
          {description && <small id={descriptionId}>{description}</small>}
        </span>
        <select
          aria-label={`Path for ${name}`}
          aria-describedby={description ? descriptionId : undefined}
          value={paths.find((path) => path[key].includes(id))?.id ?? ""}
          onChange={(event) => assign(key, id, event.target.value)}
        >
          <option value="">
            {key === "visitIds" ? "Whole group" : "Unassigned"}
          </option>
          {paths.map((path, index) => (
            <option key={path.id} value={path.id}>
              {path.name.trim() || `Path ${index + 1}`}
            </option>
          ))}
        </select>
      </label>
    );
  }

  function visitName(id: string) {
    const item = visitItems.get(id);
    return item ? itemTitle(item) : "Scheduled visit";
  }

  const titleText = initial ? "Edit group split" : "Split group";
  function close() {
    if (!busy) onCancel();
  }

  const dateField = (
    <label>
      <RequiredLabel>Date</RequiredLabel>
      <input
        data-autofocus={mode === "move" ? "" : undefined}
        type="date"
        min={trip.startDate}
        max={trip.endDate}
        required
        value={date}
        onChange={(event) => setDate(event.target.value)}
      />
    </label>
  );
  const startField = (
    <label>
      <RequiredLabel>Start time</RequiredLabel>
      <input
        type="time"
        required
        value={start}
        onChange={(event) => setStart(event.target.value)}
      />
    </label>
  );
  const lateField = (
    <label className="check">
      <input
        type="checkbox"
        checked={late}
        onChange={(event) => setLate(event.target.checked)}
      />
      Starts after midnight
    </label>
  );

  if (mode === "move" && initial) {
    const visitIds = new Set(initial.paths.flatMap((path) => path.visitIds));
    const bookedCount = trip.visits.filter(
      (visit) => visitIds.has(visit.id) && visit.bookings.length > 0,
    ).length;
    return (
      <Dialog title="Move split" onClose={close}>
        <form
          className="form split-editor"
          aria-busy={busy}
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            try {
              await save(
                moveSplit(trip, initial.id, date, clockInput(start, late)),
              );
            } catch (err) {
              setError(
                err instanceof Error ? err.message : "Could not move the split.",
              );
            }
          }}
        >
          <h3>{initial.title}</h3>
          <fieldset className="split-fields" disabled={busy}>
            {dateField}
            {startField}
            {lateField}
          </fieldset>
          {visitIds.size > 0 && (
            <p>
              {visitIds.size === 1 ? "1 visit moves" : `${visitIds.size} visits move`}{" "}
              with the split.
            </p>
          )}
          {bookedCount > 0 && (
            <p>
              {bookedCount === 1
                ? "1 visit has a booking."
                : `${bookedCount} visits have bookings.`}{" "}
              Confirmed booking times stay as entered.
            </p>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <footer>
            <button type="button" disabled={busy} onClick={close}>
              Cancel
            </button>
            <button type="submit" className="primary" disabled={busy}>
              Move split
            </button>
          </footer>
        </form>
      </Dialog>
    );
  }

  if (confirm) {
    const deleting = confirm.kind === "delete";
    const removing = confirm.kind === "path";
    const keepsShared =
      paths.some(hasAssignments) || initial?.paths.some(hasAssignments);
    return (
      <Dialog title={titleText} onClose={close}>
        <div className="form split-editor" aria-busy={busy}>
          <h3>
            {deleting
              ? "Delete this split?"
              : removing
                ? `Remove ${confirm.path.name.trim() || "this path"}?`
                : "Change the split time?"}
          </h3>
          {deleting && keepsShared && (
            <p>
              The split’s visits will return to the shared itinerary. Its
              travelers will stay on the trip.
            </p>
          )}
          {removing && (
            <p>
              Visits on this path will return to the shared itinerary. Travelers
              on this path will become unassigned.
            </p>
          )}
          {confirm.kind === "time" && (
            <>
              <p>
                These visits are outside the new time window and will return to
                the shared itinerary.
              </p>
              <ul className="split-released">
                {confirm.releasedIds.map((id) => (
                  <li key={id}>{visitName(id)}</li>
                ))}
              </ul>
            </>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <footer>
            <button
              type="button"
              disabled={busy}
              autoFocus
              onClick={() => {
                setError("");
                setConfirm(null);
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className={deleting ? "confirm-delete" : "primary"}
              disabled={busy}
              onClick={() => {
                if (confirm.kind === "delete") void deleteSplit();
                else if (confirm.kind === "path") removePath(confirm.path.id);
                else void save(confirm.next);
              }}
            >
              {deleting
                ? "Confirm deletion"
                : removing
                  ? "Confirm removal"
                  : "Change split time"}
            </button>
          </footer>
        </div>
      </Dialog>
    );
  }

  const editor = (
    <form
      className="form split-editor"
      onSubmit={submit}
      noValidate
      aria-busy={busy}
    >
      <fieldset className="split-fields" disabled={busy}>
        <label>
          <RequiredLabel>Split name</RequiredLabel>
          <input
            data-autofocus
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        {dateField}
        <div className="fields">
          {startField}
          <label>
            <RequiredLabel>End time</RequiredLabel>
            <input
              type="time"
              required
              value={end}
              onChange={(event) => setEnd(event.target.value)}
            />
          </label>
        </div>
        {lateField}
        <section
          className="split-section"
          aria-labelledby={idPrefix + "-paths"}
        >
          <h3 id={idPrefix + "-paths"}>Paths</h3>
          {paths.length === 2 && <p>A split needs at least two paths.</p>}
          {paths.map((path, index) => (
            <div className="split-path" key={path.id}>
              <label>
                <RequiredLabel>Path {index + 1} name</RequiredLabel>
                <input
                  required
                  value={path.name}
                  onChange={(event) => {
                    const name = event.target.value;
                    setPaths((current) =>
                      current.map((entry) =>
                        entry.id === path.id ? { ...entry, name } : entry,
                      ),
                    );
                  }}
                />
              </label>
              <div className="buttons">
                <button
                  type="button"
                  disabled={index === 0}
                  aria-label={`Move left: ${path.name.trim() || `path ${index + 1}`}`}
                  onClick={() => reorderPath(index, -1)}
                >
                  Move left
                </button>
                <button
                  type="button"
                  disabled={index === paths.length - 1}
                  aria-label={`Move right: ${path.name.trim() || `path ${index + 1}`}`}
                  onClick={() => reorderPath(index, 1)}
                >
                  Move right
                </button>
                <button
                  type="button"
                  disabled={paths.length <= 2}
                  aria-label={`Remove path: ${path.name.trim() || `path ${index + 1}`}`}
                  onClick={() => {
                    setError("");
                    if (hasAssignments(path))
                      setConfirm({ kind: "path", path });
                    else removePath(path.id);
                  }}
                >
                  Remove path
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            className="outline-new"
            onClick={() => {
              const path = blankPath();
              setPaths((current) => [...current, path]);
            }}
          >
            <Plus size={15} aria-hidden="true" /> Add path
          </button>
        </section>
        <section
          className="split-section"
          aria-labelledby={idPrefix + "-travelers"}
        >
          <h3 id={idPrefix + "-travelers"}>Travelers</h3>
          {travelers.map((person) =>
            assignment("travelerIds", person.id, person.name),
          )}
          <div className="split-inline">
            <label>
              Traveler name
              <input
                value={travelerName}
                onChange={(event) => setTravelerName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    addTraveler();
                  }
                }}
              />
            </label>
            <button
              type="button"
              className="outline-new"
              onClick={addTraveler}
              disabled={!travelerName.trim()}
            >
              Add traveler
            </button>
          </div>
        </section>
        <section
          className="split-section"
          aria-labelledby={idPrefix + "-visits"}
        >
          <h3 id={idPrefix + "-visits"}>Visits</h3>
          {eligibleVisits.map((visit) => {
            const fields = clockFields(visit.time);
            return assignment(
              "visitIds",
              visit.id,
              visitName(visit.id),
              `${timeLabel(fields.time)}–${timeLabel(fields.endTime)}`,
            );
          })}
          {eligibleVisits.length === 0 && (
            <p>No standalone visits fit within these times.</p>
          )}
          {time && releasedIds.length > 0 && (
            <p role="status">
              Review the visits that fall outside these times when you save.
            </p>
          )}
        </section>
      </fieldset>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <footer>
        <button type="submit" className="primary" disabled={busy}>
          Save split
        </button>
      </footer>
    </form>
  );

  return (
    <Dialog
      title={titleText}
      onClose={close}
      headerActions={onDelete && (
        <button
          type="button"
          className="danger"
          disabled={busy}
          onClick={() => {
            setError("");
            setConfirm({ kind: "delete" });
          }}
        >
          <Trash2 size={16} aria-hidden="true" /> Delete split
        </button>
      )}
    >
      {editor}
    </Dialog>
  );
}

function formatInputTime(minutes: number) {
  return [Math.floor(minutes / 60) % 24, minutes % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

function clockInput(clock: string, late: boolean) {
  return late ? String(Number(clock.slice(0, 2)) + 24) + clock.slice(2) : clock;
}

function localRange(
  date: string,
  start: string,
  end: string,
  late: boolean,
  trip: Trip,
) {
  if (
    !isCalendarDate(date) ||
    !start ||
    !end ||
    start === end ||
    (late && end < start)
  )
    return null;
  try {
    const startClock = clockInput(start, late);
    return makeRange(
      date,
      startClock,
      clockInput(end, late),
      zoneForClock(trip, date, startClock),
    );
  } catch {
    return null;
  }
}
