import { expect, test } from "@playwright/test";
import { editQuestions } from "../lib/editQuestions";
import { agendaItems, makeRange, newRow, SplitWindowError, validateTrip, type Trip } from "../lib/model";
import { addTravelers, applyItem, changeAttendance, moveEntry, planSeparately } from "../lib/planning";
import { sampleTrip } from "../lib/sampleTrip";

const entry = (trip: Trip, title: string) => agendaItems(trip).find((item) => item.title === title)!;
const coffee = entry(sampleTrip, "Morning coffee");
const pottery = entry(sampleTrip, "Pottery studio visit");
const stay = sampleTrip.stays[0];
const monday = sampleTrip.startDate;
const wednesday = "2027-04-07";
const kinds = (base: Trip, next: Trip) => editQuestions(base, next).map((q) => q.kind);

/** Alex and Emi, who plan the first morning apart. */
function separateTrip() {
  const trip = addTravelers(
    sampleTrip,
    ["Alex", "Emi"].map((name) => ({ ...newRow(sampleTrip, name), name })),
  );
  return planSeparately(trip, {
    time: makeRange(monday, "09:30", "14:30", trip.timeZone),
    forId: "Alex",
    joining: ["Alex"],
    guests: [],
    action: "copy",
    choices: { [sampleTrip.visits[2].id]: "shared" },
    keepBookings: true,
  });
}

test("moving a visit to a free time asks nothing", { tag: "@rules" }, () => {
  expect(kinds(sampleTrip, moveEntry(sampleTrip, coffee.id, monday, "06:00"))).toEqual([]);
});

test("changing a booked stay lists what is reserved and what is planned", { tag: "@rules" }, () => {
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
  // Removing the stay has its own confirmation.
  expect(kinds(sampleTrip, { ...sampleTrip, stays: [] })).toEqual([]);
});

test("a new traveler is checked against bookings made for everyone", { tag: "@rules" }, () => {
  const alone = addTravelers(sampleTrip, [{ ...newRow(sampleTrip, "Alex"), name: "Alex" }]);
  expect(kinds(sampleTrip, alone)).toEqual([]);
  const together = addTravelers(alone, [{ ...newRow(alone, "Emi"), name: "Emi" }]);
  const [question, ...rest] = editQuestions(alone, together, { selfId: "Alex" });
  expect(rest).toEqual([]);
  expect(question).toMatchObject({ kind: "attendance" });
  expect(question.kind === "attendance" && question.bookings).toEqual([
    "Pottery studio visit · You, Emi",
    expect.stringMatching(/^Hana House · /),
  ]);
});

test("moving a booked visit compares the reservation with the new plan", { tag: "@rules" }, () => {
  const next = moveEntry(sampleTrip, pottery.id, wednesday, "16:00");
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

test("moving an outing counts the visits it carries, with their bookings", { tag: "@rules" }, () => {
  const base = structuredClone(sampleTrip);
  expect(editQuestions(base, moveEntry(base, "outing-gion", monday, "17:00"))).toMatchObject([
    { kind: "outing", count: 1, booked: 0, changes: [] },
  ]);
  const walk = base.visits.find((v) => v.regionBlockId)!;
  if (walk.plan.kind !== "activity") throw Error();
  walk.bookings = [{ activityId: walk.plan.activityId, reference: "TEST" }];
  expect(editQuestions(base, moveEntry(base, "outing-gion", monday, "17:00"))).toMatchObject([
    { kind: "outing", count: 1, booked: 1, changes: [{ name: "Walk through Gion" }] },
  ]);
  base.visits = base.visits.filter((v) => v !== walk);
  expect(kinds(base, moveEntry(base, "outing-gion", monday, "17:00"))).toEqual([]);
});

test("an overlap is asked about once, after the booking", { tag: "@rules" }, () => {
  const onTea = moveEntry(sampleTrip, pottery.id, wednesday, "11:00");
  expect(editQuestions(sampleTrip, onTea)).toMatchObject([
    { kind: "bookings" },
    {
      kind: "overlap",
      visit: { title: "Pottery studio visit" },
      commitments: [{ title: "Tea and wagashi" }],
    },
  ]);
  // Leaving an existing overlap alone doesn't ask again.
  expect(kinds(onTea, applyItem(onTea, { ...coffee, endTime: "08:30" }))).toEqual([]);
});

test("a visit that a traveler joins can overlap without moving", { tag: "@rules" }, () => {
  const base = separateTrip();
  const [split] = base.splits;
  const visits = agendaItems(base).filter((item) => item.title === "Kiyomizu-dera");
  expect(visits).toHaveLength(2);
  const [joined] = visits.filter((item) => item.kind === "visit" && item.attendeeIds.includes("Emi"));
  const next = changeAttendance(base, split.id, joined.id, ["Alex", "Emi"]);
  expect(editQuestions(base, next)).toMatchObject([{ kind: "overlap", visit: { id: joined.id } }]);
});

test("a visit outside its separate plans has its own error", { tag: "@rules" }, () => {
  const base = separateTrip();
  const own = agendaItems(base).find((item) => item.kind === "visit" && item.pathId)!;
  const next = applyItem(base, { ...own, time: "18:00", endTime: "19:00" }, "Alex");
  expect(() => validateTrip(next)).toThrow(SplitWindowError);
});
