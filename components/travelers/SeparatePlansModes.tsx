"use client";

import { fitsSeparatePlans, periodLabel, samePeople, type SeparatePlans, type TimedVisit } from "@/lib/model";
import { changeAttendance, isQuickItem, removePlan } from "@/lib/planning";
import { People, PlanDialog } from "./SeparatePlansParts";
import type { SeparatePlansFormState } from "./useSeparatePlansForm";

export function AttendanceDialog({
  form,
  initial,
  visit,
}: {
  form: SeparatePlansFormState;
  initial: SeparatePlans;
  visit: TimedVisit;
}) {
  const { attending, current, fill, label, names, people, saving, selfId, trip, viewer } = form;
  const { mode, selected } = form.draft;
  const copy = mode === "independent";
  const remaining = attending.filter((id) => !selected.includes(id));
  const booked = visit.bookings.length > 0;
  return (
    <PlanDialog
      form={form}
      title={copy ? "Make independent" : "Customize attendance"}
      confirm={copy ? "Create independent visit" : "Save attendance"}
      submit={saving(
        () => changeAttendance(trip, initial.id, visit.id, selected, copy),
        label(visit.id) + (copy ? " · Independent visit for " : " · Attending · ") + names(selected),
      )}
      disabled={!selected.length || (copy && !remaining.length)}
    >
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
          onChange={(selected) => fill({ selected })}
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
      {!fitsSeparatePlans(initial.time, visit.time) && (
        <small>This visit crosses separate plans. Your choice applies to the entire visit.</small>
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
            fill({
              selected: group.length && group.length < attending.length ? group : [viewer.id],
              mode: "independent",
              error: "",
            });
          }}
        >
          Make independent
        </button>
      )}
    </PlanDialog>
  );
}

export function EndPlans({ form, initial }: { form: SeparatePlansFormState; initial: SeparatePlans }) {
  const { fill, label, saving, trip } = form;
  const { unschedule } = form.draft;
  const separate = initial.paths.slice(1);
  const removable = trip.visits.filter(
    (v) =>
      separate.some((path) => path.id === v.pathId) &&
      !v.bookings.length &&
      !v.attendance?.include.length &&
      v.plan.kind === "activity" &&
      !isQuickItem(trip, v),
  );
  return (
    <PlanDialog
      form={form}
      title="End separate plans?"
      confirm="End separate plans"
      submit={saving(
        () => separate.reduce((next, path) => removePlan(next, initial.id, path.id, unschedule), trip),
        "Everyone is together again",
      )}
      cancel={() => fill({ mode: "edit" })}
    >
      <p>Everyone will follow the same itinerary again.</p>
      <label>
        What happens to the visits?
        <select
          value={unschedule ? "library" : "keep"}
          onChange={(e) => fill({ unschedule: e.target.value === "library" })}
        >
          <option value="keep">Keep all visits on the agenda</option>
          {!!removable.length && (
            <option value="library">Return separate unbooked activities to the library</option>
          )}
        </select>
      </label>
      {unschedule && (
        <p>Remove these visits and their visit notes · {removable.map((v) => label(v.id)).join(", ")}</p>
      )}
      <small>Travelers stay on the trip. Confirmed bookings stay on the agenda.</small>
    </PlanDialog>
  );
}
