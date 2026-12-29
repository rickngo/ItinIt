import { expect, test } from "vitest";
import { agendaItems, collections, decodeTrip, type Trip } from "../../lib/model";
import {
  applyItem,
  changeOf,
  deleteEntry,
  mergeEdit,
  moveEntry,
  sameTrip,
  tripChange,
  updateTripDetails,
  withChange,
} from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { everyDetail } from "../everyDetail";
import { plan } from "../trips";

const coffee = agendaItems(sampleTrip).find((item) => item.title === "Morning coffee")!;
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
  return { ...trip, dayIdeas: [], visits: [], stays: [], journeys: [], nightOverrides: [], splits: [] };
}

test.each(edits)("sending only what changed saves the same trip: %s", (_, base, next) => {
  const received = decodeTrip(withChange(base, sent(base, next)));
  expect(byId(received)).toEqual(byId(decodeTrip(next)));
  expect(sameTrip(byId(mergeEdit(base, received, base)), byId(mergeEdit(base, next, base)))).toBe(true);
});

test("a change holds nothing that stayed the same", () => {
  const change = changeOf({ base: sampleTrip, next: edits[0]![2] });
  expect(change.details).toEqual({});
  expect(Object.keys(change.records)).toEqual(["visits"]);
  expect(change.records.visits!.saved.map((row) => row.id)).toEqual([coffee.id]);
});
