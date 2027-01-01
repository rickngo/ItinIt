import { expect, test } from "vitest";
import { attendees, clockFields, makeRange, newRow, type Trip, type TravelerId } from "../../lib/model";
import {
  changeSelection,
  mergeEdit,
  moveSeparatePlans,
  planSeparately,
  removePlan,
  resizeSeparatePlans,
  type SeparatePlan,
} from "../../lib/planning";
import { addTravelers } from "../../lib/planning/travelers";
import { idFor, me, traveler } from "../ids";
import { lisbon, plan, save } from "../trips";

const [ann, bob, cy] = ["ann", "bob", "cy"].map(idFor);
const day = "2027-05-06";
const friends = (trip: Trip) =>
  addTravelers(trip, [traveler(trip, "me", me), ...["ann", "bob", "cy"].map((name) => traveler(trip, name))]);
const visit = (trip: Trip, title: string) => {
  const { id } = trip.activities.find((a) => a.name === title)!;
  return trip.visits.find((v) => v.plan.kind === "activity" && v.plan.activityId === id)!;
};
const going = (trip: Trip, title: string) => attendees(trip, visit(trip, title)).toSorted();
const people = (...ids: TravelerId[]) => ids.toSorted();
const split = (trip: Trip, joining: TravelerId[], more: Partial<SeparatePlan> = {}) =>
  planSeparately(trip, {
    time: makeRange(day, "10:00", "15:00", trip.timeZone),
    forId: joining[0],
    joining,
    guests: [],
    action: "fresh",
    choices: {},
    keepBookings: true,
    ...more,
  });
const base = plan(
  plan(friends(lisbon("Apart")), "Museum", day, "10:00", { endTime: "11:00" }),
  "Lunch",
  day,
  "12:00",
  { endTime: "13:00" },
);

test("each new plan gets a name that no other plan has", () => {
  const first = split(base, [ann]);
  const [, second] = first.separatePlans[0].paths;
  expect(second.name).toBe("Plan 2");
  second.name = "plan 3";
  const more = split(first, [bob]);
  expect(more.separatePlans[0].paths.map((p) => p.name)).toEqual(["Original", "plan 3", "Plan 4"]);
});

test("a plan during other separate plans needs exactly their hours", () => {
  const first = split(base, [ann]);
  const again = (start: string, end: string) => () =>
    split(first, [bob], { time: makeRange(day, start, end, base.timeZone) });
  const refused = "Use the existing period to plan separately again";
  expect(again("09:00", "15:00")).toThrow(refused);
  expect(again("10:00", "14:00")).toThrow(refused);
  expect(again("10:00", "15:00")).not.toThrow();
});

test("a plan started from a visit takes that visit, and the others lose it", () => {
  const taken = split(base, [ann, bob], { fromVisit: visit(base, "Lunch").id });
  expect(going(taken, "Lunch")).toEqual(people(ann, bob));
  expect(going(taken, "Museum")).toEqual(people(cy, me));
  expect(() => split(base, [ann], { fromVisit: idFor("gone") })).toThrow(
    "Keep the starting visit inside the separate plan.",
  );
});

test("a shared visit keeps those who leave for a plan of their own, also the second time", () => {
  const first = split(base, [ann], { action: "shared" });
  expect(going(first, "Lunch")).toEqual(people(ann, bob, cy, me));
  const apart = split(base, [ann, bob]);
  const choices = { [visit(apart, "Museum").id]: "shared" as const };
  const second = split(apart, [cy], { choices });
  expect(going(second, "Museum")).toEqual(people(cy, me));
  expect(going(second, "Lunch")).toEqual([me]);
});

test("a visit whose only people leave together goes with them", () => {
  const lunch = visit(base, "Lunch").id;
  const first = split(base, [ann, bob], { fromVisit: lunch });
  visit(first, "Lunch").attendance = { include: [], exclude: [bob] };
  const second = split(first, [ann]);
  expect(going(second, "Lunch")).toEqual([ann]);
  expect(visit(second, "Lunch").pathId).toBe(second.separatePlans[0].paths[2].id);
});

test("a removed plan gives its visits to everyone, or takes those nobody else needs along", () => {
  const apart = split(split(base, [ann, bob], { fromVisit: visit(base, "Lunch").id }), [cy]);
  const [separatePlans] = apart.separatePlans;
  const [original, second, third] = separatePlans.paths;
  const remove = (trip: Trip, id: typeof second.id, unschedule?: boolean) =>
    removePlan(trip, separatePlans.id, id, unschedule);
  const kept = remove(apart, second.id);
  expect(visit(kept, "Lunch").pathId).toBeUndefined();
  expect(visit(kept, "Museum").pathId).toBe(original.id);
  expect(kept.separatePlans[0].paths.map((p) => p.id)).toEqual([original.id, third.id]);
  expect(kept.separatePlans[0].paths[0].travelerIds.toSorted()).toEqual(people(ann, bob, me));
  const without = remove(apart, second.id, true);
  expect(without.visits.map((v) => v.id)).toEqual([visit(apart, "Museum").id]);
  const booked = structuredClone(apart);
  visit(booked, "Lunch").bookings = [{ activityId: booked.activities[1].id }];
  expect(visit(remove(booked, second.id, true), "Lunch").pathId).toBeUndefined();
  const joined = structuredClone(apart);
  visit(joined, "Lunch").attendance = { include: [cy], exclude: [] };
  expect(visit(remove(joined, second.id, true), "Lunch").pathId).toBeUndefined();
  expect(() => remove(apart, original.id)).toThrow("Choose a separate plan to remove.");
});

test("when separate plans are removed, only what the first plan or a booking needs stays", () => {
  const apart = split(base, [ann, bob], { fromVisit: visit(base, "Lunch").id });
  const [{ id }] = apart.separatePlans;
  const without = (trip: Trip) => changeSelection(trip, [id], { kind: "remove", unschedule: true });
  expect(without(apart).separatePlans).toEqual([]);
  expect(without(apart).visits.map((v) => v.id)).toEqual([visit(apart, "Museum").id]);
  expect(visit(without(apart), "Museum").pathId).toBeUndefined();
  const booked = structuredClone(apart);
  visit(booked, "Lunch").bookings = [{ activityId: booked.activities[1].id }];
  expect(without(booked).visits).toHaveLength(2);
  const joined = structuredClone(apart);
  visit(joined, "Lunch").attendance = { include: [cy], exclude: [] };
  expect(without(joined).visits).toHaveLength(2);
});

test("only the separate plans that someone changes move or change length", () => {
  const first = split(base, [ann]);
  const two = split(first, [bob], { time: makeRange("2027-05-07", "10:00", "12:00", base.timeZone) });
  const [one, other] = two.separatePlans;
  const moved = moveSeparatePlans(two, other.id, "2027-05-07", "11:00");
  expect(moved.separatePlans[0]).toEqual(one);
  expect(clockFields(moved.separatePlans[1].time)).toMatchObject({ time: "11:00", endTime: "13:00" });
  const longer = resizeSeparatePlans(two, other.id, "14:00");
  expect(longer.separatePlans[0]).toEqual(one);
  expect(clockFields(longer.separatePlans[1].time)).toMatchObject({ time: "10:00", endTime: "14:00" });
  expect(resizeSeparatePlans(two, other.id, "12:00")).toBe(two);
  const gone = "These separate plans are no longer available.";
  expect(() => resizeSeparatePlans(two, idFor("gone"), "14:00")).toThrow(gone);
  expect(() => moveSeparatePlans(two, idFor("gone"), day, "14:00")).toThrow(gone);
});

test("separate plans can’t start or end at an hour that the clocks skip", () => {
  const spring: Trip = { ...friends(lisbon("Spring")), startDate: "2027-03-26", endDate: "2027-03-29" };
  const night = split(spring, [ann], { time: makeRange("2027-03-28", "00:15", "03:00", spring.timeZone) });
  const [{ id }] = night.separatePlans;
  expect(() => resizeSeparatePlans(night, id, "01:30", "start")).toThrow(
    "Choose a start time that exists on this date.",
  );
  expect(() => resizeSeparatePlans(night, id, "01:30")).toThrow(
    "Choose an end time that exists on this date.",
  );
  expect(() => moveSeparatePlans(night, id, "2027-03-28", "01:30")).toThrow(
    "Choose a start time that exists on this date.",
  );
});

test("a parent activity doesn’t end while a friend adds a possible stop to it, but it may move", () => {
  const empty = save(lisbon("Stops"), "activity", "Tower");
  const trip = plan(empty, "Old town", day, "09:00", { endTime: "13:00", holds: true });
  const [parent] = trip.visits;
  const stop = (parentId: typeof parent.id) => ({
    ...newRow(trip),
    activityId: trip.activities[0].id,
    order: 0,
    placement: { kind: "parent" as const, parentId },
  });
  const theirs = { ...trip, dayIdeas: [stop(parent.id)] };
  const ended = structuredClone(trip);
  delete ended.visits[0].holds;
  expect(() => mergeEdit(trip, ended, theirs)).toThrow(/Someone else changed/);
  const later = { ...trip, visits: [{ ...parent, time: makeRange(day, "10:00", "14:00", trip.timeZone) }] };
  expect(mergeEdit(trip, later, theirs).dayIdeas).toHaveLength(1);
  const elsewhere = plan(trip, "New town", day, "15:00", { endTime: "17:00", holds: true });
  const other = { ...elsewhere, dayIdeas: [stop(elsewhere.visits[1].id)] };
  const endedFirst = structuredClone(elsewhere);
  delete endedFirst.visits[0].holds;
  expect(mergeEdit(elsewhere, endedFirst, other).dayIdeas).toHaveLength(1);
});
