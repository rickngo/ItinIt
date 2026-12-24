"use client";

import type { ReactNode } from "react";
import {
  BadgeCheck,
  BookmarkPlus,
  ChevronRight,
  Clock3,
  ClockFading,
  Shuffle,
  Square,
  SquareSquare,
  StickyNote,
  Users,
} from "lucide-react";
import {
  endpointLabel,
  fitsSplit,
  type ItemDraft,
  pathFor,
  type PlacedActivity,
  timeOverlaps,
  travelerNames,
  type Trip,
} from "@/lib/model";
import type { ActivityDetails } from "../library/activityDetails";
import { type ActivityWindow, AddressLine, KindLine, WebsiteLine } from "../library/ActivityLines";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { BookingMark } from "../ui/BookingMark";
import { DetailAction, DetailLine, type OpenWindow, RemoveLine } from "../ui/DetailLine";
import { SplitDown } from "../ui/toolIcons";
import { InsideList } from "./InsideList";
import { AttendingWindow, ParentWindow } from "./PlaceWindows";
import { useParents } from "./useParents";
import type { VisitFormProps } from "./useVisitForm";
import { whenLabel } from "./visitLabels";
import { BookingWindow, NotesWindow, OptionsWindow, TimeWindow } from "./VisitWindows";

export type VisitWindowName =
  ActivityWindow | "when" | "booking" | "notes" | "options" | "parent" | "attending";

export type VisitLinesProps = {
  trip: Trip;
  /** The visit as it is, or as far as a new one has been filled in. */
  item: ItemDraft;
  /** The entry on the itinerary. Missing on something new. */
  placed?: PlacedActivity;
  /** The activity it is a visit to. Missing while a group is choosing. */
  details?: ActivityDetails;
  travelerId: string;
  window: OpenWindow<VisitWindowName>;
  /** Values for the open window that were never saved. */
  unsaved?: ItemDraft;
  /** The plan they were entered on, when it isn’t the one shown. */
  base?: Trip;
  disabled: boolean;
  save: VisitFormProps["onSave"];
  changeHolds: (holds: boolean) => void;
  renderInterest: (id: string, name?: string) => ReactNode;
  openEntry: (id: string) => void;
  addInside?: () => void;
  separate?: (mode: "new" | "attendance") => void;
  /** Turns a quick item into an activity. */
  keepQuick?: () => void;
  remove?: () => void;
};

/** Every detail of one visit or idea, a line each, and what can be done with it. */
export function VisitLines(props: VisitLinesProps) {
  const { trip, item, placed, details, travelerId, window, unsaved, disabled, save, separate } = props;
  const names = useItineraryNames();
  const { parents, inside } = useParents(trip, item.id);
  const { day, time } = whenLabel(trip, item, travelerId);
  const quick = !!item.itineraryOnly;
  const holds = !!item.holds;
  const parent = parents.find((entry) => entry.id === item.parentId);
  const canJoin = !holds && !(item.time && item.pathId) && parents.some((entry) => entry.date === item.date);
  const booking = placed?.kind === "visit" ? placed.mismatchedBookings[0] : undefined;
  const bookedOption = item.options?.find((option) => option.id === item.bookedActivityId)?.title;
  const chosen = item.options?.find((option) => option.id === item.primaryOptionId)?.title;
  const notes = [details?.values.activityNotes, item.notes].map((text) => text?.trim()).filter(Boolean);

  const planned = trip.visits.find((visit) => visit.id === item.id)?.time;
  const period =
    planned && !item.parentId ? trip.splits.find((s) => timeOverlaps(s.time, planned)) : undefined;
  const path = period && pathFor(period, travelerId);
  const canSeparate = separate && planned && !item.parentId && !holds;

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
  const saved = !item.options && trip.activities.some((a) => a.id === item.activityId);
  return (
    <div className="detail-lines">
      {parent && (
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
              onClick={() => props.openEntry(parent.id)}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          }
        >
          {window.name === "parent" && <ParentWindow {...form} parents={parents} />}
        </DetailLine>
      )}
      {!item.options && !quick && <HoldsToggle {...props} />}
      <DetailLine
        label="Day and time"
        icon={item.time ? <Clock3 size={16} /> : <ClockFading size={16} />}
        title={day}
        text={time}
        {...line("when")}
      >
        {window.name === "when" && <TimeWindow {...form} />}
      </DetailLine>
      {item.options && (
        <DetailLine
          label="Options"
          icon={<Shuffle size={16} />}
          title={chosen ? "Chosen · " + chosen : "Undecided"}
          text={item.options.map((option) => option.title).join(", ")}
          {...line("options")}
        >
          {window.name === "options" && <OptionsWindow {...form} renderInterest={props.renderInterest} />}
        </DetailLine>
      )}
      {details && <AddressLine details={details} window={window} disabled={disabled} />}
      {holds && (
        <InsideList inside={inside} disabled={disabled} open={props.openEntry} add={props.addInside} />
      )}
      {!quick && (
        <DetailLine
          label="Booking"
          icon={
            item.booked || item.bookedActivityId ? (
              <BookingMark mismatch={!!booking} />
            ) : (
              <BadgeCheck size={16} />
            )
          }
          title={item.booked || item.bookedActivityId ? "Booked" : undefined}
          text={[bookedOption, item.bookingReference].filter(Boolean).join(" · ")}
          warning={booking?.ticketTime && "Reserved for " + endpointLabel(booking.ticketTime.start)}
          {...line("booking")}
        >
          {window.name === "booking" && <BookingWindow {...form} />}
        </DetailLine>
      )}
      <DetailLine label="Notes" icon={<StickyNote size={16} />} text={notes.join("\n")} {...line("notes")}>
        {window.name === "notes" && <NotesWindow {...form} details={details} />}
      </DetailLine>
      {details && (
        <>
          <WebsiteLine details={details} window={window} disabled={disabled} />
          <KindLine details={details} window={window} disabled={disabled} />
        </>
      )}
      {period && separate && (
        <DetailLine
          label="Attending"
          icon={<Users size={16} />}
          title={
            item.pathId && item.attendeeIds?.length
              ? travelerNames(trip, item.attendeeIds, undefined, names)
              : "Everyone"
          }
          text="Attending"
          warning={!holds && planned && !fitsSplit(period.time, planned) ? "Crosses the split" : undefined}
          {...line("attending")}
        >
          {window.name === "attending" && (
            <AttendingWindow {...form} customize={() => separate("attendance")} />
          )}
        </DetailLine>
      )}
      <div className="detail-actions">
        {saved && !quick && props.renderInterest(item.activityId!)}
        {canSeparate && !quick && (!period || (path && path.travelerIds.length > 1)) && (
          <DetailAction
            icon={SplitDown}
            words="Plan separately"
            disabled={disabled}
            onClick={() => separate("new")}
          />
        )}
        {!holds && !item.options && !quick && (
          <DetailAction
            icon={Shuffle}
            words="Add options"
            disabled={disabled}
            expanded={window.name === "options"}
            onClick={() => window.open("options")}
          >
            {window.name === "options" && <OptionsWindow {...form} renderInterest={props.renderInterest} />}
          </DetailAction>
        )}
        {canJoin && !parent && !quick && (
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
        {quick && props.keepQuick && (
          <DetailAction
            icon={BookmarkPlus}
            words="Save as activity"
            disabled={disabled}
            onClick={props.keepQuick}
          />
        )}
      </div>
      {props.remove && (
        <RemoveLine
          words={quick ? "Delete" : "Remove from itinerary"}
          disabled={disabled}
          remove={props.remove}
        />
      )}
    </div>
  );
}

function HoldsToggle({ item, disabled, changeHolds }: VisitLinesProps) {
  const holds = !!item.holds;
  const Icon = holds ? SquareSquare : Square;
  // Something inside another activity, or in a separate plan, can't hold others.
  const alone = !!item.parentId || !!item.pathId;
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
