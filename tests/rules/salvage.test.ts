import { expect, test } from "vitest";
import { type RecordKind, decodeTrip, type TimeRange, type Trip, validateTrip } from "../../lib/model";
import { salvageTrip } from "../../lib/planning";
import { everyDetail } from "../everyDetail";
import { idFor } from "../ids";

type Fields = Record<string, unknown>;
const years = (time: TimeRange) => JSON.parse(JSON.stringify(time).replaceAll('"2027', '"2029')) as TimeRange;
function broken(change: (trip: Trip) => void) {
  const trip = everyDetail();
  change(trip);
  const saved: unknown = JSON.parse(JSON.stringify(trip));
  expect(() => decodeTrip(saved)).toThrow();
  return salvageTrip(saved);
}
const put = (record: object, fields: Fields) => void Object.assign(record, fields);
const of = <K extends RecordKind>(trip: Trip, kind: K, id: string) =>
  (trip[kind] as Trip[K][number][]).find((r) => r.id === idFor(id))!;
const late = (record: { time: TimeRange }) => put(record, { time: years(record.time) });
const ids = (trip: Trip, kind: "visits" | "stays" | "transport" | "dayIdeas" | "separatePlans") =>
  trip[kind].map((r) => r.id);

test("only the plan that breaks a rule is left out, by its name", () => {
  const cases: [string, (trip: Trip) => void][] = [
    ["Quick", (t) => late(of(t, "visits", "v2"))],
    ["Either", (t) => put(of(t, "visits", "v4").plan, { candidateActivityIds: undefined })],
    ["Museum", (t) => put(of(t, "dayIdeas", "i1").placement, { date: "2029-01-01" })],
    ["Hotel A, Hotel B", (t) => put(of(t, "stays", "st1"), { checkOut: "2029-01-01" })],
    ["Tokyo → Nara", (t) => put(of(t, "transport", "j2").legs[1]!.pending!, { arrivalDate: "2027-04-01" })],
    ["Transport", (t) => put(of(t, "transport", "j1"), { legs: null })],
    ["Night without a stay", (t) => put(of(t, "nightOverrides", "n1"), { day: "2029-01-01" })],
    ["Night without a stay", (t) => put(of(t, "nightOverrides", "n1"), { id: idFor("a1") })],
    ["Apart", (t) => put(of(t, "separatePlans", "s1"), { paths: null })],
  ];
  const whole = everyDetail();
  const count = (trip: Trip) =>
    ids(trip, "visits").length +
    ids(trip, "stays").length +
    ids(trip, "transport").length +
    ids(trip, "dayIdeas").length +
    ids(trip, "separatePlans").length +
    trip.nightOverrides.length;
  for (const [title, change] of cases) {
    const { trip, plans } = broken(change)!;
    expect(plans.map((p) => p.title)).toEqual([title]);
    validateTrip(trip);
    expect(count(trip), title).toBe(count(whole) - 1);
  }
});

test("what can still be read of a damaged plan is shown", () => {
  const visit = broken((t) => late(of(t, "visits", "v1")));
  expect(visit!.plans[0]).toMatchObject({
    title: "Museum",
    when: "Apr 2, 2029 · 9:00 AM–3:00 PM",
    address: "1 St",
    bookings: ["R1"],
    notes: "vn",
  });
});

test("what belonged to a damaged plan stays on the itinerary", () => {
  const parent = broken((t) => late(of(t, "visits", "v1")))!;
  expect(parent.plans.map((p) => p.title)).toEqual(["Museum"]);
  expect(parent.trip.visits.find((v) => v.id === idFor("v2"))!.parentId).toBeUndefined();
  expect(ids(parent.trip, "dayIdeas")).toEqual([idFor("i1"), idFor("i2")]);
  const separatePlans = broken((t) => late(of(t, "separatePlans", "s1")))!;
  expect(separatePlans.plans.map((p) => p.title)).toEqual(["Apart"]);
  expect(new Set(ids(separatePlans.trip, "visits"))).toEqual(
    new Set(["v1", "v2", "v3", "v4"].map((name) => idFor(name))),
  );
  expect(separatePlans.trip.visits.some((v) => v.pathId)).toBe(false);
});

test("a trip whose own details are wrong isn’t opened without its plans", () => {
  expect(broken((t) => put(t, { title: "" }))).toBeUndefined();
  expect(broken((t) => put(t, { endDate: t.startDate }))).toBeUndefined();
  expect(broken((t) => put(t.travelers[1]!, { name: "" }))).toBeUndefined();
  expect(broken((t) => put(t, { visits: undefined }))).toBeUndefined();
  expect(salvageTrip(null)).toBeUndefined();
});

test("what was inside a plan that no longer holds others goes back on its day", () => {
  const trip = structuredClone(everyDetail());
  delete of(trip, "visits", "v1").holds;
  late(of(trip, "visits", "v3"));
  const found = salvageTrip(trip)!;
  expect(found.plans).toHaveLength(1);
  expect(ids(found.trip, "visits")).toContain(idFor("v2"));
  expect(ids(found.trip, "dayIdeas")).toContain(idFor("i2"));
  expect(found.trip.visits.every((v) => !v.parentId)).toBe(true);
});
