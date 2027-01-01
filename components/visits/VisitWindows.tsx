"use client";

import type { ActivityId } from "@/lib/model";
import { useState } from "react";
import { bookingFor } from "@/lib/planning";
import { type ActivityDetails, useDetailsDraft } from "../library/activityDetails";
import { ActivityField } from "../library/ActivityFields";
import { DetailWindow } from "../ui/windows/DetailWindow";
import { useVisitForm, type VisitFormProps } from "./useVisitForm";
import { VisitWindow } from "./VisitWindow";
import { BookingFields } from "./BookingFields";
import { TimeFields } from "./TimeFields";

type WindowProps = VisitFormProps & { close: () => void };

export function TimeWindow({
  close,
  place,
  ...props
}: WindowProps & {
  place?: VisitFormProps["onSave"];
}) {
  const form = useVisitForm(props);
  return (
    <VisitWindow form={form} label="Day and time" place={place} close={close}>
      <TimeFields form={form} />
    </VisitWindow>
  );
}

export function BookingWindow({
  close,
  option,
  ...props
}: WindowProps & {
  option?: ActivityId;
}) {
  const initial = option ? bookingFor(props.initial, option) : props.initial;
  const [adding] = useState(!props.unsaved && !initial.booked);
  const form = useVisitForm({ ...props, initial, option, adding });
  return (
    <VisitWindow form={form} label="Booking" prefilled={adding} close={close}>
      <BookingFields form={form} />
    </VisitWindow>
  );
}

export function NotesWindow({
  details,
  close,
  ...props
}: WindowProps & {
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
      {details && shared.source && (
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
