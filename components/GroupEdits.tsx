import { useMemo, useState, type ReactNode } from "react";
import { CheckSquare, Clock3, Copy, CalendarDays, Trash2, Pencil } from "lucide-react";
import { addDays, formatDate, MAX_SUGGESTED_DURATION, type Trip } from "@/lib/model";
import { CloudConflictError } from "@/lib/cloud";
import {
  EditConflict,
  changeSelection,
  editActivities,
  selectionScope,
  personalEdit,
  type ActivityChanges,
  type GroupAction,
} from "@/lib/planning";
import { Dialog, categoryNames } from "./Forms";
import { subcategories } from "./itemIcons";
import type { Selection, Task } from "./selection";
import { changeReview } from "./changeReview";

export function SelectButton({ selection, disabled }: { selection: Selection; disabled: boolean }) {
  return (
    <button
      className="outline-new select-plans"
      aria-label="Select"
      title="Select"
      disabled={disabled}
      aria-pressed={selection.active}
      aria-description="⌘ or Ctrl-click to toggle. Shift-click for a range."
      data-hint="⌘/Ctrl-click to toggle · Shift-click for a range"
      onClick={selection.active ? selection.cancel : selection.begin}
    >
      <CheckSquare size={15} />
    </button>
  );
}

const verbs = {
  move: "Move to day",
  shift: "Shift time",
  duplicate: "Duplicate",
  remove: "Remove",
  edit: "Edit activities",
};
export function SelectionBar({
  selection,
  order,
  disabled,
}: {
  selection: Selection;
  order?: string[];
  disabled: boolean;
}) {
  if (!selection.active) return null;
  const count = selection.ids.length;
  function action(task: Task, icon: ReactNode) {
    return (
      <button
        className="activity-link ag-hint"
        aria-label={verbs[task]}
        data-hint={verbs[task]}
        disabled={disabled || !count}
        onClick={() => selection.open(task)}
      >
        {icon}
        <span>{verbs[task]}</span>
      </button>
    );
  }
  return (
    <div className="selection-bar" role="group" aria-label="Selection actions">
      <strong role="status">{count} selected</strong>
      {order && (
        <button className="activity-link" disabled={!order.length} onClick={() => selection.selectAll(order)}>
          Select all shown
        </button>
      )}
      <button className="activity-link" disabled={!count} onClick={() => selection.selectAll([])}>
        Clear
      </button>
      {order ? (
        action("edit", <Pencil size={15} />)
      ) : (
        <>
          {action("move", <CalendarDays size={15} />)}
          {action("shift", <Clock3 size={15} />)}
          {action("duplicate", <Copy size={15} />)}
          {action("remove", <Trash2 size={15} />)}
        </>
      )}
      <button className="activity-link" onClick={selection.cancel}>
        Cancel
      </button>
    </div>
  );
}

function Lines({ title, rows }: { title?: string; rows: string[] }) {
  if (!rows.length) return null;
  return (
    <div className="change-lines">
      {title && <strong>{title}</strong>}
      <ul>
        {rows.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
export type Review = ReturnType<typeof changeReview>;
export function Impact({ review }: { review: Review }) {
  return (
    <>
      {!!review.bookings.length && (
        <div className="group-warning">
          <Lines title="Confirmed bookings" rows={review.bookings} />
          <strong>External reservations won’t change.</strong>
        </div>
      )}
      {!!review.overlaps.length && (
        <div className="group-warning">
          <Lines title="Overlapping plans" rows={review.overlaps} />
        </div>
      )}
      <Lines title="Overnight changes" rows={review.nights} />
      <Lines title="Connections" rows={review.connections} />
      <Lines title="Itinerary changes" rows={review.rows} />
    </>
  );
}
export function ConfirmChange({
  review,
  button,
  disabled,
  close,
  submit,
  error,
  remove = false,
}: {
  review?: Review;
  button: string;
  disabled: boolean;
  close: () => void;
  submit: () => void;
  error?: string;
  remove?: boolean;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const booked = !!review?.bookings.length;
  return (
    <footer>
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
      {booked && (
        <label className="check">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          I’ve reviewed the booking changes
        </label>
      )}
      <button type="button" onClick={close}>
        Cancel
      </button>
      <button
        type="button"
        className={remove ? "confirm-delete" : "primary"}
        onClick={submit}
        disabled={disabled || (booked && !confirmed)}
      >
        {review?.overlaps.length ? "Keep overlap" : button}
      </button>
    </footer>
  );
}

type EditProps = {
  base: Trip;
  ids: string[];
  busy: boolean;
  close: () => void;
  save: (next: Trip, label: string, guard: string[]) => Promise<void>;
  error: string;
};
function ActivityChangesForm({ base, ids, busy, close, save, error }: EditProps) {
  const [fields, set] = useState<ActivityChanges>({});
  const activities = base.activities.filter((a) => ids.includes(a.id));
  const kinds = new Set(activities.map((a) => a.kind));
  const kind = fields.category ?? (kinds.size === 1 ? activities[0].kind : undefined);
  const general = activities.some((a) => fields.category && a.kind !== fields.category && a.subcategory);
  const next = useMemo(() => {
    try {
      return editActivities(base, ids, fields);
    } catch {
      return;
    }
  }, [base, ids, fields]);
  const valid = next && personalEdit(base, next, "Activities");
  const text = (key: "region" | "subRegion", label: string, choices: string[]) => (
    <div>
      <label>
        {label}
        <input
          list={"group-" + key}
          placeholder={fields[key] === undefined ? "Keep current" : "Clear value"}
          value={fields[key] ?? ""}
          onChange={(e) => set({ ...fields, [key]: e.target.value || undefined })}
          disabled={fields[key] === ""}
        />
      </label>
      <datalist id={"group-" + key}>
        {choices.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </datalist>
      <label className="check clear-choice">
        <input
          type="checkbox"
          aria-label={"Clear " + label.toLowerCase()}
          checked={fields[key] === ""}
          onChange={(e) => set({ ...fields, [key]: e.target.checked ? "" : undefined })}
        />{" "}
        Clear {label.toLowerCase()}
      </label>
    </div>
  );
  return (
    <Dialog title={"Edit " + ids.length + (ids.length === 1 ? " activity" : " activities")} onClose={close}>
      <div className="form group-edit">
        <div className="group-body" inert={busy}>
          <details>
            <summary>Selected activities · {ids.length}</summary>
            <Lines rows={activities.map((a) => a.name)} />
          </details>
          <div className="fields">
            <label>
              Category
              <select
                data-autofocus
                aria-label="Category"
                value={fields.category ?? ""}
                onChange={(e) =>
                  set({
                    ...fields,
                    category: (e.target.value as ActivityChanges["category"]) || undefined,
                    subcategory: undefined,
                  })
                }
              >
                <option value="">Keep current</option>
                <option value="activity">{categoryNames.activity}</option>
                <option value="food">{categoryNames.food}</option>
              </select>
            </label>
            <label>
              Subcategory
              <select
                aria-label="Subcategory"
                value={fields.subcategory ?? "keep"}
                onChange={(e) =>
                  set({ ...fields, subcategory: e.target.value === "keep" ? undefined : e.target.value })
                }
              >
                <option value="keep">{general ? "General if changed" : "Keep current"}</option>
                <option value="">General</option>
                {kind && subcategories[kind].map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          </div>
          {!kind && <p>Choose a category to see its subcategories.</p>}
          {general && fields.subcategory === undefined && (
            <p>Changing category resets that activity’s subcategory to General.</p>
          )}
          {base.categories.length > 0 && (
            <label>
              Add custom category
              <select
                value={fields.customCategory ?? ""}
                onChange={(e) => set({ ...fields, customCategory: e.target.value || undefined })}
              >
                <option value="">Keep current</option>
                {base.categories.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="fields">
            {text(
              "region",
              "Region",
              base.regions.map((r) => r.name),
            )}
            {text("subRegion", "Subregion", [
              ...new Set(base.activities.flatMap((a) => (a.subRegion ? [a.subRegion] : []))),
            ])}
          </div>
          <label>
            Suggested duration (minutes)
            <input
              type="number"
              min={1}
              max={MAX_SUGGESTED_DURATION}
              value={fields.duration ?? ""}
              disabled={fields.duration === null}
              placeholder={fields.duration === null ? "60" : "Keep current"}
              onChange={(e) =>
                set({ ...fields, duration: e.target.value ? Number(e.target.value) : undefined })
              }
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={fields.duration === null}
              onChange={(e) => set({ ...fields, duration: e.target.checked ? null : undefined })}
            />{" "}
            Use the one-hour default
          </label>
          <p>Existing visits keep their times, notes and bookings.</p>
        </div>
        <ConfirmChange
          button="Apply changes"
          disabled={busy || !valid}
          close={close}
          error={!next ? "Use 1 to 1,439 whole minutes." : error}
          submit={() => next && save(next, "Edit " + ids.length + " activities", ids)}
        />
      </div>
    </Dialog>
  );
}

function PlanChanges({
  task,
  base,
  ids,
  busy,
  close,
  save,
  error,
}: EditProps & { task: Exclude<Task, "edit"> }) {
  const scope = useMemo(() => selectionScope(base, ids), [base, ids]);
  const [day, setDay] = useState(() =>
    scope.firstDay < base.endDate ? addDays(scope.firstDay, 1) : base.startDate,
  );
  const [minutes, setMinutes] = useState("30");
  const [direction, setDirection] = useState(1);
  const [unschedule, setUnschedule] = useState(false);
  const proposal = useMemo(() => {
    if (task === "shift" && Number(minutes) <= 0)
      return { problem: "Enter a positive number of whole minutes." };
    const action: GroupAction =
      task === "shift"
        ? { kind: task, minutes: direction * Number(minutes) }
        : task === "remove"
          ? { kind: task, unschedule }
          : { kind: task, date: day };
    try {
      const next = changeSelection(base, ids, action);
      return { next, review: changeReview(base, next) };
    } catch (e) {
      return { problem: e instanceof Error ? e.message : "Review this change." };
    }
  }, [base, ids, task, minutes, direction, day, unschedule]);
  const { next, review, problem } = proposal;
  const count = scope.ids.size;
  const label = verbs[task] + " · " + count + (count === 1 ? " item" : " items");
  return (
    <Dialog title={label} onClose={close}>
      <div className="form group-edit">
        <div className="group-body" inert={busy}>
          {(task === "move" || task === "duplicate") && (
            <label>
              First day{task === "duplicate" ? " of copies" : ""}
              <input
                data-autofocus
                type="date"
                min={base.startDate}
                max={base.endDate}
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </label>
          )}
          {task === "shift" && (
            <div className="fields">
              <label>
                Shift
                <select
                  data-autofocus
                  value={direction}
                  onChange={(e) => setDirection(Number(e.target.value))}
                >
                  <option value={-1}>Earlier</option>
                  <option value={1}>Later</option>
                </select>
              </label>
              <label>
                Minutes
                <input type="number" min={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
              </label>
            </div>
          )}
          {task === "move" && (
            <p>Plans start on {formatDate(scope.firstDay)}. Their spacing and durations stay the same.</p>
          )}
          {task === "duplicate" && (
            <p>Copies have independent schedules. Bookings, references and seats stay on the originals.</p>
          )}
          {task === "remove" && (
            <p>
              This removes itinerary entries and their visit notes. Saved activities stay in the collection.
            </p>
          )}
          {!!scope.blocks.length && (
            <p>
              Includes {scope.visits.filter((v) => v.regionBlockId && scope.ids.has(v.regionBlockId)).length}{" "}
              timed visits inside outings. Possible stops follow their outing.
            </p>
          )}
          {!!scope.splits.length &&
            (task === "remove" ? (
              <>
                <p>
                  Ending separate plans keeps visits together on the agenda. Linked visits, alternatives and
                  confirmed bookings always stay.
                </p>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={unschedule}
                    onChange={(e) => setUnschedule(e.target.checked)}
                  />{" "}
                  Also remove separate unbooked activities
                </label>
              </>
            ) : (
              <p>Includes every path, even those outside your view. Each visit counts once.</p>
            ))}
          {review && <Impact review={review} />}
        </div>
        <ConfirmChange
          key={[day, minutes, direction, unschedule].join()}
          review={review}
          disabled={busy || !next}
          close={close}
          submit={() => next && save(next, label, [...scope.ids])}
          error={problem || error}
          remove={task === "remove"}
          button={
            task === "remove"
              ? "Remove from itinerary"
              : task === "duplicate"
                ? "Duplicate plans"
                : "Apply changes"
          }
        />
      </div>
    </Dialog>
  );
}

export function GroupEdits({
  selection,
  busy,
  onSave,
}: {
  selection: Selection;
  busy: boolean;
  onSave: (next: Trip, base: Trip, label: string, guard: string[]) => Promise<void>;
}) {
  const { task, base, error = "", conflict } = selection.review!;
  const props: EditProps = {
    base,
    ids: selection.ids,
    busy: busy || !!conflict,
    close: () => {
      if (!busy) {
        if (conflict) selection.cancel();
        else selection.close();
      }
    },
    error,
    save: async (next, label, guard) => {
      selection.failure();
      try {
        await onSave(next, base, label, guard);
      } catch (e) {
        if (e instanceof CloudConflictError || e instanceof EditConflict)
          selection.failure(
            "Another traveler changed this plan. Cancel and select again to review the latest version.",
            true,
          );
        else selection.failure(saveError(e));
      }
    },
  };
  return (
    <div
      onChangeCapture={() => {
        if (error && !conflict) selection.failure();
      }}
    >
      {task === "edit" ? <ActivityChangesForm {...props} /> : <PlanChanges task={task} {...props} />}
    </div>
  );
}

export function saveError(error: unknown) {
  if (error instanceof DOMException && error.name === "QuotaExceededError")
    return "This device is out of storage. Free up space and try again.";
  return error instanceof Error ? error.message : "Could not save. Try again.";
}
