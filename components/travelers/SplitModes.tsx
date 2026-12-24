"use client";

import { ChevronRight } from "lucide-react";
import { attendees, fitsSplit, samePeople, type Split, type TimedVisit, timeOverlaps } from "@/lib/model";
import {
  changeAttendance,
  changeMembers,
  isQuickItem,
  moveSplit,
  removePlan,
  splitVisits,
} from "@/lib/planning";
import { People, PeriodFields, periodLabel, PlanDialog } from "./SplitParts";
import type { SplitFormState } from "./useSplitForm";

/** Who joins one visit, or who gets a copy of it. */
export function AttendanceDialog({
  form,
  initial,
  visit,
}: {
  form: SplitFormState;
  initial: Split;
  visit: TimedVisit;
}) {
  const {
    attending,
    current,
    label,
    mode,
    names,
    people,
    saving,
    selected,
    selfId,
    setError,
    setMode,
    setSelected,
    trip,
    viewer,
  } = form;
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
    </PlanDialog>
  );
}

/** Everyone’s plans side by side. */
export function PlansPreview({ form, initial }: { form: SplitFormState; initial: Split }) {
  const { current, label, labels, names, onSwitch, planName, selfId, setMode, trip, viewer } = form;
  return (
    <PlanDialog form={form} title="Separate plans">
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
          const links = new Set(rows.flatMap((row) => row.group.slice(0, 1)));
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
    </PlanDialog>
  );
}

/** Moves the plans and their visits to another time. */
export function MovePlans({ form, initial }: { form: SplitFormState; initial: Split }) {
  const { saving, start, trip } = form;
  const rows = splitVisits(trip, initial);
  return (
    <PlanDialog
      form={form}
      title="Move split"
      confirm="Move split"
      submit={saving(() => moveSplit(trip, initial.id, start.date, start.time), "Separate plans moved")}
      disabled={!start.time || !start.date}
    >
      <PeriodFields form={form} />
      <p>
        {rows.length} {rows.length === 1 ? "visit moves" : "visits move"} with the split. Each keeps its
        duration.
      </p>
      {rows.some((v) => v.bookings.length) && <small>Your bookings won’t change.</small>}
    </PlanDialog>
  );
}

/** Ends a plan, and decides what happens to its visits. */
export function RemovePlan({
  form,
  initial,
  path,
}: {
  form: SplitFormState;
  initial: Split;
  path: Split["paths"][number];
}) {
  const { label, planName, saving, setMode, setUnschedule, trip, unschedule } = form;
  const last = initial.paths.length === 2;
  const removable = trip.visits.filter(
    (v) =>
      path.visitIds.includes(v.id) &&
      !v.bookings.length &&
      !v.attendance?.include.length &&
      !v.route &&
      v.plan.kind === "activity" &&
      !isQuickItem(trip, v),
  );
  return (
    <PlanDialog
      form={form}
      title={last ? "End separate plans?" : "Remove separate plan?"}
      confirm={last ? "End separate plans" : "Remove plan"}
      submit={saving(
        () => removePlan(trip, initial.id, path.id, unschedule),
        last ? "Everyone is together again" : "Separate plan removed",
      )}
      cancel={() => setMode("edit")}
    >
      <p>
        {last
          ? "Everyone will follow the same itinerary again."
          : planName(path) + " will return to the original plan. Their visits will be shared with everyone."}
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
    </PlanDialog>
  );
}

/** Changes when the plans run and who is in them. */
export function EditPlans({
  form,
  initial,
  path,
}: {
  form: SplitFormState;
  initial: Split;
  path: Split["paths"][number];
}) {
  const {
    members,
    people,
    planName,
    saving,
    selfId,
    separate,
    setError,
    setMembers,
    setMode,
    setPathId,
    time,
    trip,
  } = form;
  const empty = initial.paths.find(
    (p) =>
      p !== path &&
      p.travelerIds.length &&
      p.travelerIds.every((id) => members.includes(id)) &&
      (p !== initial.paths[0] || path.travelerIds.every((id) => members.includes(id))),
  );
  return (
    <PlanDialog
      form={form}
      title="Edit separate plans"
      confirm="Save changes"
      submit={saving(
        () => changeMembers(trip, initial.id, path.id, members, time!),
        "Separate plans updated",
      )}
      disabled={!time || !members.length || !!empty}
    >
      <PeriodFields form={form} />
      {separate.length > 1 && (
        <label>
          Separate plan
          <select
            value={path.id}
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
            Leave someone in {empty === initial.paths[0] ? "the original plan" : planName(empty) + "’s plan"}.
          </small>
        ) : (
          <small>Travelers who leave return to the original plan. Linked guests stay on their visits.</small>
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
    </PlanDialog>
  );
}
