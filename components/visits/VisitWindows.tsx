"use client";

import type { ReactNode } from "react";
import { type Category, type ItemDraft, savedActivities } from "@/lib/model";
import { type ActivityDetails, useDetailsDraft } from "../library/activityDetails";
import { ActivityField } from "../library/ActivityFields";
import { DetailWindow } from "../ui/DetailLine";
import { Dialog } from "../ui/Dialog";
import { RequiredLabel } from "../ui/RequiredLabel";
import { categoryNames } from "../ui/items";
import Options, { OptionReview } from "./Options";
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

export function BookingWindow({ close, ...props }: WindowProps) {
  const form = useVisitForm(props);
  return (
    <VisitWindow form={form} label="Booking" close={close}>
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

/** What a group is choosing between. It opens on a single activity to add others beside it. */
export function OptionsWindow({
  renderInterest,
  close,
  ...props
}: WindowProps & { renderInterest: (id: string, name?: string) => ReactNode }) {
  const form = useVisitForm({ ...props, initial: withOptions(props) });
  const { applyOptionDecision, change, chooseOption, item, optionDecision, removeOption, setItem } = form;
  return (
    <VisitWindow form={form} label="Options" close={close}>
      <label>
        <RequiredLabel>Name</RequiredLabel>
        <input
          data-field="title"
          aria-label="Name"
          placeholder="Group lunch"
          value={item.title}
          onChange={(event) => change("title", event.target.value)}
        />
      </label>
      <Options
        item={item}
        activities={savedActivities(form.trip)}
        onChange={setItem}
        renderInterest={renderInterest}
        onChoose={chooseOption}
        onRemove={removeOption}
      />
      <label>
        Category
        <select
          value={item.category === "food" ? "food" : "activity"}
          onChange={(event) => {
            change("category", event.target.value as Category);
            change("subcategory", undefined);
          }}
        >
          <option value="activity">{categoryNames.activity}</option>
          <option value="food">{categoryNames.food}</option>
        </select>
      </label>
      {optionDecision && (
        <Dialog
          title={optionDecision.kind === "choose" ? "Review backups" : "Remove option"}
          onClose={() => form.setOptionDecision(null)}
        >
          <OptionReview
            decision={optionDecision}
            item={item}
            onCancel={() => form.setOptionDecision(null)}
            onConfirm={(removeIds) =>
              applyOptionDecision(
                removeIds,
                optionDecision.kind === "choose" ? optionDecision.chosenId : (item.primaryOptionId ?? null),
                optionDecision.kind === "choose",
              )
            }
          />
        </Dialog>
      )}
    </VisitWindow>
  );
}

/** A single activity becomes the first of its options, at the time that a choice needs. */
function withOptions({ initial, trip }: VisitFormProps): ItemDraft {
  if (initial.options) return initial;
  const activity = trip.activities.find((entry) => entry.id === initial.activityId);
  return {
    ...initial,
    options: activity ? [{ id: activity.id, title: activity.name }] : [],
    primaryOptionId: null,
    bookedActivityId: initial.booked ? activity?.id : undefined,
    time: initial.time ?? "09:00",
    endTime: initial.time ? initial.endTime : "10:00",
  };
}
