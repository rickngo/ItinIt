import { expect, test } from "vitest";
import { changedPlans, movedPlans } from "../../components/agenda/motion/changedPlans";
import { agendaItems, type Trip } from "../../lib/model";
import { applyItem, moveEntry, moveSeparatePlans, resizeSeparatePlans } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { editableItems, apart } from "../trips";

const plans = (trip: Trip) => ({ items: agendaItems(trip), separatePlans: trip.separatePlans });
const compare = (before: Trip, after: Trip) => ({
  moved: movedPlans(plans(before), plans(after)),
  changed: changedPlans(plans(before), plans(after)),
});
const [coffee] = sampleTrip.visits;
const item = editableItems(sampleTrip).find((i) => i.id === coffee!.id)!;
const renamed = {
  ...sampleTrip,
  activities: sampleTrip.activities.map((a) => (a.name === item.title ? { ...a, name: "Espresso" } : a)),
};
const edited = (fields: object) => applyItem(sampleTrip, { ...item, ...fields });

test("a plan moved when its day or both of its times are different", () => {
  const moved = { moved: [coffee!.id], changed: [coffee!.id] };
  expect(
    compare(sampleTrip, moveEntry(sampleTrip, coffee!.id, { date: "2027-04-09", time: "08:00" })),
  ).toEqual(moved);
  expect(compare(sampleTrip, edited({ time: "07:00", endTime: "08:00" }))).toEqual(moved);
});

test("a plan with one new end or a new name changed but didn't move", () => {
  const changed = { moved: [], changed: [coffee!.id] };
  expect(compare(sampleTrip, edited({ time: "07:30" }))).toEqual(changed);
  expect(compare(sampleTrip, edited({ endTime: "09:30" }))).toEqual(changed);
  expect(compare(sampleTrip, renamed)).toEqual(changed);
});

test("a plan nobody touched is left out, also when a neighbor starts to overlap it", () => {
  const { changed } = compare(sampleTrip, edited({ endTime: "10:30" }));
  expect(changed).toEqual([coffee!.id]);
  expect(compare(sampleTrip, structuredClone(sampleTrip))).toEqual({ moved: [], changed: [] });
});

test("separate plans count like any other plan", () => {
  const { id } = apart.separatePlans[0]!;
  const moved = compare(apart, moveSeparatePlans(apart, id, "2027-04-07", "15:00"));
  expect(moved.moved).toContain(id);
  expect(moved.changed).toContain(id);
  const longer = compare(apart, resizeSeparatePlans(apart, id, "11:45", "end"));
  expect(longer.moved).not.toContain(id);
  expect(longer.changed).toContain(id);
});
