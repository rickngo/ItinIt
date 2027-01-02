import { type ItemId, transportFor, transportLeg, type Trip, agendaItems, dayOf } from "@/lib/model";
import { addFound } from "../../adding/paste/addFound";
import type { Found } from "../../adding/paste/found";
import type { AfterSaving } from "./afterSaving";
import type { AddTogether } from "./addTogether";
import { firstOf } from "@/lib/sure";

type Kept = {
  clear: () => void;
  reopen: (id?: ItemId) => void;
};

export function newBookings({
  tab,
  travelerId,
  panelFocus,
  jump,
  addTogether,
}: Pick<AfterSaving, "tab" | "travelerId" | "panelFocus" | "jump"> & { addTogether: AddTogether }) {
  function reveal(next: Trip, base: Trip) {
    const old = new Set([...base.stays, ...base.transport].map(({ id }) => id));
    const stay = next.stays
      .filter(({ id }) => !old.has(id))
      .sort((a, b) => a.checkIn.localeCompare(b.checkIn))[0];
    const legs = transportFor(next, travelerId)
      .filter(({ id }) => !old.has(id))
      .map(({ id, legs }) => ({ transport: id, ...transportLeg(next, firstOf(legs)) }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const leg = legs[0];
    if (tab === "transport" && leg) panelFocus.focusNext({ transport: leg.transport });
    if (tab === "stay" && stay) panelFocus.focusNext({ stay: { stay: stay.id, day: stay.checkIn } });
    if (tab !== "agenda") return;
    if (leg && (!stay || leg.date <= stay.checkIn)) {
      if (leg.departure) panelFocus.focusNext({ added: leg.id });
      const placed = agendaItems(next, travelerId).find((row) => row.id === leg.id);
      jump(placed ? dayOf(placed) : leg.date, placed?.id);
    } else if (stay) {
      panelFocus.focusNext({ added: stay.id, night: stay.checkIn });
      jump(stay.checkIn);
    }
  }

  return {
    addBookings(found: Found[], base: Trip, kept: Kept) {
      const count = found.filter((each) => each.picked).length;
      const said = count === 1 ? "Booking added" : count + " bookings added";
      const next = addFound(base, found, travelerId);
      void addTogether(next, base, {
        said,
        problem: "add these bookings",
        shown: () => {
          kept.clear();
          reveal(next, base);
        },
        theirs: kept.clear,
        reopen: kept.reopen,
      });
    },
  };
}
