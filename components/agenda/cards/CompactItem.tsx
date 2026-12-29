"use client";

import { createElement } from "react";
import { LogIn, LogOut, type LucideProps } from "lucide-react";
import { dateRange } from "@/lib/stays";
import { formatDate, type IdeaItem, itemTitle, type StayItem, travelerNames } from "@/lib/model";
import { inParts } from "../../travelers/PeopleMarks";
import { BookingMark } from "../../ui/marks/BookingMark";
import { itemIcon } from "../../ui/marks/itemIcons";
import { iconLabel, lookOf } from "../../ui/items";
import { PeopleCount } from "./PeopleCount";
import { itemColor } from "./itemColor";
import type { AgendaState } from "../useAgenda";

export function CompactItem({
  agenda,
  item,
  night,
  stayAction,
}: {
  agenda: AgendaState;
  item: StayItem | IdeaItem;
  night?: string;
  stayAction?: "Check in" | "Check out";
}) {
  const { canEdit, closeStops, dragProps, labels, lifted, onEdit, onMenu, openRegion, pick, trip } = agenda;
  const icon =
    stayAction === "Check in"
      ? LogIn
      : stayAction === "Check out"
        ? LogOut
        : itemIcon(lookOf(item), item.subcategory);
  const title = itemTitle(item);
  const guests = item.kind === "stay" && stayAction !== "Check out" ? item.attendeeIds : undefined;
  const people = guests && inParts(trip, guests) ? guests : undefined;
  const reserved = item.kind === "stay" ? item.reservedStay : undefined;
  const description = [
    night && formatDate(night, { weekday: "long", month: "long", day: "numeric" }),
    people && travelerNames(trip, people, undefined, labels),
    reserved ? "Check booking · Booked for " + dateRange(reserved) : item.booked && "Booked",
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
      <span data-name>{title}</span>
      {people && <PeopleCount count={people.length} />}
      {(reserved || item.booked) && (
        <BookingMark
          mismatch={!!reserved}
          label={reserved ? "Check booking · Booked for " + dateRange(reserved) : "Booked"}
        />
      )}
    </>
  );
  return (
    <div
      className={`ag-chip ag-${item.category}`}
      style={itemColor(agenda, item)}
      data-ag-entry={item.id}
      data-people={people?.join(" ")}
      data-lifted={lifted === item.id}
      onContextMenu={(event) => onMenu(event, { kind: "item", id: item.id })}
      {...(stayAction !== "Check out" ? dragProps(item, night) : {})}
    >
      {canEdit ? (
        <button
          type="button"
          {...pick(item.id)}
          className="ag-chip-title"
          data-hint={stayAction}
          aria-label={stayAction ? `${stayAction} ${title}` : title}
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
          aria-label={stayAction ? `${stayAction} ${title}` : title}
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
