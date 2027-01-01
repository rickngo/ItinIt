import { dateRange } from "@/lib/stays";
import {
  type TransportId,
  type StayId,
  agendaItems,
  formatDate,
  type Transport,
  type StayItem,
  transportLeg,
  type Trip,
  dayOf,
} from "@/lib/model";
import { saveTransport } from "@/lib/planning";
import type { EditContext } from "./editContext";
import { firstOf, sure } from "@/lib/sure";

/** What the panels of a stay and of transport can do to the plan. */
export function savedStays({
  trip,
  names: { travelerId },
  page: { jump, tab },
  panels,
  saves: { settle },
  notices: { forget, report, setResult },
  keepChange,
  words: { bookingNotice, placement },
}: EditContext) {
  const changeStay = async (
    next: Trip,
    base: Trip,
    id: StayId,
    { afterShown, day, reopen }: { afterShown?: () => void; day?: string; reopen?: () => void } = {},
  ): Promise<void> => {
    const stayIn = (trip: Trip) =>
      sure(agendaItems(trip).find((row): row is StayItem => row.kind === "stay" && row.id === id));
    const before = stayIn(base);
    const after = stayIn(next);
    const moved = before.date !== after.date || before.endDate !== after.endDate;
    await keepChange(next, base, {
      name: before.title,
      afterShown,
      reveal: () => {
        if (moved && tab === "agenda") jump(day ?? after.date);
      },
      reopen,
      saved: () => {
        if (moved)
          setResult(
            after.title +
              " · " +
              dateRange({ checkIn: after.date, checkOut: after.endDate }) +
              bookingNotice(after),
            true,
          );
      },
    });
  };
  const changeTransport = async (
    next: Trip,
    base: Trip,
    id: TransportId,
    { afterShown, reopen }: { afterShown?: () => void; reopen?: () => void } = {},
  ): Promise<void> => {
    const legsIn = (trip: Trip) =>
      trip.transport.find((j) => j.id === id)?.legs.map((leg) => transportLeg(trip, leg)) ?? [];
    const before = legsIn(base);
    const when = (leg?: (typeof before)[number]) =>
      leg && [leg.date, leg.departure?.instant, leg.arrival?.instant].join();
    const moved = legsIn(next).find((leg) => when(leg) !== when(before.find((old) => old.id === leg.id)));
    await keepChange(next, base, {
      name: firstOf(before).label,
      afterShown,
      reveal: () => {
        if (!moved || tab !== "agenda") return;
        const placed = agendaItems(next, travelerId).find((row) => row.id === moved.id);
        jump(placed ? dayOf(placed) : moved.date, placed?.id);
      },
      reopen,
      saved: () => {
        const placed = moved && agendaItems(next).find((row) => row.id === moved.id);
        if (moved) setResult(placed ? placement(placed) : moved.label + " · " + formatDate(moved.date), true);
      },
    });
  };
  const removeTransport = async (transport: Transport) => {
    const subject = "remove/" + transport.id;
    const name = transportLeg(trip, firstOf(transport.legs)).label;
    forget(subject);
    try {
      const next = saveTransport(trip, transport, []);
      await settle(next, trip, { background: true, afterShown: () => panels.closeItem(transport.id) });
    } catch (e) {
      report("remove " + name, e, () => removeTransport(transport), subject);
    }
  };

  return { changeStay, changeTransport, removeTransport };
}
