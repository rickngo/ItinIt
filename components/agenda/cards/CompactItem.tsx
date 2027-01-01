"use client";

import { createElement } from "react";
import { LogIn, LogOut, type LucideProps } from "lucide-react";
import { dateRange } from "@/lib/stays";
import {
  formatDate,
  type IdeaItem,
  clockLabel,
  itemTitle,
  type StayItem,
  travelerNames,
  isTimed,
  type TimedItem,
} from "@/lib/model";
import { inParts } from "../../travelers/PeopleMarks";
import { BookingMark } from "../../ui/marks/BookingMark";
import { itemIcon } from "../../ui/marks/itemIcons";
import { iconLabel, lookOf } from "../../ui/items";
import { visitBookingLabel } from "./AgendaCard";
import { PeopleCount } from "./PeopleCount";
import { itemColor } from "./itemColor";
import { placeLabel } from "./visitDetails";
import type { AgendaState } from "../useAgenda";
import { picking } from "../pickItem";

export function CompactItem({
  agenda,
  item,
  minute,
  night,
  stayAction,
}: {
  agenda: AgendaState;
  item: StayItem | IdeaItem | TimedItem;
  minute?: number;
  night?: string;
  stayAction?: "Check in" | "Check out";
}) {
  const { canEdit, closeStops, dragProps, labels, lifted, onEdit, onMenu, openRegion, trip } = agenda;
  const icon =
    stayAction === "Check in"
      ? LogIn
      : stayAction === "Check out"
        ? LogOut
        : itemIcon(lookOf(item), item.subcategory);
  const title = item.kind === "leg" ? placeLabel(item) : itemTitle(item);
  const named = !isTimed(item) && stayAction !== "Check out" ? item.attendeeIds : undefined;
  const people = named && inParts(trip, named) ? named : undefined;
  const reserved = item.kind === "stay" ? item.reservedStay : undefined;
  const mismatch = isTimed(item) ? !!item.mismatchedBookings[0]?.ticketTime : !!reserved;
  const booking = isTimed(item)
    ? visitBookingLabel(item)
    : reserved
      ? "Check booking · Booked for " + dateRange(reserved)
      : item.booked && "Booked";
  const time = minute === undefined ? undefined : clockLabel(minute);
  const name = [stayAction ?? time, title].filter(Boolean).join(" ");
  const description = [
    night && formatDate(night, { weekday: "long", month: "long", day: "numeric" }),
    people && travelerNames(trip, people, undefined, labels),
    booking,
  ]
    .filter(Boolean)
    .join(" · ");
  const content = (
    <>
      {createElement(icon, {
        size: 14,
        "aria-hidden": true,
        "data-hint": stayAction ? undefined : iconLabel(lookOf(item), item.subcategory),
      } as LucideProps)}
      {time && <span className="ag-chip-time">{time}</span>}
      <span data-name>{title}</span>
      {people && <PeopleCount count={people.length} />}
      {booking && <BookingMark mismatch={mismatch} label={booking} />}
    </>
  );
  return (
    <div
      className={`ag-chip ag-${item.category}`}
      style={itemColor(agenda, item)}
      data-ag-item={time ? undefined : item.id}
      data-people={people?.join(" ")}
      data-lifted={lifted === item.id}
      onContextMenu={(event) => onMenu(event, { kind: "item", id: item.id })}
      {...(stayAction !== "Check out" && !time ? dragProps(item, night) : {})}
    >
      {canEdit ? (
        <button
          type="button"
          {...picking(agenda, item.id)}
          className="ag-chip-title"
          data-hint={stayAction}
          aria-label={name}
          aria-description={description || undefined}
          onClick={() => {
            if (item.kind === "idea" && item.parentId && openRegion === item.parentId) closeStops();
            onEdit?.(item.id);
          }}
        >
          {content}
        </button>
      ) : people ? (
        <button
          type="button"
          className="ag-chip-title"
          data-names
          aria-label={name}
          aria-description={description || undefined}
        >
          {content}
        </button>
      ) : (
        <div className="ag-chip-title" data-hint={stayAction}>
          {stayAction && <span className="ag-sr">{stayAction}</span>}
          {content}
          {description && <span className="ag-sr">{description}</span>}
        </div>
      )}
    </div>
  );
}
