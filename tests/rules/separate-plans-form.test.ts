import { expect, test } from "vitest";
import { makeRange } from "../../lib/model";
import { addTravelers, planSeparately } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import {
  changeSeparatePlans,
  openSeparatePlans,
  type SeparatePlansChange,
} from "../../components/travelers/separatePlansDraft";
import { traveler } from "../ids";

const you = traveler(sampleTrip, "You");
const together = addTravelers(sampleTrip, [you, traveler(sampleTrip, "Amy"), traveler(sampleTrip, "Sam")]);
const day = together.startDate;
const apart = planSeparately(together, {
  time: makeRange(day, "09:00", "14:00", together.timeZone),
  forId: you.id,
  joining: [you.id],
  guests: [],
  action: "copy",
  choices: {},
  keepBookings: true,
});
const start = (clock: { date?: string; time: string }): SeparatePlansChange => ({
  type: "start",
  start: { date: day, zone: together.timeZone, ...clock },
});
const change = (draft: ReturnType<typeof openSeparatePlans>, ...changes: SeparatePlansChange[]) =>
  changes.reduce(changeSeparatePlans, draft);

test("new plans start with the traveler alone, and ask for company on a trip without others", () => {
  expect(openSeparatePlans({ trip: together, viewer: you, day })).toMatchObject({
    joining: [you.id],
    addingGuest: false,
    guests: [],
    carry: false,
  });
  expect(openSeparatePlans({ trip: sampleTrip, viewer: you, day })).toMatchObject({ addingGuest: true });
});

test("the end of new plans moves to another day with the start, but keeps its time", () => {
  const opened = openSeparatePlans({ trip: together, viewer: you, day, startTime: "10:00" });
  const later = change(opened, start({ time: "12:00" }));
  expect(later.end).toEqual(opened.end);
  const next = change(opened, start({ date: together.endDate, time: "10:00" }));
  expect(next.end).toEqual({ ...opened.end, date: together.endDate });
});

test("plans that take their visits along keep their length", () => {
  const opened = openSeparatePlans({
    trip: apart,
    viewer: you,
    day,
    initial: apart.separatePlans[0],
    mode: "edit",
  });
  expect(opened.carry).toBe(true);
  expect(change(opened, start({ time: "11:00" })).end).toMatchObject({ time: "16:00" });
  const shorter = change(
    opened,
    { type: "end", end: { ...opened.end, time: "12:00" } },
    start({ time: "11:00" }),
  );
  expect(shorter.end).toMatchObject({ time: "14:00" });
  const left = change(opened, { type: "carry" }, start({ time: "11:00" }));
  expect(left.end).toMatchObject({ time: "14:00" });
});

test("an unfinished start leaves the end alone", () => {
  const opened = openSeparatePlans({
    trip: apart,
    viewer: you,
    day,
    initial: apart.separatePlans[0],
    mode: "edit",
  });
  expect(change(opened, start({ time: "" })).end).toEqual(opened.end);
});
