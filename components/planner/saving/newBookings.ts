import {
  type ItemId,
  type TravelerId,
  transportFor,
  transportLeg,
  type Trip,
  agendaItems,
  dayOf,
} from "@/lib/model";
import { addFound } from "../../adding/paste/addFound";
import type { Found } from "../../adding/paste/found";
import type { AfterSaving } from "./afterSaving";
import { firstOf } from "@/lib/sure";

type Kept = {
  /** The paste isn't needed any more, because the trip shows it. */
  clear: () => void;
  reopen: (id?: ItemId) => void;
};

export function newBookings({
  tab,
  travelerId,
  planningFor,
  panelFocus,
  commitEdit,
  jump,
  report,
  setResult,
}: AfterSaving & { planningFor: { id: TravelerId } }) {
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

  async function send(next: Trip, base: Trip, said: string, { clear, reopen }: Kept): Promise<void> {
    let adjusting: ItemId | undefined;
    try {
      const saved = await commitEdit(next, base, {
        background: true,
        adjust: ({ id }) => (adjusting = id),
        afterShown: () => {
          clear();
          reveal(next, base);
        },
        theirs: clear,
      });
      if (saved) setResult(said, true);
      else if (saved === false) reopen(adjusting);
    } catch (e) {
      report("add these bookings", e, () => send(next, base, said, { clear, reopen }));
    }
  }
  return {
    addBookings(found: Found[], base: Trip, kept: Kept) {
      const count = found.filter((each) => each.picked).length;
      const said = count === 1 ? "Booking added" : count + " bookings added";
      void send(addFound(base, found, planningFor.id), base, said, kept);
    },
  };
}
