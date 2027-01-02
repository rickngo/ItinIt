import { expect, test } from "vitest";
import { recordKinds, decodeTrip, type Trip } from "../../lib/model";
import {
  applyItem,
  changeOf,
  deleteItem,
  moveItem,
  raiseRevisions,
  tripChange,
  updateTripDetails,
  withChange,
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
    ...recordKinds.map((key) => ({ [key]: trip[key].toSorted((a, b) => a.id.localeCompare(b.id)) })),
  ) as Trip;

const edits: [string, Trip, Trip][] = [
  ["a note", sampleTrip, applyItem(sampleTrip, { ...coffee, notes: "By the window" })],
  ["a new visit", sampleTrip, plan(sampleTrip, "Tea house", "2027-04-06", "15:00")],
  ["a removal", sampleTrip, deleteItem(sampleTrip, coffee.id)],
  ["a visit that moves to Anytime", sampleTrip, moveItem(sampleTrip, coffee.id, { date: "2027-04-07" })],
  ["the title", sampleTrip, updateTripDetails(sampleTrip, { ...sampleTrip, title: "Kyoto again" })],
  ["every kind of detail", { ...sampleTrip, ...emptied(everyDetail()) }, everyDetail()],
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
  expect(byId(decodeTrip(withChange(base, sent(base, next))))).toEqual(byId(decodeTrip(next)));
});

test("a change holds nothing that stayed the same", () => {
  const change = changeOf({ base: sampleTrip, next: edits[0]![2] });
  expect(change.details).toEqual({});
  expect(Object.keys(change.records)).toEqual(["visits"]);
  expect(change.records.visits!.saved.map((row) => row.id)).toEqual([coffee.id]);
  expect(change.records.visits!.removed).toEqual([]);
});

test("a change names what is gone, and nothing else", () => {
  const next = deleteItem(sampleTrip, coffee.id);
  const change = changeOf({ base: sampleTrip, next });
  expect(change.records).toEqual({ visits: { saved: [], removed: [coffee.id] } });
  expect(withChange(sampleTrip, change)).toEqual(next);
});

test("records that changed get a new revision, and the rest keep theirs", () => {
  const [first, second] = sampleTrip.visits;
  const next = { ...sampleTrip, visits: [{ ...first!, notes: "Changed" }, ...sampleTrip.visits.slice(1)] };
  const raised = raiseRevisions(sampleTrip, next);
  expect(raised.visits[0]!.revision).toBe(first!.revision + 1);
  expect(raised.visits[1]).toEqual(second);
  expect(raiseRevisions(sampleTrip, raised)).toEqual(raised);
});
