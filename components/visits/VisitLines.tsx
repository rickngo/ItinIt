"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  BadgeCheck,
  BookmarkPlus,
  ChevronRight,
  Clock3,
  ClockFading,
  Shuffle,
  Square,
  SquareSquare,
  Users,
} from "lucide-react";
import {
  type ItemId,
  type ActivityId,
  type TravelerId,
  endpointLabel,
  fitsSeparatePlans,
  type ItemDraft,
  type PlacedActivity,
  travelerNames,
  type SeparatePlans,
  type Trip,
  type VisitItem,
} from "@/lib/model";
import type { ActivityDetails } from "../library/activityDetails";
import { type ActivityWindow, AddressLine, TypeLine, WebsiteLine } from "../library/ActivityLines";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { BookingMark } from "../ui/marks/BookingMark";
import { DetailAction, RemoveLine } from "../ui/windows/DetailAction";
import { DetailLine } from "../ui/windows/DetailLine";
import type { OpenWindow } from "../ui/windows/useOpenWindow";
import { NotesLine } from "../ui/windows/NotesLine";
import { SeparatePlansIcon } from "../ui/marks/toolIcons";
import { AnytimeAttendingLine, OwnAttendance } from "./AnytimeAttending";
import { InsideList } from "./InsideList";
import { AddOptionWindow, OptionLines, OptionList } from "./OptionLines";
import { AttendingWindow, ParentWindow } from "./PlaceWindows";
import { forSomeTravelers, visitOffers } from "./offers";
import { useParents } from "./useParents";
import type { VisitFormProps } from "./useVisitForm";
import { whenLabel } from "./visitLabels";
import { BookingWindow, NotesWindow, TimeWindow } from "./VisitWindows";
import { sure } from "@/lib/sure";

export type VisitWindowName =
  ActivityWindow | "when" | "booking" | "notes" | "options" | "parent" | "attending";

export type VisitLinesProps = {
  trip: Trip;
  item: ItemDraft;
  placed?: PlacedActivity;
  details?: ActivityDetails;
  option?: ActivityId;
  openOption: (id?: ActivityId) => void;
  travelerId: TravelerId;
  selfId?: TravelerId;
  window: OpenWindow<VisitWindowName>;
  unsaved?: ItemDraft;
  base?: Trip;
  disabled: boolean;
  save: VisitFormProps["onSave"];
  place?: VisitFormProps["onSave"];
  act: (item: ItemDraft) => void;
  changeHolds: (holds: boolean) => void;
  renderInterest: (id: ActivityId, name?: string) => ReactNode;
  openItem: (id: ItemId) => void;
  separate?: (mode: "new" | "attendance") => void;
  keepQuick?: () => void;
  remove?: () => void;
};

export function VisitLines(props: VisitLinesProps) {
  const { trip, item, placed, details, travelerId, window, unsaved, disabled, save, separate } = props;
  const { parents, inside } = useParents(trip, item.id);
  const { day, time } = whenLabel(trip, item, travelerId);
  const quick = !!item.itineraryOnly;
  const holds = !!item.holds;
  const parent = parents.find((plan) => plan.id === item.parentId);
  const canJoin = !holds && !(item.time && item.pathId) && parents.some((plan) => plan.date === item.date);
  const notes = [details?.values.activityNotes, item.notes].map((text) => text?.trim()).filter(Boolean);
  const offers = visitOffers(trip, item, travelerId);
  const { period } = offers;

  const line = (name: VisitWindowName) => ({
    expanded: window.name === name,
    disabled,
    onOpen: () => window.open(name),
  });
  const form = {
    initial: unsaved ?? item,
    unsaved: !!unsaved,
    trip: props.base ?? trip,
    isNew: !placed,
    travelerId,
    onSave: save,
    close: window.close,
  };
  if (props.option) return <OptionLines {...props} option={props.option} form={form} />;
  const saved = !item.options && trip.activities.some((a) => a.id === item.activityId);
  const shared = { ...props, form, line, parents };
  return (
    <div className="detail-lines">
      {parent && <ParentLine {...shared} parent={parent} />}
      {details && <TypeLine details={details} window={window} disabled={disabled} />}
      {!parent && !item.options && !quick && <HoldsToggle {...props} />}
      <DetailLine
        label="Day and time"
        icon={item.time ? <Clock3 size={16} /> : <ClockFading size={16} />}
        title={day}
        text={time}
        {...line("when")}
      >
        {window.name === "when" && <TimeWindow {...form} place={props.place} />}
      </DetailLine>
      {item.options && <OptionList {...props} form={form} />}
      {details && <AddressLine details={details} window={window} disabled={disabled} />}
      {holds && (
        <InsideList
          inside={inside}
          disabled={disabled}
          open={props.openItem}
          parent={placed?.kind === "visit" ? placed : undefined}
        />
      )}
      {!quick && !item.options && <BookingLine {...shared} />}
      <NotesLine text={notes.join("\n")} {...line("notes")}>
        {window.name === "notes" && <NotesWindow {...form} details={details} />}
      </NotesLine>
      {details && <WebsiteLine details={details} window={window} disabled={disabled} />}
      {period && separate && <AttendingLine {...shared} period={period} separate={separate} />}
      {forSomeTravelers(trip, placed) && (
        <AnytimeAttendingLine trip={trip} item={item} form={form} line={line("attending")} />
      )}
      <PlanActions {...shared} saved={saved && !quick} offers={offers} joins={canJoin && !parent && !quick} />
      {props.remove && <RemoveLine words={offers.removal} disabled={disabled} remove={props.remove} />}
    </div>
  );
}

type LineProps = VisitLinesProps & {
  form: VisitFormProps & { close: () => void };
  line: (
    name: VisitWindowName,
  ) => Pick<ComponentProps<typeof DetailLine>, "expanded" | "disabled" | "onOpen">;
  parents: ReturnType<typeof useParents>["parents"];
};

function ParentLine({ form, line, openItem, parent, parents, window }: LineProps & { parent: VisitItem }) {
  return (
    <DetailLine
      label="Part of"
      icon={<SquareSquare size={16} />}
      title={parent.title}
      text="Parent activity"
      {...line("parent")}
      end={
        <button
          type="button"
          className="icon"
          aria-label={"Open " + parent.title}
          data-hint={"Open " + parent.title}
          onClick={() => openItem(parent.id)}
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      }
    >
      {window.name === "parent" && <ParentWindow {...form} parents={parents} />}
    </DetailLine>
  );
}

function BookingLine({ form, item, line, placed, window }: LineProps) {
  const booking = placed?.kind === "visit" ? placed.mismatchedBookings[0] : undefined;
  return (
    <DetailLine
      label="Booking"
      icon={item.booked ? <BookingMark mismatch={!!booking} /> : <BadgeCheck size={16} />}
      title={item.booked ? "Booked" : undefined}
      text={item.bookingReference}
      warning={booking?.ticketTime && "Reserved for " + endpointLabel(booking.ticketTime.start)}
      {...line("booking")}
    >
      {window.name === "booking" && <BookingWindow {...form} />}
    </DetailLine>
  );
}

function AttendingLine({
  form,
  item,
  line,
  period,
  separate,
  trip,
  window,
}: LineProps & { period: SeparatePlans; separate: NonNullable<VisitLinesProps["separate"]> }) {
  const names = useItineraryNames();
  const planned = sure(trip.visits.find((visit) => visit.id === item.id)).time;
  return (
    <DetailLine
      label="Attending"
      icon={<Users size={16} />}
      title={
        item.pathId && item.attendeeIds?.length
          ? travelerNames(trip, item.attendeeIds, undefined, names)
          : "Everyone"
      }
      text="Attending"
      warning={!item.holds && !fitsSeparatePlans(period.time, planned) ? "Crosses separate plans" : undefined}
      {...line("attending")}
    >
      {window.name === "attending" && <AttendingWindow {...form} customize={() => separate("attendance")} />}
    </DetailLine>
  );
}

function PlanActions({
  act,
  disabled,
  form,
  item,
  joins,
  keepQuick,
  offers,
  parents,
  placed,
  renderInterest,
  saved,
  selfId,
  separate,
  trip,
  window,
}: LineProps & { saved: boolean; offers: ReturnType<typeof visitOffers>; joins: boolean }) {
  return (
    <div className="detail-actions">
      {saved && renderInterest(sure(item.activityId))}
      {placed && <OwnAttendance {...{ trip, placed, selfId, disabled, act }} />}
      {offers.planSeparately && separate && (
        <DetailAction
          icon={SeparatePlansIcon}
          words="Plan separately"
          disabled={disabled}
          onClick={() => separate("new")}
        />
      )}
      {offers.addOptions && (
        <DetailAction
          icon={Shuffle}
          words="Add options"
          disabled={disabled}
          expanded={window.name === "options"}
          onClick={() => window.open("options")}
        >
          {window.name === "options" && <AddOptionWindow {...form} />}
        </DetailAction>
      )}
      {joins && (
        <DetailAction
          icon={SquareSquare}
          words="Part of a parent activity"
          disabled={disabled}
          expanded={window.name === "parent"}
          onClick={() => window.open("parent")}
        >
          {window.name === "parent" && <ParentWindow {...form} parents={parents} />}
        </DetailAction>
      )}
      {offers.keepQuick && keepQuick && (
        <DetailAction icon={BookmarkPlus} words="Save as activity" disabled={disabled} onClick={keepQuick} />
      )}
    </div>
  );
}

function HoldsToggle({ item, disabled, changeHolds }: VisitLinesProps) {
  const holds = !!item.holds;
  const Icon = holds ? SquareSquare : Square;
  const alone = !!item.pathId;
  return (
    <div className="detail-line">
      <span className="detail-icon">
        <Icon size={16} aria-hidden="true" />
      </span>
      <div className="toggle" role="group" aria-label="Single or parent">
        <button
          type="button"
          aria-pressed={!holds}
          disabled={disabled}
          onClick={() => holds && changeHolds(false)}
        >
          Single activity
        </button>
        <button
          type="button"
          aria-pressed={holds}
          disabled={disabled || alone}
          onClick={() => !holds && changeHolds(true)}
        >
          Parent activity
        </button>
      </div>
    </div>
  );
}
