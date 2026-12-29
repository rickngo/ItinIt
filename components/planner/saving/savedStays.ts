import { dateRange } from "@/lib/accommodation";
import { agendaItems, formatDate, type Journey, type StayItem, transportLeg, type Trip } from "@/lib/model";
import { saveJourney } from "@/lib/planning";
import type { EditContext } from "./editContext";

/** What the panels of a stay and of transport can do to the plan. */
export function savedStays({
  trip,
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
    id: string,
    { afterShown, day, reopen }: { afterShown?: () => void; day?: string; reopen?: () => void } = {},
  ): Promise<void> => {
    const stayIn = (trip: Trip) =>
      agendaItems(trip).find((row): row is StayItem => row.kind === "stay" && row.id === id)!;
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
  const changeJourney = async (
    next: Trip,
    base: Trip,
    id: string,
    { afterShown, reopen }: { afterShown?: () => void; reopen?: () => void } = {},
  ): Promise<void> => {
    const partsIn = (trip: Trip) =>
      trip.journeys.find((j) => j.id === id)?.legs.map((leg) => transportLeg(trip, leg)) ?? [];
    const before = partsIn(base);
    const when = (part?: (typeof before)[number]) =>
      part && [part.date, part.departure?.instant, part.arrival?.instant].join();
    const moved = partsIn(next).find((part) => when(part) !== when(before.find((old) => old.id === part.id)));
    await keepChange(next, base, {
      name: before[0]!.label,
      afterShown,
      reveal: () => {
        if (moved && tab === "agenda") jump(moved.date, moved.departure && moved.id);
      },
      reopen,
      saved: () => {
        const placed = moved && agendaItems(next).find((row) => row.id === moved.id);
        if (moved) setResult(placed ? placement(placed) : moved.label + " · " + formatDate(moved.date), true);
      },
    });
  };
  const removeJourney = async (journey: Journey) => {
    const subject = "remove/" + journey.id;
    const name = transportLeg(trip, journey.legs[0]!).label;
    forget(subject);
    try {
      const next = saveJourney(trip, journey, []);
      await settle(next, trip, { background: true, afterShown: () => panels.switchTo() });
    } catch (e) {
      report("remove " + name, e, () => removeJourney(journey), subject);
    }
  };

  return { changeStay, changeJourney, removeJourney };
}
