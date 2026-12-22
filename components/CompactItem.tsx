"use client";

import { createElement } from "react";
import { LogIn, LogOut } from "lucide-react";
import { dateRange } from "@/lib/accommodation";
import { formatDate, itemTitle } from "@/lib/model";
import type { Item } from "@/lib/model";
import { BookingMark } from "./BookingMark";
import { itemColor } from "./itemColor";
import { itemIcon } from "./itemIcons";
import type { AgendaState } from "./useAgenda";

/** A stay, an anytime idea or a possible stop, in one line. */
export function CompactItem({
  agenda,
  item,
  night,
  stayAction,
}: {
  agenda: AgendaState;
  item: Item;
  night?: string;
  stayAction?: "Check in" | "Check out";
}) {
  const { canEdit, closeStops, dragProps, onEdit, openRegion, pick } = agenda;
  const icon =
    stayAction === "Check in"
      ? LogIn
      : stayAction === "Check out"
        ? LogOut
        : itemIcon(item.category, item.subcategory);
  const title = itemTitle(item);
  const description = [
    night && formatDate(night, { weekday: "long", month: "long", day: "numeric" }),
    item.reservedStay
      ? "Check booking · Booked for " + dateRange(item.reservedStay)
      : item.booked && "Booked",
  ]
    .filter(Boolean)
    .join(" · ");
  const content = (
    <>
      {createElement(icon, { size: 14, "aria-hidden": true })}
      <span data-name>{title}</span>
      {(item.reservedStay || item.booked) && (
        <BookingMark
          mismatch={!!item.reservedStay}
          label={item.reservedStay ? "Check booking · Booked for " + dateRange(item.reservedStay) : "Booked"}
        />
      )}
    </>
  );
  return (
    <div
      className={`ag-chip ag-${item.category}`}
      style={itemColor(agenda, item)}
      data-ag-entry={item.id}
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
            if (item.blockId && openRegion === item.blockId) closeStops();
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
