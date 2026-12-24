"use client";

import { useState } from "react";
import { type ItemDraft, type PlacedActivity, timeOverlaps, travelerNames } from "@/lib/model";
import { canUnplan } from "@/lib/planning";
import { savedDetails } from "../library/activityDetails";
import { EditProblem } from "../library/ActivityFields";
import { NameHeading } from "../library/NameHeading";
import { PanelHeader } from "../library/PanelHeader";
import { useOpenWindow } from "../ui/DetailLine";
import { lookOf } from "../ui/items";
import { RemoveDialog } from "../ui/RemoveDialog";
import { InsideQuestion } from "../visits/InsideQuestion";
import { useParents } from "../visits/useParents";
import { VisitLines, type VisitWindowName } from "../visits/VisitLines";
import type { Planner } from "./usePlanner";
import type { PlacedTarget } from "./useVisitPanels";

/** Something on the itinerary. It always shows the plan as it is, and saves one line at a time. */
export function PlacedPanel({
  planner,
  target,
  entry,
}: {
  planner: Planner;
  target: PlacedTarget;
  entry: PlacedActivity;
}) {
  const {
    add,
    changeVisit,
    colors,
    disabled,
    edit,
    edits,
    keepQuick,
    labels,
    panels,
    removeVisit,
    renderInterest,
    report,
    show,
    travelerId,
    trip,
  } = planner;
  const { id, title } = entry;
  const window = useOpenWindow<VisitWindowName>(target.open, panels.settled);
  const [removing, setRemoving] = useState(false);
  const [emptying, setEmptying] = useState(false);
  const { inside } = useParents(trip, id);
  const quick = !!entry.itineraryOnly;
  const choice = entry.kind === "visit" && !!entry.options;
  const activity = choice ? undefined : edits.find(entry.activityId);
  const details = activity && savedDetails(trip, activity, edits);

  /** Saves a change that has no window of its own to show an error in. */
  const change = (item: ItemDraft) =>
    void changeVisit(item, trip).catch((e: unknown) => report("change " + title, e));
  function changeHolds(holds: boolean) {
    if (holds)
      change({
        ...entry,
        kind: "visit",
        holds,
        time: entry.time ?? "09:00",
        endTime: entry.endTime ?? "10:00",
      });
    else if (inside.some(canUnplan)) setEmptying(true);
    else change({ ...entry, holds: undefined });
  }
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label={title}
      data-entry={id}
      className="activity-panel visit-panel"
    >
      <PanelHeader
        title={
          <NameHeading
            name={details?.values.title.trim() || title}
            kind={lookOf(entry)}
            subcategory={entry.subcategory}
            colors={colors}
            disabled={disabled}
            rename={(name) => {
              if (details) details.change({ title: name });
              else if (name.trim()) change({ ...entry, title: name });
            }}
          />
        }
        close={() => panels.switchTo()}
        disabled={disabled}
      />
      <div className="form">
        <div className="panel-inputs">
          <VisitLines
            trip={trip}
            item={entry}
            placed={entry}
            details={quick ? undefined : details}
            travelerId={travelerId}
            window={window}
            unsaved={target.unsaved}
            base={target.base}
            disabled={disabled}
            save={(item, base) =>
              changeVisit(item, base, {
                shown: window.close,
                reopen: () => panels.switchTo({ kind: "placed", id, open: window.name, unsaved: item, base }),
              })
            }
            changeHolds={changeHolds}
            renderInterest={renderInterest}
            openEntry={edit}
            addInside={() => add(entry.date, undefined, "activity", id)}
            separate={(mode) => {
              const split = trip.splits.find((s) =>
                trip.visits.some((v) => v.id === id && timeOverlaps(s.time, v.time)),
              );
              show({ kind: "split", base: trip, fromVisit: id, mode, splitId: split?.id });
            }}
            keepQuick={() => void keepQuick(entry)}
            remove={() => setRemoving(true)}
          />
        </div>
        {activity && <EditProblem activity={activity} edits={edits} busy={disabled} />}
      </div>
      {emptying && (
        <InsideQuestion
          inside={inside}
          close={() => setEmptying(false)}
          answer={(answer) => {
            setEmptying(false);
            change({ ...entry, holds: undefined, inside: answer });
          }}
        />
      )}
      {removing && (
        <RemoveDialog
          name={title}
          verb={quick ? "Delete" : "Remove"}
          busy={disabled}
          close={() => setRemoving(false)}
          remove={async () => {
            // The panel leaves the screen while this saves, so its question goes first.
            setRemoving(false);
            await removeVisit(entry);
          }}
        >
          {entry.kind === "visit" && entry.unusualAttendance && (
            <p>Removes the linked visit for {travelerNames(trip, entry.attendeeIds, undefined, labels)}.</p>
          )}
          {inside.length > 0 && <p>The activities inside stay on the calendar.</p>}
          {quick && <p>It isn’t saved anywhere else.</p>}
          {entry.booked && <p>Your booking won’t be canceled.</p>}
        </RemoveDialog>
      )}
    </section>
  );
}
