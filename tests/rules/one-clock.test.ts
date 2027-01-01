import { expect, test } from "vitest";
import { clockFields, newId, ticketEndpoint, type Trip } from "../../lib/model";
import { mergeEdit, saveTransport } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { apart, plan } from "../trips";

const [bangkok, tokyo] = ["Asia/Bangkok", "Asia/Tokyo"];
const fly = (trip: Trip, date: string, to = bangkok) =>
  saveTransport(trip, undefined, [
    {
      id: newId(),
      mode: { name: "Flight", type: "Flight" },
      route: { from: "Here", to: "There" },
      date,
      arrivalDate: date,
      departureZone: tokyo,
      arrivalZone: to,
      time: { start: ticketEndpoint(date, "20:00", tokyo), end: ticketEndpoint(date, "23:00", to) },
      booked: false,
    },
  ]);
const edit = (trip: Trip, change: (trip: Trip) => void) => {
  const next = structuredClone(trip);
  change(next);
  return next;
};
const path = (trip: Trip) => {
  const { id } = trip.activities.find((a) => a.name === "Philosopher’s Path")!;
  return trip.visits.find((v) => v.plan.kind === "activity" && v.plan.activityId === id)!;
};

test("an edit goes through after a friend's flight moved the same plan to another time zone", () => {
  const flown = mergeEdit(sampleTrip, fly(sampleTrip, "2027-04-07"), sampleTrip);
  expect(path(flown).revision).toBe(path(sampleTrip).revision + 1);
  const mine = plan(
    edit(sampleTrip, (t) => void (path(t).notes = "Mine")),
    "Dinner",
    "2027-04-09",
    "19:00",
  );
  const both = mergeEdit(sampleTrip, mine, flown);
  expect(path(both)).toMatchObject({ notes: "Mine", revision: path(flown).revision + 1 });
  expect(path(both).time.start.zone).toBe(bangkok);
  const dinner = both.visits.at(-1)!;
  expect(dinner.time.start.zone).toBe(bangkok);
  expect(clockFields(dinner.time)).toMatchObject({ date: "2027-04-09", time: "19:00" });
});

test("a plan that a friend changed stays theirs when my flight only moved its clock", () => {
  const mine = fly(sampleTrip, "2027-04-07");
  const theirs = edit(sampleTrip, (t) => {
    path(t).notes = "Theirs";
    path(t).revision += 1;
  });
  const both = mergeEdit(sampleTrip, mine, theirs);
  expect(path(both)).toMatchObject({ notes: "Theirs", revision: path(theirs).revision + 1 });
});

test("separate plans change name while a friend's flight moves their clock", () => {
  const base = { ...apart, transport: [] };
  const flown = mergeEdit(base, fly(base, "2027-04-05"), base);
  const [before] = base.separatePlans;
  const [moved] = flown.separatePlans;
  expect(moved.time.start.zone).toBe(bangkok);
  expect(moved.revision).toBe(before.revision + 1);
  const mine = edit(base, (t) => void (t.separatePlans[0].paths[1].name = "Maya’s day"));
  const [both] = mergeEdit(base, mine, flown).separatePlans;
  expect(both.paths[1].name).toBe("Maya’s day");
  expect(both.time).toEqual(moved.time);
});

test("two flights to different places put each plan on the clock of both", () => {
  const mine = fly(sampleTrip, "2027-04-06", "Asia/Seoul");
  const theirs = mergeEdit(sampleTrip, fly(sampleTrip, "2027-04-08"), sampleTrip);
  const both = mergeEdit(sampleTrip, mine, theirs);
  const on = (date: string) => both.visits.find((v) => clockFields(v.time).date === date)!;
  expect(on("2027-04-07").time.start.zone).toBe("Asia/Seoul");
  const tea = on("2027-04-09");
  expect(tea.time.start.zone).toBe(bangkok);
  expect(tea.revision).toBe(theirs.visits.find((v) => v.id === tea.id)!.revision);
});
