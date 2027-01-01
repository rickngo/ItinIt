import { expect, test } from "vitest";
import { landingRules } from "../../components/agenda/dragging/landing";
import { addDays, agendaItems, newRow, tripDays } from "../../lib/model";
import { lisbon, plan, save } from "../trips";

const trip = save(plan(lisbon("Landing"), "Museum", "2027-05-06", "10:00"), "stay", "Casa");
const [first, second] = tripDays(trip) as [string, string];
const [casa] = trip.activities.filter((a) => a.kind === "stay");
const items = agendaItems(trip);
const museum = items.find((item) => item.kind === "visit")!;
const calendar = {
  canMove: true,
  dates: tripDays(trip).map((day) => ({ day })),
  items,
  readOnly: false,
  selecting: false,
  trip,
} as Parameters<typeof landingRules>[0];
const rules = landingRules(calendar);
const parentId = newRow(trip).id as never;

test("nothing lands outside the trip, or while the calendar can’t be changed", () => {
  expect(rules.canLand({ day: first, minute: 600 }, museum)).toBe(true);
  expect(rules.canLand({ day: addDays(first, -1), minute: 600 }, museum)).toBe(false);
  for (const locked of [{ canMove: false }, { readOnly: true }])
    expect(landingRules({ ...calendar, ...locked }).canLand({ day: first, minute: 600 }, museum)).toBe(false);
});

test("a place to stay lands on a day or its Stay row, and a visit everywhere else", () => {
  expect(rules.canLand({ day: first, strip: "stay" }, undefined, true)).toBe(true);
  expect(rules.canLand({ day: first, strip: "idea" }, undefined, true)).toBe(false);
  expect(rules.canLand({ day: first, parentId }, undefined, true)).toBe(false);
  expect(rules.canLand({ day: first, strip: "stay" }, museum)).toBe(false);
  expect(rules.canLand({ day: first, strip: "idea" }, museum)).toBe(true);
  expect(rules.placeOf(casa!.id, { day: first, strip: "idea" })).toBeUndefined();
  expect(rules.placeOf(casa!.id, { day: first, minute: 600 })).toEqual({ day: first, time: undefined });
  expect(rules.placeOf(museum.id, { day: first, strip: "stay" })).toBeUndefined();
});

test("a dropped visit takes the time of the line, and keeps its own where there is none", () => {
  expect(rules.placeOf(museum.id, { day: second, minute: 615 })).toEqual({ day: second, time: "10:15" });
  expect(rules.placeOf(museum.id, { day: first })).toEqual({ day: first, time: "10:00" });
  expect(rules.placeOf(museum.id, { day: first, strip: "idea" })).toEqual({ day: first, time: undefined });
});

test("new transport and separate plans start only at a time of day, and not while selecting", () => {
  expect(rules.canStart({ day: first, minute: 600 })).toBe(true);
  for (const target of [
    { day: first },
    { day: first, minute: 600, strip: "idea" as const },
    { day: first, minute: 600, parentId },
  ])
    expect(rules.canStart(target)).toBe(false);
  expect(landingRules({ ...calendar, selecting: true }).canStart({ day: first, minute: 600 })).toBe(false);
});

test("a day that a flight cuts short takes nothing outside its hours", () => {
  const cut = landingRules({
    ...calendar,
    dates: [{ day: first, from: 300, until: 900 }] as (typeof calendar)["dates"],
  });
  expect(cut.firstMinute(first)).toBe(300);
  expect([285, 300, 885, 900].map((minute) => cut.canLand({ day: first, minute }, museum))).toEqual([
    false,
    true,
    true,
    false,
  ]);
  expect(cut.canLand({ day: first, strip: "stay" }, undefined, true)).toBe(false);
});
