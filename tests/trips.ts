import { blankItem } from "../components/ui/items";
import {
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

/** A fictional trip without plans. Tests that aren't about creating a trip start from one. */
export const lisbon = (title: string, days = 4) =>
  emptyTrip({
    id: newId(),
    title,
    destination: "Lisbon, Portugal",
    startDate: "2027-05-05",
    endDate: "2027-05-0" + (4 + days),
    timeZone: "Europe/Lisbon",
  });

/** The trip with one more timed plan, as its form would save it. It lasts an hour unless told otherwise. */
export function plan(trip: Trip, title: string, date: string, time: string, more: Partial<ItemDraft> = {}) {
  return applyItem(trip, { ...blankItem(date, time, "activity"), kind: "visit", title, ...more });
}

/** The trip with more names in its library. */
export function save(trip: Trip, kind: SavedActivity["kind"], ...names: string[]): Trip {
  const activities = names.map((name) => ({ ...newRow(trip), kind, name, regionId: null }));
  return { ...trip, activities: [...trip.activities, ...activities] };
}

/** The same plans under a new ID, so that tests can share a database. */
export const copyTrip = (trip: Trip, id = newId()): Trip =>
  JSON.parse(JSON.stringify(trip).replaceAll(trip.id, id));

/** The sample trip, where Maya skips the bamboo grove. */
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
