import { expect, test } from "vitest";
import { editQuestions } from "../../lib/editQuestions";
import {
  agendaItems,
  makeRange,
  SeparatePlansWindowError,
  validateTrip,
  type Trip,
  type ActivityId,
  type VisitId,
} from "../../lib/model";
import {
  addTravelers,
  applyItem,
  changeAttendance,
  moveItem,
  moveSeparatePlans,
  planSeparately,
  resizeSeparatePlans,
} from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { editableItems, apart, exploreGion } from "../trips";
import { idFor, me, traveler } from "../ids";

const entry = (trip: Trip, title: string) => editableItems(trip).find((item) => item.title === title)!;
const coffee = entry(sampleTrip, "Morning coffee");
const pottery = entry(sampleTrip, "Pottery studio visit");
const stay = sampleTrip.stays[0];
const monday = sampleTrip.startDate;
const wednesday = "2027-04-07";
const kinds = (base: Trip, next: Trip) => editQuestions(base, next).map((q) => q.kind);

function separateTrip() {
  const trip = addTravelers(
    sampleTrip,
    ["Alex", "Emi"].map((name) => traveler(sampleTrip, name)),
  );
  return planSeparately(trip, {
    time: makeRange(monday, "09:30", "14:30", trip.timeZone),
    forId: idFor("Alex"),
    joining: [idFor("Alex")],
    guests: [],
    action: "copy",
    choices: { [sampleTrip.visits[2].id]: "shared" },
    keepBookings: true,
  });
}

test("moving a visit to a free time asks nothing", () => {
  expect(kinds(sampleTrip, moveItem(sampleTrip, coffee.id, { date: monday, time: "06:00" }))).toEqual([]);
});

test("changing a booked stay lists what is reserved and what is planned", () => {
  const next = structuredClone(sampleTrip);
  next.stays[0].checkOut = "2027-04-09";
  expect(editQuestions(sampleTrip, next)).toMatchObject([
    {
      kind: "stay",
      name: "Hana House",
      reservations: [expect.stringMatching(/^Hana House · .* · Reserved$/)],
    },
  ]);
  next.stays[0] = { ...stay, bookings: [] };
  expect(editQuestions(sampleTrip, next)).toMatchObject([
    { reservations: [expect.stringMatching(/Remove confirmation$/)] },
  ]);
  expect(kinds(sampleTrip, { ...sampleTrip, stays: [] })).toEqual([]);
});

test("a new traveler is checked against bookings made for everyone", () => {
  const alone = addTravelers(sampleTrip, [traveler(sampleTrip, "Alex")]);
  expect(kinds(sampleTrip, alone)).toEqual([]);
  const together = addTravelers(alone, [traveler(alone, "Emi")]);
  const [question, ...rest] = editQuestions(alone, together, { selfId: idFor("Alex") });
  expect(rest).toEqual([]);
  expect(question).toMatchObject({ kind: "attendance" });
  expect(question.kind === "attendance" && question.bookings).toEqual([
    "Pottery studio visit · You, Emi",
    expect.stringMatching(/^Hana House · /),
  ]);
});

test("moving a booked visit compares the reservation with the new plan", () => {
  const next = moveItem(sampleTrip, pottery.id, { date: wednesday, time: "16:00" });
  expect(editQuestions(sampleTrip, next)).toMatchObject([
    {
      kind: "bookings",
      changes: [
        {
          name: "Pottery studio visit",
          reservation: sampleTrip.visits.find((v) => v.id === pottery.id)!.time,
          plan: { time: "16:00" },
        },
      ],
    },
  ]);
});

test("moving separate plans counts the visits they carry, and changing an edge asks nothing", () => {
  const [{ id }] = apart.separatePlans;
  expect(editQuestions(apart, moveSeparatePlans(apart, id, "2027-04-06", "10:15"))).toMatchObject([
    { kind: "separatePlans", count: 1 },
  ]);
  expect(editQuestions(apart, resizeSeparatePlans(apart, id, "09:45", "start"))).toEqual([]);
});

test("moving a parent activity counts the visits it carries, with their bookings", () => {
  const base = structuredClone(sampleTrip);
  expect(editQuestions(base, moveItem(base, exploreGion.id, { date: monday, time: "17:00" }))).toMatchObject([
    { kind: "parent", count: 1, booked: 0, changes: [] },
  ]);
  const walk = base.visits.find((v) => v.parentId)!;
  if (walk.plan.kind !== "activity") throw Error();
  walk.bookings = [{ activityId: walk.plan.activityId, reference: "TEST" }];
  expect(editQuestions(base, moveItem(base, exploreGion.id, { date: monday, time: "17:00" }))).toMatchObject([
    { kind: "parent", count: 1, booked: 1, changes: [{ name: "Walk through Gion" }] },
  ]);
  base.visits = base.visits.filter((v) => v !== walk);
  expect(kinds(base, moveItem(base, exploreGion.id, { date: monday, time: "17:00" }))).toEqual([]);
});

test("an overlap is asked about once, after the booking", () => {
  const onTea = moveItem(sampleTrip, pottery.id, { date: wednesday, time: "11:00" });
  expect(editQuestions(sampleTrip, onTea)).toMatchObject([
    { kind: "bookings" },
    {
      kind: "overlap",
      visit: { title: "Pottery studio visit" },
      commitments: [{ title: "Tea and wagashi" }],
    },
  ]);
  expect(kinds(onTea, applyItem(onTea, { ...coffee, endTime: "08:30" }))).toEqual([]);
});

test("a visit that a traveler joins can overlap without moving", () => {
  const base = separateTrip();
  const [separatePlans] = base.separatePlans;
  const visits = agendaItems(base)
    .filter((item) => item.kind === "visit")
    .filter((item) => item.title === "Kiyomizu-dera");
  expect(visits).toHaveLength(2);
  const [joined] = visits.filter((item) => item.attendeeIds.includes(idFor("Emi")));
  const next = changeAttendance(base, separatePlans.id, joined.id, [idFor("Alex"), idFor("Emi")]);
  expect(editQuestions(base, next)).toMatchObject([{ kind: "overlap", visit: { id: joined.id } }]);
});

test("a visit outside its separate plans has its own error", () => {
  const base = separateTrip();
  const own = editableItems(base).find((item) => item.kind === "visit" && item.pathId)!;
  const evening = { ...own, time: "18:00", endTime: "19:00" };
  expect(() => applyItem(base, evening, idFor("Alex"))).toThrow(SeparatePlansWindowError);
});

test("an activity dragged out of separate plans asks before everyone gets it", () => {
  const inside = apart.visits.find((v) => v.pathId)!;
  const { title, date, time } = entry(apart, "Bamboo grove walk") as {
    title: string;
    date: string;
    time: string;
  };
  expect(inside.id).toBe(entry(apart, title).id);
  const drag = (to: { date: string; time?: string; parentId?: VisitId }) =>
    moveItem(apart, inside.id, { ...to, share: true });
  const out = drag({ date: wednesday, time: "18:00" });
  validateTrip(out);
  expect(editQuestions(apart, out)[0]).toEqual({ kind: "share", name: title, booked: false });
  expect(entry(out, title)).toMatchObject({ pathId: undefined, attendeeIds: [me, idFor("Maya")] });
  expect(kinds(apart, drag({ date: wednesday }))).toEqual([]);
  expect(kinds(apart, drag({ date, time }))).toEqual([]);

  const longer = { ...editableItems(apart).find((i) => i.id === inside.id)!, endTime: "12:30" };
  expect(() => applyItem(apart, longer)).toThrow(SeparatePlansWindowError);
  expect(kinds(apart, applyItem(apart, longer, undefined, true))).toContain("share");

  const booked = structuredClone(apart);
  const visit = booked.visits.find((v) => v.id === inside.id)!;
  visit.bookings = [
    { activityId: (visit.plan as { activityId: ActivityId }).activityId, ticketTime: visit.time },
  ];
  const moved = moveItem(booked, inside.id, { date: wednesday, time: "18:00", share: true });
  expect(kinds(booked, moved)).toEqual(["share", "bookings"]);
});

test("moving several parent activities counts what is inside each of them", () => {
  const walk = sampleTrip.visits.find((v) => v.parentId)!;
  const parentId = idFor("second parent");
  const base: Trip = {
    ...sampleTrip,
    visits: [
      ...sampleTrip.visits,
      { ...exploreGion, id: parentId },
      { ...walk, id: idFor("second walk"), parentId },
      { ...walk, id: idFor("third walk"), parentId },
    ],
  };
  const next = [exploreGion.id, parentId].reduce(
    (trip, id) => moveItem(trip, id, { date: monday, time: "17:00" }),
    base,
  );
  const [question] = editQuestions(base, next);
  expect(question).toMatchObject({ kind: "parent", parents: 2, count: 3 });
});
