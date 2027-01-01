"use client";

import { UserPlus } from "lucide-react";
import { localEndpoint, newRow, periodLabel } from "@/lib/model";
import { planSeparately } from "@/lib/planning";
import { VisitsOneByOne, VisitsTogether } from "./NewPlanVisits";
import { type Companions, companions, visitsInside } from "./planChoices";
import { GuestField, People, PeriodFields, PlanDialog } from "./SeparatePlansParts";
import type { SeparatePlansFormState } from "./useSeparatePlansForm";
import { sure } from "@/lib/sure";

function Joining({ form, who }: { form: SeparatePlansFormState; who: Companions }) {
  const { fill, mine, names, people, selfId, viewer, viewerName } = form;
  const { available, chosen, existing, rest } = who;
  return (
    <div>
      <strong>Who’s joining {mine ? "you" : viewerName}?</strong>
      <People
        people={available}
        selected={chosen}
        fixed={viewer.id}
        self={selfId}
        onChange={(joining) => fill({ joining })}
      />
      <small>
        {rest.length
          ? (existing ? "Staying together" : "Original plan") + " · " + names(rest)
          : people.length < 2
            ? "Add a traveler to start planning separately."
            : "Leave at least one other traveler in the current plan."}
      </small>
    </div>
  );
}

function AddGuest({ form: { change, draft, fill, people, trip } }: { form: SeparatePlansFormState }) {
  return draft.addingGuest ? (
    <GuestField
      people={people}
      name={draft.guestName}
      setName={(guestName) => fill({ guestName })}
      add={(name) => change({ type: "guest", guest: { ...newRow(trip), name } })}
    />
  ) : (
    <button type="button" className="activity-link" onClick={() => fill({ addingGuest: true })}>
      <UserPlus size={16} />
      Add a traveler
    </button>
  );
}

export function NewPlan({ form }: { form: SeparatePlansFormState }) {
  const { change, draft, fromVisit, label, mine, names, saving, time, trip, viewer, viewerName, visit } =
    form;
  const { action, choices, guests, keepBookings } = draft;
  const who = companions(form);
  const { chosen, existing, mismatch, rest } = who;
  const visits = visitsInside(form);
  return (
    <PlanDialog
      form={form}
      title="Plan separately"
      confirm={mine ? "Plan separately" : "Create " + viewerName + "’s plan"}
      submit={saving(
        () =>
          planSeparately(trip, {
            time: sure(time),
            joining: chosen,
            guests,
            forId: viewer.id,
            action,
            choices,
            keepBookings,
            fromVisit,
          }),
        "Separate plans · " + names(chosen),
      )}
      disabled={!time || !!mismatch || !rest.length}
    >
      <PeriodFields form={form} />
      {existing && mismatch && (
        <div>
          These times overlap separate plans.
          <button
            className="activity-link"
            onClick={() =>
              change({
                type: "period",
                start: localEndpoint(existing.time.start),
                end: localEndpoint(existing.time.end),
              })
            }
          >
            Use {periodLabel(existing.time)}
          </button>
        </div>
      )}
      <Joining form={form} who={who} />
      {who.first && <AddGuest form={form} />}
      {visit && (
        <div>
          <strong>{label(visit.id)}</strong>
          <small>Goes with · {names(chosen)}</small>
        </div>
      )}
      <VisitsTogether form={form} visits={visits} />
      <VisitsOneByOne form={form} visits={visits} />
    </PlanDialog>
  );
}
