import { useState } from "react";
import { defaultGuests, nightInfo } from "@/lib/accommodation";
import { addDays, type HotelStay, newRow, type SavedActivity, stayOptions } from "@/lib/model";
import { chooseHotel } from "@/lib/planning";
import type { ActivityDetails } from "../library/activityDetails";
import { itemValues, valuesToItem } from "../library/useActivityEdits";
import type { VisitEditor } from "../planner/useVisitPanels";
import { blankItem } from "../ui/items";
import type { StayPlan } from "./stayPlan";

/** A stay that isn't on the itinerary yet, at a saved hotel or at one that its name will make. */
export function useNewStay(editor: VisitEditor, changed: () => void) {
  const { base: trip, initial, travelerId, stayCandidates } = editor;
  const hotels = trip.activities
    .filter((a) => a.kind === "hotel")
    .sort((a, b) => a.name.localeCompare(b.name));
  const [plan, setPlan] = useState<StayPlan>(() => {
    const hotel = { ...blankItem(null, null, "hotel"), title: initial.title };
    const first = stayCandidates?.[0] ?? initial.activityId;
    const stay: HotelStay = {
      ...newRow(trip, initial.id),
      activityId: first ?? hotel.id,
      checkIn: initial.date!,
      checkOut: initial.endDate ?? addDays(initial.date!, 1),
      bookings: [],
      ...(stayCandidates && {
        options: stayCandidates.map((activityId) => ({ activityId })),
        comparing: true,
      }),
    };
    return { stay, added: first ? [] : [hotel] };
  });
  // Until somebody chooses who stays, it is the group that is together that evening.
  const [chosen, choose] = useState(false);
  const { activityId } = plan.stay;
  const hours = plan.added.find((h) => h.id === activityId) ?? hotels.find((h) => h.id === activityId);
  const guests = chosen
    ? plan.stay.travelerIds
    : defaultGuests(trip, travelerId, plan.stay.checkIn, plan.stay.arrival || hours?.policyIn);
  const stay = {
    ...plan.stay,
    travelerIds: guests && guests.length < trip.travelers.length ? guests : undefined,
  };
  const update = (change: (plan: StayPlan) => StayPlan) => {
    setPlan(change);
    changed();
  };
  const several = stayOptions(stay).length > 1;
  const unsaved = several ? undefined : plan.added[0];
  const query = unsaved?.title.trim().toLowerCase() ?? "";
  const called = query ? hotels.filter((hotel) => hotel.name.toLowerCase() === query) : [];

  /** The same stay at another hotel. Its dates, booking and price stay. */
  function at({ stay }: StayPlan, id: string): HotelStay {
    const move = <T extends { activityId: string }>(row: T) => ({ ...row, activityId: id });
    return {
      ...stay,
      activityId: id,
      options: stay.options?.map(move),
      bookings: stay.bookings.map(move),
    };
  }
  const pick = (id: string) => update((now) => ({ stay: at(now, id), added: [] }));
  function rename(title: string) {
    update((now) => {
      const [hotel] = now.added;
      if (hotel) return { ...now, added: [{ ...hotel, title }] };
      const other = { ...blankItem(null, null, "hotel"), title };
      return { stay: at(now, other.id), added: [other] };
    });
  }
  function newDetails(id: string): ActivityDetails | undefined {
    const hotel = plan.added.find((item) => item.id === id);
    return (
      hotel && {
        trip,
        activity: { ...newRow(trip, id), name: hotel.title, kind: "hotel", regionId: null },
        values: itemValues(hotel),
        keepsMistakes: false,
        change: (changes) =>
          update((now) => ({
            ...now,
            added: now.added.map((item) =>
              item.id === id ? { ...item, ...valuesToItem({ ...itemValues(item), ...changes }) } : item,
            ),
          })),
      }
    );
  }
  return {
    plan: { ...plan, stay },
    several,
    hotels,
    night: nightInfo(trip, initial.date!, trip.travelers.find((t) => t.id === travelerId)?.id),
    save: (next: StayPlan) => {
      if (next.stay.travelerIds !== stay.travelerIds) choose(true);
      // Nothing is planned yet, so a second hotel leaves the choice open.
      const comparing = !several && stayOptions(next.stay).length > 1;
      update(() => ({ ...next, stay: comparing ? chooseHotel(next.stay) : next.stay }));
    },
    newDetails,
    name: unsaved ? unsaved.title : hotels.find((hotel) => hotel.id === activityId)?.name,
    /** Saved hotels that the name could mean. */
    matches: (unsaved ? hotels : []).filter((hotel: SavedActivity) =>
      hotel.name.toLowerCase().includes(query),
    ),
    /** Several saved hotels have this name, and one has to be chosen. */
    unclear: called.length > 1,
    pick,
    rename,
    settle: () => {
      if (called.length === 1) pick(called[0]!.id);
    },
    /** The plan as it is saved: a name that belongs to one saved hotel means that hotel. */
    settled: (): StayPlan => {
      const now = { ...plan, stay };
      return called.length === 1 ? { stay: at(now, called[0]!.id), added: [] } : now;
    },
  };
}
