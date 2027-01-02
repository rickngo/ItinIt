import { blankItem } from "../components/ui/items";
import { quickItem } from "../components/visits/quickItems";
import {
  agendaItems,
  emptyTrip,
  instantAt,
  type ItemDraft,
  makeRange,
  newId,
  newRow,
  type SavedActivity,
  type Trip,
  type TravelerId,
} from "../lib/model";
import { applyItem, planSeparately } from "../lib/planning";
import { addTravelers } from "../lib/planning/travelers";
import { sampleTrip } from "../lib/sampleTrip";
import { idFor, traveler, me } from "./ids";

export const lisbon = (title: string, days = 4) =>
  emptyTrip({
    id: newId(),
    title,
    destination: "Lisbon, Portugal",
    startDate: "2027-05-05",
    endDate: "2027-05-0" + (4 + days),
    timeZone: "Europe/Lisbon",
  });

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
    (trip, name) =>
      planSeparately(trip, {
        time: makeRange("2027-04-10", "11:00", "13:00", trip.timeZone),
        forId: idFor(name),
        joining: [idFor(name)],
        guests: [],
        action: "fresh",
        choices: {},
        keepBookings: true,
      }),
    addTravelers(sampleTrip, [
      traveler(sampleTrip, "local-traveler", me),
      ...names.map((name) => traveler(sampleTrip, name)),
    ]),
  );

export const apart = planSeparately(
  addTravelers(sampleTrip, [traveler(sampleTrip, "local-traveler", me), traveler(sampleTrip, "Maya")]),
  {
    time: makeRange("2027-04-06", "10:00", "11:30", sampleTrip.timeZone),
    forId: idFor("Maya"),
    joining: [idFor("Maya")],
    guests: [],
    action: "fresh",
    choices: {},
    keepBookings: true,
  },
);

export function sleepingApart(): Trip {
  const [house, guesthouse, hotel] = ["Shared House", "Quiet Guesthouse", "Solo Hotel"];
  const { timeZone, startDate, endDate } = sampleTrip;
  const empty = emptyTrip({
    id: newId(),
    title: "Kyoto apart",
    destination: "Kyoto",
    startDate,
    endDate,
    timeZone,
  });
  const rows = [traveler(empty, "Alex", me), traveler(empty, "Maya"), traveler(empty, "Sam")];
  const base = addTravelers(empty, rows);
  const trip = save(base, "stay", house!, guesthouse!, hotel!);
  const stay = (name: string, checkIn: string, checkOut: string, travelerIds?: TravelerId[]) => {
    const { id } = trip.activities.find((place) => place.name === name)!;
    const dates = { checkIn: "2027-04-" + checkIn, checkOut: "2027-04-" + checkOut };
    const options = [{ activityId: id }];
    return { ...newRow(trip), ...dates, options, primaryActivityId: id, bookings: [], travelerIds };
  };
  const pair = [me, idFor("Maya")];
  const ride = (from: string, to: string, hour: string, travelerIds?: TravelerId[]) => ({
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
    stays: [
      stay(house!, "05", "06"),
      stay(guesthouse!, "06", "10", pair),
      stay(hotel!, "06", "08", [idFor("Sam")]),
    ],
    transport: [ride("Kyoto", "Nara", "09"), ride("Nara", "Uji", "12", pair)],
  };
}

export function flyingTogether(): Trip {
  const empty = { ...lisbon("Japan together"), destination: "Tokyo", timeZone: "Asia/Tokyo" };
  const people = [traveler(empty, "Alex", me), traveler(empty, "Maya"), traveler(empty, "Sam")];
  const at = (day: string, time: string, zone: string) => ({ zone, instant: instantAt(day, time, zone) });
  const flight = {
    id: newId(),
    type: "Flight" as const,
    route: { from: "YEG", to: "HND" },
    time: {
      start: at("2027-05-05", "11:00", "America/Edmonton"),
      end: at("2027-05-06", "14:30", "Asia/Tokyo"),
    },
  };
  return { ...addTravelers(empty, people), transport: [{ ...newRow(empty), legs: [flight] }] };
}

export function anytimeForSome(): Trip {
  const add = (trip: Trip, name: string, attendeeIds?: TravelerId[]) =>
    applyItem(trip, { ...quickItem("2027-04-07", undefined, name), attendeeIds });
  const run = add(sleepingApart(), "Morning run", [idFor("Maya"), idFor("Sam")]);
  return add(add(run, "Shopping", [idFor("Maya")]), "Buy snacks");
}

export const exploreGion = sampleTrip.visits.find((visit) => visit.holds)!;
export const matcha = sampleTrip.dayIdeas.find((idea) => idea.placement.kind === "parent")!;
