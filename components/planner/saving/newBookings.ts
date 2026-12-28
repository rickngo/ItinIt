import { journeysFor, transportLeg, type Trip } from "@/lib/model";
import { addFound } from "../../adding/paste/addFound";
import type { Found } from "../../adding/paste/found";
import type { useNotices } from "../header/useNotices";
import type { usePanelFocus } from "../panels/usePanelFocus";
import type { PlannerTab } from "../usePlanner";
import type { TripSaves } from "./useTripSaves";

type Kept = {
  /** The paste isn't needed any more, because the trip shows it. */
  clear: () => void;
  reopen: (id?: string) => void;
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
}: {
  tab: PlannerTab;
  travelerId: string;
  planningFor: { id: string };
  panelFocus: ReturnType<typeof usePanelFocus>;
  commitEdit: TripSaves["commitEdit"];
  jump: (day: string, entry?: string) => void;
  report: ReturnType<typeof useNotices>["report"];
  setResult: (text: string, undoable?: boolean) => void;
}) {
  function reveal(next: Trip, base: Trip) {
    const old = new Set([...base.stays, ...base.journeys].map(({ id }) => id));
    const stay = next.stays
      .filter(({ id }) => !old.has(id))
      .sort((a, b) => a.checkIn.localeCompare(b.checkIn))[0];
    const legs = journeysFor(next, travelerId)
      .filter(({ id }) => !old.has(id))
      .map(({ id, legs }) => ({ journey: id, ...transportLeg(next, legs[0]!) }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const leg = legs[0];
    if (tab === "transport" && leg) panelFocus.focusNext({ journey: leg.journey });
    if (tab === "hotel" && stay) panelFocus.focusNext({ stay: { stay: stay.id, day: stay.checkIn } });
    if (tab !== "agenda") return;
    if (leg && (!stay || leg.date <= stay.checkIn)) {
      if (leg.departure) panelFocus.focusNext({ added: leg.id });
      jump(leg.date, leg.departure && leg.id);
    } else if (stay) {
      panelFocus.focusNext({ added: stay.id, night: stay.checkIn });
      jump(stay.checkIn);
    }
  }

  async function send(next: Trip, base: Trip, said: string, { clear, reopen }: Kept): Promise<void> {
    let adjusting: string | undefined;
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
