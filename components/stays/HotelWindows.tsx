"use client";

import { useState } from "react";
import { CalendarPlus } from "lucide-react";
import { type SavedActivity, stayOptions } from "@/lib/model";
import { changeHotel, compareWith } from "@/lib/planning";
import { type ActivityDetails, useDetailsDraft } from "../library/activityDetails";
import { ActivityField } from "../library/ActivityFields";
import { DetailAction } from "../ui/DetailLine";
import { EntryWindow, FieldProblem } from "../ui/EntryWindow";
import { blankItem } from "../ui/items";
import { SuggestField } from "../ui/SuggestField";
import { type StayWindowProps, useStayDraft } from "./stayPlan";

/** When the travelers come and go, beside the hours that the hotel keeps. */
export function TimesWindow({
  details,
  schedule,
  ...props
}: StayWindowProps & {
  details: ActivityDetails;
  /** Puts check-in or checkout on the itinerary, for a stay that is on it. */
  schedule?: (kind: "check-in" | "check-out", time?: string) => void;
}) {
  const draft = useStayDraft(props);
  const shared = useDetailsDraft(details);
  const { stay, change, trip } = draft;
  const hours = shared.source.values(details.activity);
  const field = (name: "policyIn" | "policyOut") => (
    <ActivityField trip={details.trip} activity={details.activity} edits={shared.source} field={name} />
  );
  async function plan(kind: "check-in" | "check-out") {
    const time = kind === "check-in" ? stay.arrival || hours.policyIn : stay.departure || hours.policyOut;
    if (draft.dirty) await draft.keep();
    shared.commit(true);
    schedule!(kind, time);
  }
  return (
    <EntryWindow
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
            onClick={() => void plan("check-in")}
          />
          {stay.checkOut <= trip.endDate && (
            <DetailAction
              icon={CalendarPlus}
              words="Add checkout to the itinerary"
              onClick={() => void plan("check-out")}
            />
          )}
        </div>
      )}
    </EntryWindow>
  );
}

/** The hotel's own notes, those of this stay, and those that were kept with a booking. */
export function StayNotesWindow({
  details,
  hotel,
  whole,
  ...props
}: StayWindowProps & {
  /** Missing on the overview of several hotels. */
  details?: ActivityDetails;
  hotel?: string;
  /** Whether this is about the stay as a whole, rather than one of several hotels. */
  whole: boolean;
}) {
  const draft = useStayDraft(props);
  const shared = useDetailsDraft(details);
  const { original, stay, change } = draft;
  const notes = (from: typeof stay) => stayOptions(from).find((o) => o.activityId === hotel)?.notes;
  return (
    <EntryWindow label="Notes" dirty={draft.dirty} shared={shared} close={props.close} keep={draft.keep}>
      {details && (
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
      {hotel && (!whole || notes(original)) && (
        <label>
          Booking notes
          <textarea
            rows={2}
            placeholder="Optional"
            value={notes(stay) ?? ""}
            onChange={(event) =>
              change((now) => changeHotel(now, hotel, { notes: event.target.value || undefined }))
            }
          />
        </label>
      )}
    </EntryWindow>
  );
}

/** Adds a saved or a new hotel to compare with. */
export function CompareWindow({
  hotels,
  ...props
}: StayWindowProps & {
  /** The saved ones. */
  hotels: SavedActivity[];
}) {
  const [name, setName] = useState("");
  const [picked, pick] = useState<string>();
  const { plan, trip } = props;
  const taken = new Set(stayOptions(plan.stay).map((o) => o.activityId));
  const free = hotels.filter((hotel) => !taken.has(hotel.id));
  const query = picked ? "" : name.trim().toLowerCase();
  function keep() {
    const words = name.trim();
    if (!words) throw new FieldProblem("hotel", "Name a hotel or choose a saved one.");
    const same = free.filter((hotel) => hotel.name.toLowerCase() === words.toLowerCase());
    const saved = free.find((hotel) => hotel.id === picked) ?? (same.length === 1 ? same[0] : undefined);
    const hotel = saved ?? { ...blankItem(null, null, "hotel"), title: words };
    return props.save(
      {
        stay: compareWith(plan.stay, hotel.id),
        added: "title" in hotel ? [...plan.added, hotel] : plan.added,
      },
      trip,
    );
  }
  return (
    <EntryWindow label="Compare hotels" dirty={!!name} close={props.close} keep={keep}>
      <SuggestField
        label="Hotel"
        field="hotel"
        dropdown
        placeholder="Name or saved hotel"
        value={name}
        options={free
          .filter((hotel) => hotel.name.toLowerCase().includes(query))
          .map((hotel) => ({ id: hotel.id, text: hotel.name }))}
        onType={(value) => {
          pick(undefined);
          setName(value);
        }}
        onPick={(id) => {
          pick(id);
          setName(free.find((hotel) => hotel.id === id)!.name);
        }}
      />
    </EntryWindow>
  );
}
