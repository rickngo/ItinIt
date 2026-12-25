"use client";

import { useState } from "react";
import { bookingFor } from "@/lib/planning";
import { type ActivityDetails, useDetailsDraft } from "../library/activityDetails";
import { ActivityField } from "../library/ActivityFields";
import { DetailWindow } from "../ui/DetailLine";
import { useVisitForm, type VisitFormProps } from "./useVisitForm";
import { VisitWindow } from "./VisitWindow";
import { BookingFields } from "./BookingFields";
import { TimeFields } from "./TimeFields";

type WindowProps = VisitFormProps & { close: () => void };

export function TimeWindow({ close, ...props }: WindowProps) {
  const form = useVisitForm(props);
  return (
    <VisitWindow form={form} label="Day and time" close={close}>
      <TimeFields form={form} />
    </VisitWindow>
  );
}

export function BookingWindow({
  close,
  option,
  ...props
}: WindowProps & {
  /** Which of several options the booking is for. */
  option?: string;
}) {
  const initial = option ? bookingFor(props.initial, option) : props.initial;
  // Whoever adds a booking has one, so it starts ticked.
  const [adding] = useState(!props.unsaved && !initial.booked);
  const form = useVisitForm({ ...props, initial, option, adding });
  return (
    <VisitWindow form={form} label="Booking" ready={adding} close={close}>
      <BookingFields form={form} />
    </VisitWindow>
  );
}

/** The activity's own notes, which every visit shares, and those of this visit. */
export function NotesWindow({
  details,
  close,
  ...props
}: WindowProps & {
  /** Missing while a group is choosing between activities. */
  details?: ActivityDetails;
}) {
  const form = useVisitForm(props);
  const shared = useDetailsDraft(details);
  const { change, dirty, error, errorId, item, submit } = form;
  return (
    <DetailWindow
      label="Notes"
      dirty={dirty || shared.dirty}
      error={error}
      errorId={errorId}
      close={close}
      done={async (fields, leaving) => {
        if (dirty) await submit(fields);
        else close();
        shared.commit(leaving);
      }}
    >
      {details && (
        <ActivityField
          trip={details.trip}
          activity={details.activity}
          edits={shared.source}
          field="activityNotes"
        />
      )}
      <label>
        {details ? "Only for this visit" : "Notes"}
        <textarea
          rows={2}
          placeholder="Optional"
          value={item.notes}
          onChange={(event) => change("notes", event.target.value)}
        />
      </label>
    </DetailWindow>
  );
}
