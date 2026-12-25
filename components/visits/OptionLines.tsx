"use client";

import { type ReactNode, useState } from "react";
import { BadgeCheck, CircleCheck, CircleDashed, Shuffle } from "lucide-react";
import { endpointLabel, type ItemDraft, newId, savedActivities, type Trip } from "@/lib/model";
import { addOption, bookingFor, chooseOption, dropOption, optionBookings } from "@/lib/planning";
import type { ActivityDetails } from "../library/activityDetails";
import { AddressLine, KindLine, NotesLine, WebsiteLine } from "../library/ActivityLines";
import { usePlacePick } from "../library/usePlacePick";
import { BookingMark } from "../ui/BookingMark";
import { ChoiceList } from "../ui/ChoiceList";
import { BackLine, DetailAction, DetailLine, ListHeading } from "../ui/DetailLine";
import { EntryWindow } from "../ui/EntryWindow";
import { RemoveChoice } from "../ui/RemoveChoice";
import type { VisitLinesProps } from "./VisitLines";
import type { VisitFormProps } from "./useVisitForm";
import { BookingWindow } from "./VisitWindows";

type FormProps = VisitFormProps & { close: () => void };

/** What a group is choosing between. */
export function OptionList({ form, ...props }: VisitLinesProps & { form: FormProps }) {
  const { act, disabled, item, openOption, placed, renderInterest, trip, window } = props;
  const booked = optionBookings(item);
  const mismatched = placed?.kind === "visit" ? placed.mismatchedBookings : [];
  const note = (id: string) =>
    mismatched.some((b) => b.activityId === id) ? (
      <small className="booking-warning">Check booking time</small>
    ) : (
      booked.some((b) => b.activityId === id) && <small>Booked</small>
    );
  return (
    <>
      <ListHeading
        words="Options"
        add={{
          label: "Add an option",
          expanded: window.name === "options",
          disabled,
          onClick: () => window.open("options"),
        }}
      >
        {window.name === "options" && <AddOptionWindow {...form} />}
      </ListHeading>
      <ChoiceList
        label="Options"
        rows={item.options!.map(({ id, title }) => ({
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

/** One of the options, in the same panel, with the way back as its first line. */
export function OptionLines({
  form,
  option,
  details,
  ...props
}: Omit<VisitLinesProps, "details"> & {
  form: FormProps;
  option: string;
  /** Missing on a new option, which is saved together with the visit. */
  details?: ActivityDetails;
}) {
  const { act, disabled, item, openOption, placed, renderInterest, trip, window } = props;
  const options = item.options!;
  const { title } = options.find((o) => o.id === option)!;
  const chosen = item.primaryOptionId === option;
  const own = bookingFor(item, option);
  const mismatch =
    placed?.kind === "visit" ? placed.mismatchedBookings.find((b) => b.activityId === option) : undefined;
  const lines = { window, disabled };
  let detailLines: ReactNode;
  if (details)
    detailLines = (
      <>
        <NotesLine details={details} {...lines} />
        <WebsiteLine details={details} {...lines} />
        <KindLine details={details} {...lines} />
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
      {details && <AddressLine details={details} {...lines} />}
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

/** Adds a saved or a new option. On a single activity it also names what is being chosen. */
export function AddOptionWindow({ initial: item, trip, onSave, close }: FormProps) {
  // Until it has a name of its own, it is called like a stay that is still open.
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
        // New options are saved as the same kind of activity as the first one.
        category: next.options!.length === 1 && saved ? saved.kind : next.category,
      },
      trip,
    );
  }
  return (
    <EntryWindow label="Options" dirty={place.dirty || title !== own} close={close} keep={keep}>
      {place.field}
      {!item.options && (
        <label>
          Name of the choice
          <input placeholder="Group lunch" value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
      )}
    </EntryWindow>
  );
}

const freeOptions = (trip: Trip, taken: Set<string | undefined>) =>
  savedActivities(trip).filter((a) => (a.kind === "activity" || a.kind === "food") && !taken.has(a.id));
