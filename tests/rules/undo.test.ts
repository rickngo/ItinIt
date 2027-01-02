import { expect, test } from "vitest";
import { noHistory, recorded } from "../../components/planner/saving/personalHistory";
import { makeRange, newRow, recordKinds, recordsOf, type Trip } from "../../lib/model";
import {
  addTravelers,
  applyItem,
  changeNight,
  deleteItem,
  mergeEdit,
  moveItem,
  personalEdit,
  reverseEdit,
  saveStay,
} from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { traveler } from "../ids";
import { apart, editableItems, exploreGion, matcha, save } from "../trips";

const edit = (trip: Trip, change: (trip: Trip) => void) => {
  const next = structuredClone(trip);
  change(next);
  return next;
};
const label = (after: Trip, before = sampleTrip) => personalEdit(before, after)?.label;
const coffee = editableItems(sampleTrip).find((item) => item.title === "Morning coffee")!;
const [hana] = sampleTrip.stays;

test("undo names what it takes back", () => {
  expect(
    label(
      edit(apart, (t) => (t.separatePlans[0].paths[1].name = "Maya’s day")),
      apart,
    ),
  ).toBe("Separate plans");
  expect(label(edit(sampleTrip, (t) => (t.transport[0].legs[0].notes = "Seat left")))).toBe("Transport");
  expect(label(changeNight(sampleTrip, "2027-04-10", undefined, "No stay needed"))).toBe("Stay");
  expect(label(saveStay(sampleTrip, { ...hana, notes: "Late" }))).toBe("Hana House");
  expect(label(save(sampleTrip, "food", "Ramen"))).toBe("Ramen");
  expect(label(edit(sampleTrip, (t) => (t.dayIdeas[0].notes = "After lunch")))).toBe("Browse the bookshops");
  expect(
    label(
      edit(apart, (t) => (t.travelers[1].name = "May")),
      apart,
    ),
  ).toBe("May");
  expect(label(edit(sampleTrip, (t) => (t.visits[1].notes = "Early")))).toBe("Kiyomizu-dera");
  expect(personalEdit(sampleTrip, save(sampleTrip, "food", "Ramen"), "Own words")!.label).toBe("Own words");
});

test("undo names a parent activity that took others along, and what was removed", () => {
  expect(label(moveItem(sampleTrip, exploreGion.id, { date: "2027-04-06", time: "18:00" }))).toBe(
    "Explore Gion",
  );
  expect(label(deleteItem(sampleTrip, exploreGion.id))).toBe("Explore Gion");
  expect(label(deleteItem(sampleTrip, coffee.id))).toBe("Morning coffee");
  expect(label(deleteItem(sampleTrip, matcha.id))).toBe("Matcha parfait");
});

test("undo of a plan leaves a traveler who joined with it", () => {
  const joined = addTravelers(sampleTrip, [traveler(sampleTrip, "Maya"), traveler(sampleTrip, "Sam")]);
  const after = applyItem(joined, { ...coffee, notes: "With Maya" });
  const step = personalEdit(sampleTrip, after)!;
  expect(step.label).toBe("Morning coffee");
  const undone = reverseEdit(step, after);
  expect(undone.travelers.map((t) => t.name)).toEqual(["Maya", "Sam"]);
  expect(undone.visits.map((v) => v.notes).filter(Boolean)).toEqual([]);
  expect(personalEdit(after, { ...after, travelers: after.travelers.slice(1) })).toBeUndefined();
});

test("undo is refused once the same plan changed, and not when only its version did", () => {
  const after = applyItem(sampleTrip, { ...coffee, time: "07:00" });
  const step = personalEdit(sampleTrip, after)!;
  const at = (trip: Trip) => trip.visits.find((v) => v.id === coffee.id)!;
  const theirs = edit(after, (t) => {
    at(t).notes = "Theirs";
    at(t).revision += 1;
  });
  expect(() => reverseEdit(step, theirs)).toThrow(/Someone else changed/);
  expect(() => reverseEdit(step, deleteItem(after, coffee.id))).toThrow(/Someone else changed/);
  const back = edit(after, (t) => void (at(t).revision += 2));
  expect(at(reverseEdit(step, back)).time).toEqual(at(sampleTrip).time);
});

test("undo goes through after separate plans were changed and changed back", () => {
  const during = apart.visits.find(
    (v) => v.time.start.instant === apart.separatePlans[0].time.start.instant,
  )!;
  const after = edit(apart, (t) => void (t.visits.find((v) => v.id === during.id)!.notes = "Mine"));
  const current = edit(after, (t) => void (t.separatePlans[0].revision += 2));
  const undone = reverseEdit(personalEdit(apart, after)!, current);
  expect(undone.visits.find((v) => v.id === during.id)!.notes).toBe(during.notes);
  expect(undone.separatePlans[0].revision).toBe(current.separatePlans[0].revision);
});

test("undo of a removed traveler is refused", () => {
  const before = addTravelers(sampleTrip, [traveler(sampleTrip, "Maya")]);
  const step = { before, after: sampleTrip, label: "" };
  expect(() => reverseEdit(step, sampleTrip)).toThrow(/Someone else changed/);
});

test("two people who add one kind of transport with different details keep both", () => {
  const ride = (name: string, type: string, start: string, end: string) => {
    const mode = { ...newRow(sampleTrip), name, type };
    return edit(sampleTrip, (t) => {
      t.modes.push({ ...newRow(t), name: "Boat", type: "Ferry" }, mode);
      const [leg] = t.transport[0].legs;
      const time = makeRange("2027-04-08", start, end, t.timeZone);
      const { route } = leg;
      t.transport.push({ ...newRow(t), legs: [{ id: newRow(t).id, modeId: mode.id, route, time }] });
    });
  };
  const mine = ride("Tram", "Other", "18:00", "19:00");
  const merged = mergeEdit(sampleTrip, mine, ride("Tram", "Bus", "15:00", "16:00"));
  expect(merged.modes.map((m) => [m.name, m.type])).toEqual([
    ["Boat", "Ferry"],
    ["Tram", "Bus"],
    ["Tram", "Other"],
  ]);
});

test("the steps to undo share every plan that stayed the same, so many of them take little memory", () => {
  let trip = sampleTrip;
  let history = noHistory;
  for (const notes of ["One", "Two", "Three"]) {
    const before = structuredClone(trip);
    trip = edit(before, (t) => (t.visits[0].notes = notes));
    history = recorded(history, personalEdit(before, trip)!).history;
  }
  expect(history.Undo.at(-1)!.after).toEqual(trip);
  const copies = history.Undo.flatMap(({ before, after }) => [before, after]);
  expect(copies.map(({ visits }) => visits[0].notes)).toEqual([
    sampleTrip.visits[0].notes,
    "One",
    "One",
    "Two",
    "Two",
    "Three",
  ]);
  for (const kind of recordKinds) {
    const different = new Set(copies.flatMap((copy) => recordsOf(copy, kind)));
    expect(different.size).toBe(sampleTrip[kind].length + (kind === "visits" ? 3 : 0));
  }
});
