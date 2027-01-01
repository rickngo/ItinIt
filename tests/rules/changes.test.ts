import { expect, test } from "vitest";
import { type Collection, collections, decodeTrip, type Trip } from "../../lib/model";
import {
  applyItem,
  changeOf,
  deleteEntry,
  moveEntry,
  newsBetween,
  tripChange,
  updateTripDetails,
  withNews,
} from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { everyDetail } from "../everyDetail";
import { editableItems, plan } from "../trips";

const coffee = editableItems(sampleTrip).find((item) => item.title === "Morning coffee")!;
const sent = (base: Trip, next: Trip) =>
  tripChange.parse(JSON.parse(JSON.stringify(changeOf({ base, next }))));
const byId = (trip: Trip) =>
  Object.assign(
    { ...trip },
    ...collections.map((key) => ({ [key]: trip[key].toSorted((a, b) => a.id.localeCompare(b.id)) })),
  ) as Trip;

const edits: [string, Trip, Trip][] = [
  ["a note", sampleTrip, applyItem(sampleTrip, { ...coffee, notes: "By the window" })],
  ["a new visit", sampleTrip, plan(sampleTrip, "Tea house", "2027-04-06", "15:00")],
  ["a removal", sampleTrip, deleteEntry(sampleTrip, coffee.id)],
  ["a visit that moves to Anytime", sampleTrip, moveEntry(sampleTrip, coffee.id, { date: "2027-04-07" })],
  ["the title", sampleTrip, updateTripDetails(sampleTrip, { ...sampleTrip, title: "Kyoto again" })],
  ["every kind of detail", { ...sampleTrip, ...emptied(everyDetail("me")) }, everyDetail("me")],
];
function emptied(trip: Trip): Trip {
  return {
    ...trip,
    dayIdeas: [],
    visits: [],
    stays: [],
    transport: [],
    nightOverrides: [],
    separatePlans: [],
  };
}

test.each(edits)("sending only what changed saves the same trip: %s", (_, base, next) => {
  const { details, records } = sent(base, next);
  const list = (key: Collection) => records[key] ?? { saved: [], removed: [] };
  const changed = collections.flatMap((key) => [
    ...list(key).saved.map((row) => row.id),
    ...list(key).removed,
  ]);
  const saved = Object.fromEntries(collections.map((key) => [key, list(key).saved]));
  const news = { ...base, ...details, ...saved } as Parameters<typeof withNews>[1]["news"];
  expect(byId(decodeTrip(withNews(base, { changed, news })))).toEqual(byId(decodeTrip(next)));
});

test("a change holds nothing that stayed the same", () => {
  const change = changeOf({ base: sampleTrip, next: edits[0]![2] });
  expect(change.details).toEqual({});
  expect(Object.keys(change.records)).toEqual(["visits"]);
  expect(change.records.visits!.saved.map((row) => row.id)).toEqual([coffee.id]);
  expect(change.records.visits!.removed).toEqual([]);
});

test("news names what is gone, and nothing else", () => {
  const next = deleteEntry(sampleTrip, coffee.id);
  const news = newsBetween(sampleTrip, next);
  expect(news.changed).toEqual([coffee.id]);
  expect(withNews(sampleTrip, news)).toEqual(next);
});

test("news between two versions has a record whose revision alone changed", () => {
  const next = structuredClone(sampleTrip);
  next.visits[0]!.revision++;
  const news = newsBetween(sampleTrip, next);
  expect(news.changed).toEqual([next.visits[0]!.id]);
  expect(withNews(sampleTrip, news)).toEqual(next);
});
