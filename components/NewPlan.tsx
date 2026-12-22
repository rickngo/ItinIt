"use client";

import { UserPlus } from "lucide-react";
import { fitsSplit, localEndpoint, newRow, pathFor, timeOverlaps } from "@/lib/model";
import { affectedVisits, planSeparately } from "@/lib/planning";
import type { VisitAction } from "@/lib/planning";
import { GuestEntry, People, PeriodFields, PlanDialog, periodLabel } from "./SplitParts";
import type { SplitFormState } from "./useSplitForm";

const actions = {
  fresh: "Start fresh",
  shared: "Keep shared",
  copy: "Make a copy",
  take: "Take into this plan",
};

/** Starts separate plans, for the first time or from an existing one. */
export function NewPlan({ form }: { form: SplitFormState }) {
  const {
    action,
    addOpen,
    choices,
    fromVisit,
    guests,
    joining,
    keep,
    label,
    labels,
    mine,
    names,
    pending,
    people,
    saving,
    selfId,
    setAction,
    setAddOpen,
    setChoices,
    setEnd,
    setGuests,
    setJoining,
    setKeep,
    setPending,
    setStart,
    time,
    trip,
    viewer,
    visit,
  } = form;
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
  return (
    <PlanDialog
      form={form}
      title="Plan separately"
      confirm={confirm}
      submit={saving(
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
      )}
      disabled={!time || !!mismatch || !rest.length}
    >
      <PeriodFields form={form} />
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
          <GuestEntry
            people={people}
            name={pending}
            setName={setPending}
            add={(name) => setGuests([...guests, { ...newRow(trip), name }])}
          />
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
    </PlanDialog>
  );
}
