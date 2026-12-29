"use client";

import { createElement } from "react";
import { LogIn, LogOut, type LucideProps } from "lucide-react";
import { dateRange } from "@/lib/stays";
import { formatDate, type IdeaItem, itemTitle, type StayItem } from "@/lib/model";
import { BookingMark } from "../../ui/marks/BookingMark";
import { itemIcon } from "../../ui/marks/itemIcons";
import { iconLabel, lookOf } from "../../ui/items";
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
  const { canEdit, closeStops, dragProps, lifted, onEdit, onMenu, openRegion, pick } = agenda;
  const icon =
    stayAction === "Check in"
      ? LogIn
      : stayAction === "Check out"
        ? LogOut
        : itemIcon(lookOf(item), item.subcategory);
  const title = itemTitle(item);
  const reserved = item.kind === "stay" ? item.reservedStay : undefined;
  const description = [
    night && formatDate(night, { weekday: "long", month: "long", day: "numeric" }),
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
