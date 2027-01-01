import { blankItem } from "../components/ui/items";
import { quickItem } from "../components/visits/quickItems";
import {
  agendaItems,
  emptyTrip,
  type ItemDraft,
  makeRange,
  newId,
  newRow,
  type SavedActivity,
  type Trip,
} from "../lib/model";
import { applyItem, planSeparately } from "../lib/planning";
import { addTravelers } from "../lib/planning/travelers";
import { sampleTrip } from "../lib/sampleTrip";

export const lisbon = (title: string, days = 4) =>
  emptyTrip({
    id: newId(),
    title,
    destination: "Lisbon, Portugal",
    startDate: "2027-05-05",
    endDate: "2027-05-0" + (4 + days),
    timeZone: "Europe/Lisbon",
  });

/** Everything but transport, which has an editor of its own. */
export const editableItems = (...args: Parameters<typeof agendaItems>) =>
  agendaItems(...args).filter((item) => item.kind !== "leg");

export function plan(trip: Trip, title: string, date: string, time: string, more: Partial<ItemDraft> = {}) {
  return applyItem(trip, { ...blankItem(date, time, "activity"), kind: "visit", title, ...more });
}

export function save(trip: Trip, kind: SavedActivity["kind"], ...names: string[]): Trip {
  const activities = names.map((name) => ({ ...newRow(trip), kind, name }));
  return { ...trip, activities: [...trip.activities, ...activities] };
}

export const copyTrip = (trip: Trip, id = newId()): Trip =>
  JSON.parse(JSON.stringify(trip).replaceAll(trip.id, id));

export function manyRegions(trip: Trip): Trip {
  const names = ["Higashiyama", "Gion", "Arashiyama", "Downtown", "Fushimi", "Sakyo"];
  return {
    ...structuredClone(trip),
    activities: trip.activities.map(({ subRegion, ...a }) => ({
      ...a,
      region: names.find((name) => name === subRegion),
    })),
  };
}

export const allApart = (...names: string[]) =>
  names.reduce(
    (trip, id) =>
      planSeparately(trip, {
        time: makeRange("2027-04-10", "11:00", "13:00", trip.timeZone),
        forId: id,
        joining: [id],
        guests: [],
        action: "fresh",
        choices: {},
        keepBookings: true,
      }),
    addTravelers(
      sampleTrip,
      ["local-traveler", ...names].map((id) => ({ ...newRow(sampleTrip, id), name: id })),
    ),
  );

export const apart = planSeparately(
  addTravelers(
    sampleTrip,
    ["local-traveler", "Maya"].map((id) => ({ ...newRow(sampleTrip, id), name: id })),
  ),
  {
    time: makeRange("2027-04-06", "10:00", "11:30", sampleTrip.timeZone),
    forId: "Maya",
    joining: ["Maya"],
    guests: [],
    action: "fresh",
    choices: {},
    keepBookings: true,
  },
);

/** Alex, Maya and Sam in Kyoto. After a night together, Sam sleeps elsewhere, then nowhere. */
export function sleepingApart(): Trip {
  const [house, guesthouse, hotel] = ["Shared House", "Quiet Guesthouse", "Solo Hotel"];
  const people = { "local-traveler": "Alex", Maya: "Maya", Sam: "Sam" };
  const { timeZone, startDate, endDate } = sampleTrip;
  const empty = emptyTrip({
    id: newId(),
    title: "Kyoto apart",
    destination: "Kyoto",
    startDate,
    endDate,
    timeZone,
  });
  const rows = Object.entries(people).map(([id, name]) => ({ ...newRow(empty, id), name }));
  const base = addTravelers(empty, rows);
  const trip = save(base, "stay", house!, guesthouse!, hotel!);
  const stay = (name: string, checkIn: string, checkOut: string, travelerIds?: string[]) => {
    const { id } = trip.activities.find((place) => place.name === name)!;
    const dates = { checkIn: "2027-04-" + checkIn, checkOut: "2027-04-" + checkOut };
    const options = [{ activityId: id }];
    return { ...newRow(trip), ...dates, options, primaryActivityId: id, bookings: [], travelerIds };
  };
  const pair = ["local-traveler", "Maya"];
  const ride = (from: string, to: string, hour: string, travelerIds?: string[]) => ({
    ...newRow(trip),
    legs: [
      {
        id: newId(),
        type: "Train" as const,
        route: { from, to },
        time: makeRange("2027-04-06", hour + ":00", hour + ":30", trip.timeZone),
        travelerIds,
      },
    ],
  });
  return {
    ...trip,
    stays: [stay(house!, "05", "06"), stay(guesthouse!, "06", "10", pair), stay(hotel!, "06", "08", ["Sam"])],
    transport: [ride("Kyoto", "Nara", "09"), ride("Nara", "Uji", "12", pair)],
  };
}

/** Three travelers with a run for Maya and Sam, shopping for Maya and snacks for everyone, all on one day. */
export function anytimeForSome(): Trip {
  const add = (trip: Trip, name: string, attendeeIds?: string[]) =>
    applyItem(trip, { ...quickItem("2027-04-07", undefined, name), attendeeIds });
  const run = add(sleepingApart(), "Morning run", ["Maya", "Sam"]);
  return add(add(run, "Shopping", ["Maya"]), "Buy snacks");
}
