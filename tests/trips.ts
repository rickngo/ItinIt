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

/** The sample trip with a region for each part of the city, and a few activities without one. */
export function manyRegions(trip: Trip): Trip {
  const names = ["Higashiyama", "Gion", "Arashiyama", "Downtown", "Fushimi", "Sakyo"];
  return {
    ...structuredClone(trip),
    regions: names.map((name) => ({ ...newRow(trip, "region-" + name), name })),
    activities: trip.activities.map(({ subRegion, ...a }) => ({
      ...a,
      regionId: names.includes(subRegion ?? "") ? "region-" + subRegion : null,
    })),
  };
}

/** The trip as it was saved while an outing was a record of its own, before parent activities. */
export function withOutings(trip: Trip) {
  const { visits, activities, dayIdeas, ...rest } = structuredClone(trip);
  const parents = visits.filter((v) => v.holds);
  const activityOf = (v: Trip["visits"][number]) =>
    activities.find((a) => v.plan.kind === "activity" && a.id === v.plan.activityId)!;
  const outings = new Set(parents.map(activityOf));
  return {
    ...rest,
    categories: [],
    activities: activities.filter((a) => !outings.has(a)),
    blocks: parents.map((v) => ({
      id: v.id,
      tripId: v.tripId,
      revision: v.revision,
      time: v.time,
      title: activityOf(v).name,
      regionId: activityOf(v).regionId,
    })),
    visits: visits
      .filter((v) => !v.holds)
      .map(({ parentId, ...v }) => ({ ...v, regionBlockId: parentId ?? null })),
    dayIdeas: dayIdeas.map((i) =>
      i.placement.kind === "parent"
        ? { ...i, placement: { kind: "region", blockId: i.placement.parentId } }
        : i,
    ),
  };
}

/** The sample trip, where everyone goes their own way on the last day, during the train they share. */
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
