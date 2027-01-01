"use client";

import { localEndpoint, type SeparatePlans } from "@/lib/model";
import { arrangePlans, moveSeparatePlans, visitsInSeparatePlans } from "@/lib/planning";
import { PlanGrid } from "./PlanGrid";
import { PeriodFields, PlanDialog } from "./SeparatePlansParts";
import type { Clock } from "./separatePlansDraft";
import type { SeparatePlansFormState } from "./useSeparatePlansForm";
import { sure } from "@/lib/sure";

const same = (a: Clock, b: Clock) => a.date === b.date && a.time === b.time;

export function EditPlans({ form, initial }: { form: SeparatePlansFormState; initial: SeparatePlans }) {
  const { change, draft, fill, saving, time, trip } = form;
  const { carry, end, groups, start } = draft;
  const inside = visitsInSeparatePlans(trip, initial).length;
  const alone = groups.filter((ids) => ids.length).length < 2;
  const moved = !same(start, localEndpoint(initial.time.start));

  function arrange() {
    const base = moved && carry ? moveSeparatePlans(trip, initial.id, start.date, start.time) : trip;
    const { time: shifted } = sure(base.separatePlans.find((s) => s.id === initial.id));
    const kept = same(start, localEndpoint(shifted.start)) && same(end, localEndpoint(shifted.end));
    return arrangePlans(base, initial.id, groups, kept ? shifted : sure(time));
  }

  return (
    <PlanDialog
      form={form}
      title="Separate plans"
      confirm="Save changes"
      submit={saving(arrange, "Separate plans updated")}
      disabled={!time || alone}
    >
      <PeriodFields form={form} />
      {inside > 0 && (
        <label className="check">
          <input type="checkbox" checked={carry} onChange={() => change({ type: "carry" })} />
          Move what’s inside along
        </label>
      )}
      <PlanGrid form={form} initial={initial} />
      <button
        type="button"
        className="activity-link plan-remove"
        onClick={() => fill({ mode: "end", error: "" })}
      >
        End separate plans
      </button>
    </PlanDialog>
  );
}
