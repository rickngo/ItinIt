import { expect } from "@playwright/test";
import { open, test } from "./app";
import { agendaItems, attendees, makeRange, newRow, validateTrip, type Trip } from "../lib/model";
import {
  addTravelers,
  changeAttendance,
  changeNight,
  deleteTraveler,
  mergeEdit,
  personalEdit,
  planSeparately,
  reverseEdit,
  saveJourney,
  travelerPlans,
} from "../lib/planning";
import { sampleTrip } from "../lib/sampleTrip";
import { coverage } from "../lib/accommodation";

const travelers = ["local-traveler", "Amy", "Kai", "Rin"].map((id) => ({
  ...newRow(sampleTrip, id),
  name: id === "local-traveler" ? "You" : id,
}));
function plans() {
  const base = addTravelers(sampleTrip, travelers);
  const trip = planSeparately(base, {
    time: makeRange(base.startDate, "10:00", "14:00", base.timeZone),
    forId: "Amy",
    joining: ["Amy"],
    guests: [],
    choices: {},
    action: "take",
    keepBookings: false,
  });
  const [_, temple, lunch] = trip.visits;
  if (temple.plan.kind !== "activity" || lunch.plan.kind !== "activity") throw Error();
  temple.bookings = [{ activityId: temple.plan.activityId, reference: "TEMPLE" }];
  lunch.bookings = [{ activityId: lunch.plan.activityId, reference: "LUNCH" }];
  lunch.attendance = { include: ["Kai"], exclude: [] };
  const stay = trip.stays[0];
  stay.travelerIds = ["Amy", "Rin"];
  stay.bookings[0].reference = "HOTEL";
  trip.stays.push({
    ...stay,
    ...newRow(trip, "only-amy"),
    travelerIds: ["Amy"],
    bookings: [{ activityId: stay.activityId, reference: "ROOM" }],
  });
  const night = changeNight(trip, trip.startDate, "Amy", "No accommodation needed", "Personal note");
  const mode = trip.activities.find((a) => a.kind === "transport")!;
  const common = {
    mode,
    booked: true,
    departureZone: trip.timeZone,
    arrivalZone: trip.timeZone,
    date: trip.startDate,
    arrivalDate: trip.startDate,
  };
  return saveJourney(night, undefined, [
    {
      ...common,
      id: "one",
      time: makeRange(trip.startDate, "17:00", "18:00", trip.timeZone),
      travelerIds: ["Amy"],
      route: { from: "East", to: "Central" },
      reference: "ONE",
    },
    {
      ...common,
      id: "two",
      time: makeRange(trip.startDate, "18:30", "19:30", trip.timeZone),
      travelerIds: ["Amy", "Kai"],
      route: { from: "Central", to: "West" },
      reference: "TWO",
    },
    {
      ...common,
      id: "three",
      travelerIds: ["Amy"],
      route: { from: "West", to: "North" },
      reference: "THREE",
    },
    { ...common, id: "four", travelerIds: ["Rin"], route: { from: "North", to: "Kyoto" }, reference: "FOUR" },
  ]);
}
const schedule = (t: Trip, id: string) =>
  agendaItems(t, id)
    .map((r) => r.id)
    .sort();

test(
  "deletion removes only exclusive records and keeps the other travelers’ actual schedules and reservations",
  { tag: "@rules" },
  () => {
    const t = plans();
    const preview = travelerPlans(t, "Amy");
    const labels = preview.flatMap((p) => p.bookings).join();
    for (const name of ["LUNCH", "TEMPLE", "ROOM", "HOTEL", "ONE", "TWO", "THREE"])
      expect(labels).toContain(name);
    expect(labels).not.toContain("FOUR");
    expect(() => deleteTraveler(t, "Amy", false, [])).toThrow(/bookings/);
    expect(() => deleteTraveler(t, "Amy", true, ["Amy"])).toThrow(/Unlink/);
    const result = deleteTraveler(t, "Amy", true, []);
    validateTrip(result);
    expect(result.activities).toEqual(t.activities);
    expect(result.nightOverrides).toHaveLength(0);
    expect(result.stays).toHaveLength(1);
    expect(result.stays[0].travelerIds).toEqual(["Rin"]);
    expect(result.stays[0].bookings).toEqual(t.stays[0].bookings);
    expect(result.journeys[0].legs.map((l) => l.id)).toEqual(["two", "four"]);
    expect(result.journeys[0].legs[0].travelerIds).toEqual(["Kai"]);
    expect(result.visits.find((v) => v.id === "two")!.bookings[0].reference).toBe("TWO");
    expect(result.visits.some((v) => v.id === "one")).toBe(false);
    expect(result.visits.some((v) => v.id === t.visits[1].id)).toBe(false);
    const lunch = result.visits.find((v) => v.id === t.visits[2].id)!;
    expect(lunch.bookings).toEqual(t.visits[2].bookings);
    expect(attendees(result, lunch)).toEqual(["Kai"]);
    expect(JSON.stringify(result)).not.toContain("Amy");
    for (const person of result.travelers) {
      expect(schedule(result, person.id)).toEqual(schedule(t, person.id));
      expect(coverage(result, person.id).map((n) => n.status)).toEqual(
        coverage(t, person.id).map((n) => n.status),
      );
    }
    expect(t.travelers).toHaveLength(4);
  },
);

test(
  "ends a split if everyone remaining attends, keeps an unaffected path and clears an empty journey",
  { tag: "@rules" },
  () => {
    const t = plans();
    t.visits[2].attendance = { include: ["Kai", "Rin", "local-traveler"], exclude: [] };
    const only = t.journeys[0].legs.splice(2, 1);
    t.journeys.push({ ...newRow(t), legs: only });
    const next = deleteTraveler(t, "Amy", true, []);
    expect(next.splits).toHaveLength(0);
    expect(next.journeys).toHaveLength(1);
    expect(next.visits.find((v) => v.id === t.visits[2].id)?.attendance).toBeUndefined();
    const more = planSeparately(t, {
      time: t.splits[0].time,
      forId: "Rin",
      joining: ["Rin"],
      guests: [],
      choices: {},
      action: "fresh",
      keepBookings: true,
    });
    const remaining = deleteTraveler(more, "Amy", true, []);
    expect(remaining.splits[0].paths).toHaveLength(2);
    for (const person of remaining.travelers)
      expect(schedule(remaining, person.id)).toEqual(schedule(more, person.id));
  },
);

test(
  "an excluded attendee does not trigger an unrelated confirmation or change who attends",
  { tag: "@rules" },
  () => {
    const t = plans();
    const customized = changeAttendance(t, t.splits[0].id, t.visits[1].id, ["Rin", "Kai"]);
    expect(
      travelerPlans(customized, "Amy")
        .flatMap((p) => p.bookings)
        .join(),
    ).not.toContain("TEMPLE");
    const result = deleteTraveler(customized, "Amy", true, []);
    for (const person of result.travelers)
      expect(schedule(result, person.id)).toEqual(schedule(customized, person.id));
  },
);

test(
  "a stale delete, ordinary removal, and personal history cannot recreate a traveler",
  { tag: "@rules" },
  () => {
    const t = plans();
    const newer = structuredClone(t);
    newer.visits[1].notes = "Changed";
    expect(() => deleteTraveler(t, "Amy", true, [], newer)).toThrow(/Someone else changed/);
    const gone = deleteTraveler(t, "Amy", true, []);
    expect(() => mergeEdit(t, gone, t)).toThrow(/Someone else changed/);
    expect(personalEdit(t, gone)).toBeUndefined();
    expect(() => reverseEdit({ before: t, after: gone, label: "Old edit" }, gone)).toThrow(
      /Someone else changed/,
    );
    expect(() => reverseEdit(personalEdit(t, newer)!, gone)).toThrow(/Someone else changed/);
    const edited = { ...t, title: "Latest title" };
    const saved = mergeEdit(t, edited, gone);
    expect(saved.travelers).toEqual(gone.travelers);
    const undo = reverseEdit(personalEdit(t, edited)!, saved);
    expect(undo.travelers).toEqual(gone.travelers);
    expect(undo.title).toBe(t.title);
  },
);

test(
  "undo of a split started with guests preserves the roster and Redo cannot restore a deleted participant",
  { tag: "@rules" },
  () => {
    const t = planSeparately(sampleTrip, {
      time: makeRange(sampleTrip.startDate, "10:00", "14:00", sampleTrip.timeZone),
      forId: "Amy",
      joining: ["Amy"],
      guests: travelers,
      choices: {},
      action: "fresh",
      keepBookings: true,
    });
    const step = personalEdit(sampleTrip, t)!;
    const undo = reverseEdit(step, t);
    expect(undo.travelers).toEqual(t.travelers);
    expect(undo.splits).toEqual([]);
    const deleted = deleteTraveler(undo, "Amy", true, []);
    expect(() => reverseEdit({ ...step, before: step.after, after: step.before }, deleted)).toThrow(
      /Someone else changed/,
    );
  },
);

test("a stale deletion review in another tab refreshes the roster before allowing a new decision", async ({
  page,
  context,
}) => {
  await open(page, plans());
  const second = await context.newPage();
  await second.goto("/");
  for (const p of [second, page]) {
    await p.bringToFront();
    await p.getByRole("button", { name: "Manage travelers" }).click();
    await p
      .getByRole("group", { name: "Amy", exact: true })
      .getByRole("button", { name: "Delete traveler" })
      .click();
    const dialog = p.getByRole("dialog");
    await expect(dialog).toContainText("THREE");
    await expect(dialog).toContainText("HOTEL");
    await expect(dialog).not.toContainText("FOUR");
    await dialog.getByRole("checkbox").check();
  }
  await page.getByRole("button", { name: "Delete permanently" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await second.bringToFront();
  await second.getByRole("button", { name: "Delete permanently" }).click();
  await expect(second.getByRole("dialog").getByRole("alert")).toContainText("changed");
  await expect(second.getByRole("group", { name: "Amy", exact: true })).toHaveCount(0);
  await second.keyboard.press("Escape");
  await second.reload();
  await expect(second.locator(".board-heading .pill-choices button")).toHaveCount(4);
});
