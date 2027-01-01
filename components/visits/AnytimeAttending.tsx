"use client";

import type { ComponentProps } from "react";
import { UserMinus, UserPlus, Users } from "lucide-react";
import { type TravelerId, type ItemDraft, type PlacedActivity, travelerNames, type Trip } from "@/lib/model";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { PeopleField } from "../ui/fields/PeopleField";
import { DetailAction } from "../ui/windows/DetailAction";
import { DetailLine } from "../ui/windows/DetailLine";
import { ownAttendance } from "./offers";
import { useVisitForm, type VisitFormProps } from "./useVisitForm";
import { VisitWindow } from "./VisitWindow";

type FormProps = VisitFormProps & { close: () => void };

function AnytimeAttendingWindow({ close, ...props }: FormProps) {
  const form = useVisitForm(props);
  return (
    <VisitWindow form={form} label="Attending" close={close}>
      <PeopleField
        trip={form.trip}
        ids={form.item.attendeeIds}
        field="attending"
        onChange={(ids) => form.change("attendeeIds", ids)}
      />
    </VisitWindow>
  );
}

export function AnytimeAttendingLine({
  trip,
  item,
  form,
  line,
}: {
  trip: Trip;
  item: ItemDraft;
  form: FormProps;
  line: Pick<ComponentProps<typeof DetailLine>, "expanded" | "disabled" | "onOpen">;
}) {
  const names = useItineraryNames();
  return (
    <DetailLine
      label="Attending"
      icon={<Users size={16} />}
      title={item.attendeeIds ? travelerNames(trip, item.attendeeIds, undefined, names) : "Everyone"}
      text="Attending"
      {...line}
    >
      {line.expanded && <AnytimeAttendingWindow {...form} />}
    </DetailLine>
  );
}

export function OwnAttendance({
  trip,
  placed,
  selfId,
  disabled,
  act,
}: {
  trip: Trip;
  placed: PlacedActivity;
  selfId?: TravelerId;
  disabled: boolean;
  act: (item: ItemDraft) => void;
}) {
  const own = ownAttendance(trip, placed, selfId);
  return (
    own && (
      <DetailAction
        icon={own.joins ? UserPlus : UserMinus}
        words={own.joins ? "Join" : "Not for me"}
        disabled={disabled}
        onClick={() => act(own.item)}
      />
    )
  );
}
