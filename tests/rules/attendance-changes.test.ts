import { expect, test } from "vitest";
import { attendees, newRow, type Trip, type TravelerId } from "../../lib/model";
import { addTravelers, travelerPlans } from "../../lib/planning/travelers";
import { affectedVisits, changeAttendance } from "../../lib/planning/attendance";
import { arrangePlans, deleteTraveler } from "../../lib/planning";
import { everyDetail } from "../everyDetail";
import { idFor, me } from "../ids";

const [ann, bob, cy] = ["ann", "bob", "cy"].map(idFor);
const visit = (trip: Trip, id: string) => trip.visits.find((v) => v.id === idFor(id))!;
const going = (trip: Trip, id: string) => attendees(trip, visit(trip, id)).toSorted();
const people = (...ids: TravelerId[]) => ids.toSorted();
const change = (trip: Trip, id: string, ids: TravelerId[], independent?: boolean) =>
  changeAttendance(trip, idFor("s1"), idFor(id), ids, independent);
const together = () => {
  const trip = everyDetail();
  delete visit(trip, "v3").attendance;
  return trip;
};

test("part of a group can go on its own, and the rest keep the visit and its booking", () => {
  const trip = together();
  const split = change(trip, "v3", [ann], true);
  expect(going(split, "v3")).toEqual([me]);
  expect(visit(split, "v3").bookings).toHaveLength(2);
  const copy = split.visits.find((v) => !trip.visits.some((old) => old.id === v.id))!;
  expect(attendees(split, copy)).toEqual([ann]);
  expect(copy).toMatchObject({ bookings: [], pathId: idFor("p1") });
  expect(copy.time).toEqual(visit(trip, "v3").time);
  const nobodyLeft = "Leave at least one attendee on the original visit.";
  expect(() => change(trip, "v3", [ann, me], true)).toThrow(nobodyLeft);
  expect(() => change(trip, "v3", [ann, bob], true)).toThrow(nobodyLeft);
});

test("a visit goes to the plan of the people who attend it, or stays with its own plan", () => {
  const trip = together();
  const other = change(trip, "v3", [bob, cy]);
  expect(visit(other, "v3")).toMatchObject({ pathId: idFor("p2") });
  expect(visit(other, "v3").attendance).toBeUndefined();
  const mixed = change(trip, "v3", [cy, ann]);
  expect(visit(mixed, "v3")).toMatchObject({
    pathId: idFor("p1"),
    attendance: { include: [cy], exclude: [me] },
  });
  const moved = change(trip, "v3", [cy]);
  expect(visit(moved, "v3")).toMatchObject({
    pathId: idFor("p2"),
    attendance: { include: [], exclude: [bob] },
  });
  const all = change(trip, "v3", [ann, me, bob, cy]);
  expect(visit(all, "v3").pathId).toBeUndefined();
});

test("separate plans change only the visits of that person during them, in order", () => {
  const trip = everyDetail();
  const { time } = trip.separatePlans[0];
  const ids = (person: TravelerId) => affectedVisits(trip, time, person).map((v) => v.id);
  expect(ids(me)).toEqual([idFor("v3")]);
  expect(ids(bob)).toEqual([idFor("v4")]);
  expect(ids(ann)).toEqual([idFor("v4")]);
  trip.visits.find((v) => v.id === idFor("v4"))!.attendance!.include = [ann, me];
  expect(ids(me)).toEqual([idFor("v3"), idFor("v4")]);
  trip.visits.reverse();
  expect(ids(me)).toEqual([idFor("v3"), idFor("v4")]);
});

test("someone who gets a plan of their own stays on the booking they had", () => {
  const trip = together();
  const { time } = trip.separatePlans[0];
  const apart = arrangePlans(trip, idFor("s1"), [[me], [bob, cy], [ann]], time);
  expect(apart.separatePlans[0].paths.map((p) => p.travelerIds)).toEqual([[me], [bob, cy], [ann]]);
  expect(apart.separatePlans[0].paths[2].name).toBe("Plan 3");
  expect(going(apart, "v3")).toEqual(people(ann, me));
  expect(going(apart, "v4")).toEqual(people(ann, bob, cy));
  const unbooked = together();
  visit(unbooked, "v3").bookings = [];
  const free = arrangePlans(unbooked, idFor("s1"), [[me], [bob, cy], [ann]], time);
  expect(going(free, "v3")).toEqual([me]);
});

test("separate plans can’t change so that nobody is left at a visit", () => {
  const trip = everyDetail();
  visit(trip, "v3").bookings = [];
  const { time } = trip.separatePlans[0];
  expect(() => arrangePlans(trip, idFor("s1"), [[ann], [bob, cy, me]], time)).toThrow(
    "This change would leave a visit empty. Customize its attendance first.",
  );
});

test("a new traveler needs a name of their own and joins the first of the separate plans", () => {
  const trip = everyDetail();
  const add = (name: string) => addTravelers(trip, [{ ...newRow(trip, idFor("dee")), name }]);
  for (const name of ["", "  ", " ANN ", "bob"])
    expect(() => add(name)).toThrow("Give each traveler a distinct name.");
  const added = add(" Dee ");
  expect(added.travelers.at(-1)!.name).toBe("Dee");
  expect(added.separatePlans[0].paths[0].travelerIds).toContain(idFor("dee"));
});

test("before a traveler is deleted, each of their plans is named with its day and its booking", () => {
  const trip = everyDetail();
  const rows = (id: TravelerId) => new Map(travelerPlans(trip, id).map((row) => [row.id as string, row]));
  const annes = rows(ann);
  expect(annes.get(idFor("v1"))).toMatchObject({
    label: "Museum · Apr 2 · 9:00 AM",
    exclusive: false,
    bookings: ["Museum · R1"],
  });
  expect(annes.get(idFor("i1"))).toMatchObject({ label: "Museum · Apr 3 · Anytime", bookings: [] });
  expect(annes.get(idFor("st1"))).toMatchObject({ exclusive: false, bookings: ["Hotel A · H"] });
  expect(annes.get(idFor("st2"))!.label).toMatch(/^Hotel B \/ Hotel A · /);
  expect(annes.get(idFor("l1"))).toMatchObject({
    label: "Tokyo → Kyoto · Apr 8 · 9:00 AM",
    bookings: ["Train · B"],
  });
  expect(annes.get(idFor("l2"))).toMatchObject({
    label: "Kyoto → Nara · Apr 8 · Untimed",
    bookings: ["Confirmed ticket"],
  });
  expect(annes.get(idFor("l3"))).toMatchObject({ bookings: ["Jet"] });
  expect(annes.has(idFor("v3"))).toBe(false);
  expect(rows(me).get(idFor("v3"))).toMatchObject({ exclusive: true, bookings: ["Lunch", "Museum"] });
  const cys = rows(cy);
  expect(cys.has(idFor("st1"))).toBe(false);
  expect(cys.get(idFor("n1"))).toMatchObject({
    label: "In transit · Apr 3",
    exclusive: true,
    bookings: [],
  });
});

test("a deleted traveler leaves the visits, nights and people of everyone else as they were", () => {
  const trip = together();
  const without = deleteTraveler(trip, cy, true, []);
  expect(without.nightOverrides.map((n) => n.id)).toEqual([idFor("n2")]);
  expect(without.dayIdeas.find((i) => i.id === idFor("i1"))!.placement).toMatchObject({ travelerIds: [ann] });
  expect(going(without, "v3")).toEqual(people(ann, me));
  expect(going(without, "v4")).toEqual(people(ann, bob));
  expect(without.separatePlans[0].paths.map((p) => p.travelerIds)).toEqual([[ann, me], [bob]]);
  const noAnn = deleteTraveler(trip, ann, true, []);
  expect(going(noAnn, "v4")).toEqual(people(bob, cy));
  expect(visit(noAnn, "v4").attendance).toMatchObject({ include: [], crossing: true });
});

test("when a whole plan loses its only traveler, its visits go to those who are left", () => {
  const trip = everyDetail();
  trip.separatePlans[0].paths = [
    { id: idFor("p1"), name: "One", travelerIds: [ann, me] },
    { id: idFor("p2"), name: "Two", travelerIds: [cy] },
    { id: idFor("p3"), name: "Three", travelerIds: [bob] },
  ];
  delete visit(trip, "v3").attendance;
  visit(trip, "v4").attendance = { include: [bob], exclude: [], crossing: true };
  const without = deleteTraveler(trip, cy, true, []);
  expect(without.separatePlans[0].paths.map((p) => p.id)).toEqual([idFor("p1"), idFor("p3")]);
  expect(visit(without, "v4").pathId).toBe(idFor("p3"));
  expect(going(without, "v4")).toEqual([bob]);
  expect(going(without, "v3")).toEqual(people(ann, me));
});
