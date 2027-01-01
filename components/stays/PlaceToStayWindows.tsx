"use client";

import { CalendarPlus } from "lucide-react";
import { type ActivityId, type SavedActivity } from "@/lib/model";
import { changePlaceToStay, compareWith } from "@/lib/planning";
import { quoteFromPlace } from "@/lib/stays";
import { type ActivityDetails, useDetailsDraft } from "../library/activityDetails";
import { ActivityField } from "../library/ActivityFields";
import { usePlacePick } from "../library/usePlacePick";
import { DetailAction } from "../ui/windows/DetailAction";
import { EditWindow } from "../ui/windows/EditWindow";
import { blankItem } from "../ui/items";
import { type StayWindowProps, useStayDraft } from "./stayPlan";
import { sure } from "@/lib/sure";

type Schedule = (kind: "check-in" | "check-out", time?: string) => void;

export function TimesWindow({
  details,
  schedule,
  ...props
}: StayWindowProps & {
  details: ActivityDetails;
  schedule?: Schedule;
}) {
  const draft = useStayDraft(props);
  const shared = useDetailsDraft(details);
  const { stay, change, trip } = draft;
  const hours = shared.source.values(details.activity);
  const field = (name: "policyIn" | "policyOut") => (
    <ActivityField trip={details.trip} activity={details.activity} edits={shared.source} field={name} />
  );
  async function plan(schedule: Schedule, kind: "check-in" | "check-out") {
    const time = kind === "check-in" ? stay.arrival || hours.policyIn : stay.departure || hours.policyOut;
    if (draft.dirty) await draft.keep();
    shared.commit(true);
    schedule(kind, time);
  }
  return (
    <EditWindow
      label="Arrival and departure"
      dirty={draft.dirty}
      shared={shared}
      close={props.close}
      keep={draft.keep}
    >
      <div className="fields">
        <label>
          You arrive
          <input
            type="time"
            value={stay.arrival ?? ""}
            onChange={(event) => change((now) => ({ ...now, arrival: event.target.value || undefined }))}
          />
        </label>
        <label>
          You leave
          <input
            type="time"
            value={stay.departure ?? ""}
            onChange={(event) => change((now) => ({ ...now, departure: event.target.value || undefined }))}
          />
        </label>
      </div>
      <div className="fields">
        {field("policyIn")}
        {field("policyOut")}
      </div>
      {schedule && (
        <div>
          <DetailAction
            icon={CalendarPlus}
            words="Add check-in to the itinerary"
            onClick={() => void plan(schedule, "check-in")}
          />
          {stay.checkOut <= trip.endDate && (
            <DetailAction
              icon={CalendarPlus}
              words="Add checkout to the itinerary"
              onClick={() => void plan(schedule, "check-out")}
            />
          )}
        </div>
      )}
    </EditWindow>
  );
}

export function StayNotesWindow({
  details,
  placeToStay,
  whole,
  ...props
}: StayWindowProps & {
  details?: ActivityDetails;
  placeToStay?: ActivityId;
  whole: boolean;
}) {
  const draft = useStayDraft(props);
  const shared = useDetailsDraft(details);
  const { original, stay, change } = draft;
  const notes = (from: typeof stay) => from.options.find((o) => o.activityId === placeToStay)?.notes;
  return (
    <EditWindow label="Notes" dirty={draft.dirty} shared={shared} close={props.close} keep={draft.keep}>
      {details && shared.source && (
        <ActivityField
          trip={details.trip}
          activity={details.activity}
          edits={shared.source}
          field="activityNotes"
        />
      )}
      {whole && (
        <label>
          {details ? "Only for this stay" : "Notes"}
          <textarea
            rows={2}
            placeholder="Optional"
            value={stay.notes ?? ""}
            onChange={(event) => change((now) => ({ ...now, notes: event.target.value || undefined }))}
          />
        </label>
      )}
      {placeToStay && (!whole || notes(original)) && (
        <label>
          Booking notes
          <textarea
            rows={2}
            placeholder="Optional"
            value={notes(stay) ?? ""}
            onChange={(event) =>
              change((now) => changePlaceToStay(now, placeToStay, { notes: event.target.value || undefined }))
            }
          />
        </label>
      )}
    </EditWindow>
  );
}

export function CompareWindow({
  placesToStay,
  ...props
}: StayWindowProps & {
  placesToStay: SavedActivity[];
}) {
  const { plan, trip } = props;
  const taken = new Set(plan.stay.options.map((o) => o.activityId));
  const place = usePlacePick(
    placesToStay.filter((placeToStay) => !taken.has(placeToStay.id)),
    {
      label: "Place to stay",
      placeholder: "Name or saved place to stay",
      missing: "Name a place to stay or choose a saved one.",
    },
  );
  function keep() {
    const { saved, name } = place.read();
    const added = saved ? undefined : { ...blankItem(null, null, "stay"), title: name };
    return props.save(
      {
        stay: compareWith(plan.stay, sure(saved ?? added).id, quoteFromPlace(saved, plan.stay)),
        added: added ? [...plan.added, added] : plan.added,
      },
      trip,
    );
  }
  return (
    <EditWindow label="Compare places to stay" dirty={place.dirty} close={props.close} keep={keep}>
      {place.field}
    </EditWindow>
  );
}
