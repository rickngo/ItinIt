"use client";

import { type ReactNode, useState } from "react";
import { BadgeCheck, CircleCheck, CircleDashed, Shuffle } from "lucide-react";
import {
  type ActivityId,
  endpointLabel,
  type ItemDraft,
  newId,
  savedActivities,
  type Trip,
} from "@/lib/model";
import { addOption, bookingFor, chooseOption, dropOption, optionBookings } from "@/lib/planning";
import type { ActivityDetails } from "../library/activityDetails";
import { AddressLine, ActivityNotesLine, TypeLine, WebsiteLine } from "../library/ActivityLines";
import { usePlacePick } from "../library/usePlacePick";
import { BookingMark } from "../ui/marks/BookingMark";
import { ChoiceList } from "../ui/fields/ChoiceList";
import { BackLine, DetailLine } from "../ui/windows/DetailLine";
import { DetailAction } from "../ui/windows/DetailAction";
import { LineHeading } from "../ui/windows/LineHeading";
import { EditWindow } from "../ui/windows/EditWindow";
import { RemoveChoice } from "../ui/windows/RemoveChoice";
import type { VisitLinesProps } from "./VisitLines";
import type { VisitFormProps } from "./useVisitForm";
import { BookingWindow } from "./VisitWindows";
import { sure } from "@/lib/sure";

type FormProps = VisitFormProps & { close: () => void };

export function OptionList({ form, ...props }: VisitLinesProps & { form: FormProps }) {
  const { act, disabled, item, openOption, placed, renderInterest, trip, window } = props;
  const booked = optionBookings(item);
  const mismatched = placed?.kind === "visit" ? placed.mismatchedBookings : [];
  const note = (id: ActivityId) =>
    mismatched.some((b) => b.activityId === id) ? (
      <small className="booking-warning">Check booking time</small>
    ) : (
      booked.some((b) => b.activityId === id) && <small>Booked</small>
    );
  return (
    <>
      <LineHeading
        words="Options"
        add={{
          label: "Add an option",
          expanded: window.name === "options",
          disabled,
          onClick: () => window.open("options"),
        }}
      >
        {window.name === "options" && <AddOptionWindow {...form} />}
      </LineHeading>
      <ChoiceList
        label="Options"
        rows={sure(item.options).map(({ id, title }) => ({
          id,
          name: title,
          note: note(id),
          end: trip.activities.some((a) => a.id === id) && renderInterest(id, title),
        }))}
        chosen={item.primaryOptionId ?? undefined}
        disabled={disabled}
        choose={(id) => act(chooseOption(item, id))}
        open={openOption}
      />
    </>
  );
}

export function OptionLines({
  form,
  option,
  details,
  ...props
}: Omit<VisitLinesProps, "details"> & {
  form: FormProps;
  option: ActivityId;
  details?: ActivityDetails;
}) {
  const { act, disabled, item, openOption, placed, renderInterest, trip, window } = props;
  const options = sure(item.options);
  const { title } = sure(options.find((o) => o.id === option));
  const chosen = item.primaryOptionId === option;
  const own = bookingFor(item, option);
  const mismatch =
    placed?.kind === "visit" ? placed.mismatchedBookings.find((b) => b.activityId === option) : undefined;
  const lines = { window, disabled };
  let detailLines: ReactNode;
  if (details)
    detailLines = (
      <>
        <ActivityNotesLine details={details} {...lines} />
        <WebsiteLine details={details} {...lines} />
      </>
    );
  return (
    <div className="detail-lines">
      <BackLine
        label="Choosing between"
        icon={<Shuffle size={16} />}
        title={options.length + (options.length === 1 ? " option" : " options")}
        text={item.primaryOptionId ? "Chosen, with backups" : "Undecided"}
        open={() => openOption()}
      />
      {details && (
        <>
          <TypeLine details={details} {...lines} />
          <AddressLine details={details} {...lines} />
        </>
      )}
      <DetailLine
        label="Booking"
        icon={own.booked ? <BookingMark mismatch={!!mismatch} /> : <BadgeCheck size={16} />}
        title={own.booked ? "Booked" : undefined}
        text={own.bookingReference}
        warning={mismatch?.ticketTime && "Reserved for " + endpointLabel(mismatch.ticketTime.start)}
        expanded={window.name === "booking"}
        disabled={disabled}
        onOpen={() => window.open("booking")}
      >
        {window.name === "booking" && <BookingWindow {...form} option={option} />}
      </DetailLine>
      {detailLines}
      <div className="detail-actions">
        {details && renderInterest(option)}
        <DetailAction
          icon={chosen ? CircleDashed : CircleCheck}
          words={chosen ? "Leave undecided" : "Choose this option"}
          disabled={disabled}
          onClick={() => act(chooseOption(item, chosen ? undefined : option))}
        />
      </div>
      {(options.length > 1 || !placed) && (
        <RemoveChoice
          words="Remove from options"
          name={title}
          booking={own.booked ? { reference: own.bookingReference } : undefined}
          disabled={disabled}
          remove={() => act(dropOption(trip, item, option))}
        />
      )}
    </div>
  );
}

export function AddOptionWindow({ initial: item, trip, onSave, close }: FormProps) {
  const own = item.options || item.activityId ? "" : item.title;
  const [title, setTitle] = useState(own);
  const taken = new Set(item.options?.map((o) => o.id) ?? [item.activityId]);
  const place = usePlacePick(freeOptions(trip, taken), {
    label: "Option",
    placeholder: "Name or saved activity",
    missing: "Name an option or choose a saved one.",
  });
  function keep() {
    const { saved, name } = place.read();
    const next: ItemDraft = addOption(item, { id: saved?.id ?? newId(), title: saved?.name ?? name });
    return onSave(
      {
        ...next,
        title: item.options ? item.title : title.trim() || "Choosing a plan",
        category: sure(next.options).length === 1 && saved ? saved.kind : next.category,
      },
      trip,
    );
  }
  return (
    <EditWindow label="Options" dirty={place.dirty || title !== own} close={close} keep={keep}>
      {place.field}
      {!item.options && (
        <label>
          Name of the choice
          <input placeholder="Group lunch" value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
      )}
    </EditWindow>
  );
}

const freeOptions = (trip: Trip, taken: Set<string | undefined>) =>
  savedActivities(trip).filter((a) => (a.kind === "activity" || a.kind === "food") && !taken.has(a.id));
