"use client";

import { useMemo, useState } from "react";
import { addDays, formatDate } from "@/lib/model";
import { changeSelection, type GroupAction, selectionScope } from "@/lib/planning";
import { Dialog } from "../ui/windows/Dialog";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { message } from "../ui/message";
import type { EditProps } from "./ActivityChangesForm";
import { changeReview } from "./changeReview";
import { ConfirmChange, Impact } from "./ConfirmChange";
import type { Task } from "./selection";
import { verbs } from "./SelectionBar";
import { DateInput } from "../ui/fields/DateInput";

export function PlanChanges({
  task,
  base,
  ids,
  busy,
  close,
  save,
  error,
}: EditProps & { task: Exclude<Task, "edit"> }) {
  const labels = useItineraryNames();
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
      return { next, review: changeReview(base, next, labels) };
    } catch (e) {
      return { problem: message(e, "Review this change.") };
    }
  }, [base, ids, task, minutes, direction, day, unschedule, labels]);
  const { next, review, problem } = proposal;
  const losesQuickItems =
    next && base.activities.some((a) => a.itineraryOnly && !next.activities.some((b) => b.id === a.id));
  const count = scope.ids.size;
  const label = verbs[task] + " · " + count + (count === 1 ? " item" : " items");
  return (
    <Dialog title={label} onClose={close}>
      <div className="form group-edit">
        <div className="group-body" inert={busy}>
          {(task === "move" || task === "duplicate") && (
            <label>
              First day{task === "duplicate" ? " of copies" : ""}
              <DateInput
                data-autofocus
                min={base.startDate}
                max={base.endDate}
                value={day}
                onChange={setDay}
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
              Activities stay in your library.
              {losesQuickItems && " Quick items are deleted."}
            </p>
          )}
          {!!scope.visits.some((v) => v.holds) && (
            <p>
              Includes {scope.visits.filter((v) => v.parentId && scope.ids.has(v.parentId)).length} timed
              visits inside parent activities. Possible stops follow along.
            </p>
          )}
          {!!scope.separatePlans.length &&
            (task === "remove" ? (
              <>
                <p>
                  Ending separate plans keeps visits together on the agenda. Linked visits, options and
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
