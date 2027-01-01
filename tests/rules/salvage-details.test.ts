import { expect, test } from "vitest";
import { clockFields, newId, ticketEndpoint, type Trip } from "../../lib/model";
import { salvageTrip, saveTransport } from "../../lib/planning";
import { everyDetail } from "../everyDetail";
import { idFor } from "../ids";
import { lisbon, plan } from "../trips";

type Row = Record<string, unknown> & { id: string };
type Saved = Record<string, Row[]>;
function salvage(
  change: (row: (kind: string, id: string) => Row, saved: Saved) => void,
  trip = everyDetail(),
) {
  const saved = JSON.parse(JSON.stringify(trip)) as Saved;
  change((kind, id) => saved[kind].find((row) => row.id === idFor(id))!, saved);
  return salvageTrip(saved);
}
const only = (change: (row: (kind: string, id: string) => Row) => void) => {
  const { plans } = salvage(change)!;
  expect(plans).toHaveLength(1);
  return plans[0];
};

test("a damaged plan says when it was, in the words of its kind", () => {
  expect(only((row) => (row("stays", "st1").options = null))).toMatchObject({
    when: "Apr 2, 2027 – Apr 4, 2027",
    bookings: ["H"],
  });
  expect(only((row) => (row("stays", "st1").checkOut = "soon")).when).toBe("Apr 2, 2027");
  expect(only((row) => (row("dayIdeas", "i1").order = "first"))).toMatchObject({
    title: "Museum",
    when: "Apr 3, 2027",
    notes: "x",
    bookings: [],
  });
  expect(only((row) => (row("nightOverrides", "n1").status = "?")).when).toBe("Apr 3, 2027");
  const unnamed = salvage((row) => (row("activities", "a3").name = ""))!;
  expect(unnamed.plans.find((p) => p.id === idFor("a3"))).toMatchObject({
    title: "Activity",
    when: undefined,
  });
});

test("damaged transport shows its route, its bookings and the notes of every leg", () => {
  const train = only((row) => {
    const legs = row("transport", "j2").legs as Row[];
    legs[1].notes = "Left side";
    legs[1].duration = "long";
  });
  expect(train).toMatchObject({
    title: "Tokyo → Nara",
    when: "Apr 8, 2027 · 9:00–11:00 AM",
    bookings: ["B", "Booked"],
    notes: "ln\nLeft side",
  });
  const untimed = only((row) => {
    const legs = row("transport", "j2").legs as Row[];
    row("transport", "j2").legs = [{ ...legs[1], route: null, duration: "long" }];
  });
  expect(untimed).toMatchObject({ title: "Transport", when: "Apr 8, 2027", notes: undefined });
  const half = only((row) => {
    const legs = row("transport", "j2").legs as Row[];
    legs[1].route = { from: "Kyoto" };
  });
  expect(half.title).toBe("Transport");
  const empty = only((row) => (row("transport", "j1").legs = []));
  expect(empty).toMatchObject({ title: "Transport", when: undefined, bookings: [] });
});

test("a stay is named by the places to stay that still have a name", () => {
  const trip = salvage((row) => {
    row("activities", "h2").name = "";
    row("stays", "st2").checkIn = "?";
  });
  expect(trip!.plans.map((p) => p.title)).toContain("Hotel A");
});

test("what isn’t damaged keeps its separate plans and its parent activity", () => {
  const { trip } = salvage((row) => (row("dayIdeas", "i1").order = "first"))!;
  const visit = (id: string) => trip.visits.find((v) => v.id === idFor(id))!;
  expect(visit("v2").parentId).toBe(idFor("v1"));
  expect(visit("v3")).toMatchObject({
    pathId: idFor("p1"),
    attendance: { include: [], exclude: [idFor("ann")] },
  });
  expect(trip.dayIdeas.map((i) => i.placement)).toEqual([{ kind: "parent", parentId: idFor("v1") }]);
  const alone = salvage((row) => (row("visits", "v1").plan = null))!.trip;
  expect(alone.dayIdeas.find((i) => i.id === idFor("i2"))!.placement).toEqual({
    kind: "day",
    date: "2027-04-01",
  });
});

test("a quick item goes with its damaged plan", () => {
  const { trip, plans } = salvage((row) => (row("visits", "v2").time = null))!;
  expect(plans.map((p) => p.title)).toEqual(["Quick"]);
  expect(trip.activities.some((a) => a.id === idFor("a3"))).toBe(false);
  expect(trip.activities).toHaveLength(4);
});

test("a trip is given up once most of its plans are damaged, unless only two are", () => {
  const withVisits = (count: number) =>
    Array.from({ length: count }, (_, i) => i).reduce(
      (trip, i) => plan(trip, `Stop ${i}`, "2027-05-05", `${10 + i}:00`),
      lisbon("Small"),
    );
  const left = (damaged: number, sound: number) =>
    salvage(
      (_, saved) => {
        for (const row of saved.visits.slice(0, damaged)) row.time = null;
      },
      withVisits(damaged + sound),
    )?.trip.visits.length;
  expect(left(0, 2)).toBeUndefined();
  expect(left(2, 1)).toBe(1);
  expect(left(2, 0)).toBe(0);
  expect(left(3, 3)).toBe(3);
  expect(left(3, 2)).toBeUndefined();
  expect(left(3, 4)).toBe(4);
});

const madeira = (time: string) => {
  const from = "Europe/Lisbon";
  const date = "2027-03-27";
  const trip: Trip = { ...lisbon("Away"), startDate: date, endDate: "2027-03-30" };
  const flown = saveTransport(trip, undefined, [
    {
      id: newId(),
      mode: { name: "Flight", type: "Flight" },
      route: { from: "Lisbon", to: "Bangkok" },
      date,
      arrivalDate: date,
      departureZone: from,
      arrivalZone: "Asia/Bangkok",
      time: {
        start: ticketEndpoint(date, "06:00", from),
        end: ticketEndpoint("2027-03-28", "00:10", "Asia/Bangkok"),
      },
      booked: false,
    },
  ]);
  const there = plan(flown, "Market", "2027-03-28", time);
  expect(there.visits[0].time.start.zone).toBe("Asia/Bangkok");
  return salvage((_, saved) => (saved.transport[0].legs = []), there)!.trip.visits[0].time;
};

test("without its damaged flight, a trip goes back to its own clock, unless an hour is missing there", () => {
  const back = madeira("15:00");
  expect(back.start.zone).toBe("Europe/Lisbon");
  expect(clockFields(back)).toMatchObject({ date: "2027-03-28", time: "15:00" });
  expect(madeira("01:30").start.zone).toBe("Asia/Bangkok");
});
