"use client";

import { useState } from "react";
import { localEndpoint, type Split } from "@/lib/model";
import { arrangePlans, moveSplit, splitVisits } from "@/lib/planning";
import { PlanGrid } from "./PlanGrid";
import { PeriodFields, PlanDialog } from "./SplitParts";
import type { SplitFormState } from "./useSplitForm";

type Clock = SplitFormState["start"];
const instant = ({ date, time }: Clock) => Date.parse(`${date}T${time}Z`);
const same = (a: Clock, b: Clock) => a.date === b.date && a.time === b.time;

function useCarriedPeriod(form: SplitFormState, initial: Split) {
  const { end, setEnd, setStart, start } = form;
  const [carry, setCarry] = useState(splitVisits(form.trip, initial).length > 0);
  const [length, setLength] = useState(instant(end) - instant(start));
  const measure = (from: Clock, to: Clock) => {
    const next = instant(to) - instant(from);
    if (next > 0) setLength(next);
  };
  return {
    carry,
    toggle: () => {
      setCarry(!carry);
      measure(start, end);
    },
    fields: {
      ...form,
      setEnd: (next: Clock) => {
        setEnd(next);
        measure(start, next);
      },
      setStart: (next: Clock) => {
        setStart(next);
        if (!carry || Number.isNaN(instant(next))) return;
        const [date, time] = new Date(instant(next) + length).toISOString().split("T");
        setEnd({ ...end, date: date!, time: time!.slice(0, 5) });
      },
    },
  };
}

export function EditPlans({ form, initial }: { form: SplitFormState; initial: Split }) {
  const { end, saving, setError, setMode, start, time, trip } = form;
  const [groups, setGroups] = useState(() => initial.paths.map((p) => p.travelerIds));
  const { carry, fields, toggle } = useCarriedPeriod(form, initial);
  const inside = splitVisits(trip, initial).length;
  const alone = groups.filter((ids) => ids.length).length < 2;
  const moved = !same(start, localEndpoint(initial.time.start));

  function arrange() {
    const base = moved && carry ? moveSplit(trip, initial.id, start.date, start.time) : trip;
    const { time: shifted } = base.splits.find((s) => s.id === initial.id)!;
    const kept = same(start, localEndpoint(shifted.start)) && same(end, localEndpoint(shifted.end));
    return arrangePlans(base, initial.id, groups, kept ? shifted : time!);
  }

  return (
    <PlanDialog
      form={form}
      title="Separate plans"
      confirm="Save changes"
      submit={saving(arrange, "Separate plans updated")}
      disabled={!time || alone}
    >
      <PeriodFields form={fields} />
      {inside > 0 && (
        <label className="check">
          <input type="checkbox" checked={carry} onChange={toggle} />
          Move what’s inside along
        </label>
      )}
      <PlanGrid form={form} initial={initial} groups={groups} setGroups={setGroups} />
      <button
        type="button"
        className="activity-link plan-remove"
        onClick={() => {
          setMode("end");
          setError("");
        }}
      >
        End separate plans
      </button>
    </PlanDialog>
  );
}
