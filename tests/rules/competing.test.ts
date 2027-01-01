import { expect, test } from "vitest";
import { addDays, makeRange, newRow, type Trip } from "../../lib/model";
import {
  addTravelers,
  applyItem,
  keepMine,
  mergeEdit,
  moveItem,
  personalEdit,
  reverseEdit,
} from "../../lib/planning";
import { clockConflict, peopleConflict, reviewIsStale } from "../../lib/planning/mergeConflicts";
import { sampleTrip } from "../../lib/sampleTrip";
import { editableItems, apart, lisbon, plan, save, matcha } from "../trips";
import { traveler } from "../ids";

const edit = (trip: Trip, change: (trip: Trip) => void) => {
  const next = structuredClone(trip);
  change(next);
  return next;
};
const [separatePlans] = apart.separatePlans;
const during = apart.visits.find((v) => v.time.start.instant === separatePlans!.time.start.instant)!;
const coffee = apart.visits[0]!;
const pottery = apart.visits.find((v) => v.bookings.length)!;
const note = (id: string) => (t: Trip) => void (t.visits.find((v) => v.id === id)!.notes = "Changed");
const guest = (trip: Trip) => addTravelers(trip, [traveler(trip, "Kai")]);
const competes = (base: Trip, next: Trip, latest: Trip) => {
  const there = peopleConflict({ base, next, latest });
  expect(peopleConflict({ base, next: latest, latest: next })).toBe(there);
  return there;
};

test("a new traveler competes with bookings and plans that name people, and nothing else", () => {
  const joined = guest(apart);
  expect(competes(apart, joined, edit(apart, note(pottery.id)))).toBe(true);
  expect(competes(apart, joined, edit(apart, note(coffee.id)))).toBe(false);
  const renamed = edit(apart, (t) => (t.separatePlans[0]!.title = "Apart"));
  expect(competes(apart, joined, renamed)).toBe(true);
  const rerouted = edit(apart, (t) => (t.transport[0]!.legs[0]!.service = "Rapid"));
  expect(competes(apart, joined, rerouted)).toBe(true);
  const rebooked = edit(apart, (t) => (t.stays[0]!.notes = "Late arrival"));
  expect(competes(apart, joined, rebooked)).toBe(true);
});

test("a changed separate plan competes only with visits at the same time", () => {
  const renamed = edit(apart, (t) => (t.separatePlans[0]!.title = "Apart"));
  expect(competes(apart, renamed, edit(apart, note(during.id)))).toBe(true);
  expect(competes(apart, renamed, edit(apart, note(coffee.id)))).toBe(false);
  expect(competes(apart, renamed, edit(apart, note(pottery.id)))).toBe(false);
});

test("a trip without transport, stays or separate plans has nobody to compete over", () => {
  const trip = plan(lisbon("Quiet"), "Museum", "2027-05-05", "10:00", { booked: true });
  expect(competes(trip, guest(trip), edit(trip, note(trip.visits[0]!.id)))).toBe(false);
});

test("a reviewed change goes stale when anything that belongs to it changes", () => {
  const stale = (ids: string[], change: (trip: Trip) => void) => {
    const latest = edit(apart, change);
    return reviewIsStale({ base: apart, next: apart, latest }, ids);
  };
  const child = apart.visits.find((v) => v.parentId)!;
  const [transport] = apart.transport;
  expect(stale([separatePlans!.id], note(during.id))).toBe(true);
  expect(stale([separatePlans!.id], note(coffee.id))).toBe(false);
  expect(stale([child.parentId!], note(child.id))).toBe(true);
  expect(stale([child.parentId!], (t) => (t.dayIdeas.find((i) => i.id === matcha.id)!.notes = "x"))).toBe(
    true,
  );
  expect(stale([transport!.legs[0]!.id], (t) => (t.transport[0]!.legs[0]!.seat = "12A"))).toBe(true);
  expect(stale([], note(coffee.id))).toBe(false);
});

test("once a flight sets the clock, a new home time zone competes only with added plans", () => {
  const base = edit(sampleTrip, (t) => {
    for (const leg of t.transport.flatMap((j) => j.legs)) leg.type = "Flight";
  });
  const next = { ...base, timeZone: "America/Edmonton" };
  const clash = (latest: Trip) => clockConflict({ base, next, latest });
  expect(clash(plan(base, "Dinner", "2027-04-05", "19:00"))).toBe(true);
  expect(clash(edit(base, note(coffee.id)))).toBe(false);
});

test("keeping mine puts back the first thing on the list too", () => {
  const first = editableItems(sampleTrip).find((i) => i.id === sampleTrip.visits[0]!.id)!;
  const mine = applyItem(sampleTrip, { ...first, notes: "By the window" });
  const kept = keepMine(sampleTrip, mine, structuredClone(sampleTrip));
  expect(kept.visits).toHaveLength(sampleTrip.visits.length);
  expect(kept.visits[0]!.notes).toBe("By the window");
  const gone = edit(sampleTrip, (t) => t.visits.splice(0, 1));
  expect(keepMine(sampleTrip, mine, gone).visits.map((v) => v.id)).toContain(first.id);
});

test("an edit is refused once the same thing was changed or removed, even back to how it was", () => {
  const mine = edit(sampleTrip, note(coffee.id));
  const refused = (change: (trip: Trip) => void) =>
    expect(() => mergeEdit(sampleTrip, mine, edit(sampleTrip, change))).toThrow(/Someone else changed/);
  refused((t) => t.visits.splice(0, 1));
  refused((t) => (t.visits[0]!.notes = "Theirs"));
  refused((t) => (t.visits[0]!.revision += 2));
});

test("undo remembers changes to plans and to the trip itself, and nothing when nothing changed", () => {
  expect(personalEdit(sampleTrip, structuredClone(sampleTrip))).toBeUndefined();
  const renamed = { ...sampleTrip, title: "Kyoto again" };
  const step = personalEdit(sampleTrip, renamed)!;
  expect(step.label).toBe("Trip details");
  expect(reverseEdit(step, renamed).title).toBe(sampleTrip.title);
  const moved = moveItem(sampleTrip, coffee.id, { date: addDays(sampleTrip.startDate, 1), time: "07:00" });
  expect(personalEdit(sampleTrip, moved)!.label).toBe("Morning coffee");
});

test("a moved separate plan is still found by its own time", () => {
  const later = makeRange("2027-04-07", "10:00", "11:30", apart.timeZone);
  const moved = edit(apart, (t) => {
    t.separatePlans[0]!.time = later;
    for (const v of t.visits) delete v.pathId;
  });
  const [, , , , , , , , tea] = apart.visits;
  expect(competes(apart, moved, edit(apart, note(during.id)))).toBe(true);
  expect(competes(apart, moved, edit(apart, note(tea!.id)))).toBe(true);
});

test("a new traveler competes with a booking even when the trip only has stays", () => {
  const booked = plan(lisbon("Stays only"), "Museum", "2027-05-05", "10:00", { booked: true });
  const trip = edit(save(booked, "stay", "Inn"), (t) => {
    const activityId = t.activities.at(-1)!.id;
    t.stays.push({
      ...newRow(t),
      options: [{ activityId }],
      primaryActivityId: activityId,
      bookings: [],
      notes: "",
      checkIn: "2027-05-05",
      checkOut: "2027-05-06",
    });
  });
  expect(competes(trip, guest(trip), edit(trip, note(trip.visits[0]!.id)))).toBe(true);
});
