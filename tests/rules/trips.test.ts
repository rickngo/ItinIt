import { editableItems } from "../trips";
import { expect, test } from "vitest";
import {
  clockFields,
  addDays,
  emptyTrip,
  decodeTrip,
  validateTrip,
  agendaItems,
  isTimed,
  makeRange,
  newRow,
  type Trip,
  type PathId,
  asId,
} from "../../lib/model";
import { moveItem, mergeEdit, applyItem, deleteItem, updateTripDetails } from "../../lib/planning";
import { newSampleTrip, sampleTrip } from "../../lib/sampleTrip";
import { idFor, traveler } from "../ids";

const notes = "Meet by the entrance";
function booked(timeZone: string, visits: [string, string, string, string, string][]) {
  const days = visits.map((v) => v[2]).sort();
  const trip = emptyTrip({
    id: idFor("test-trip"),
    title: "Spring trip",
    destination: "Kyoto",
    timeZone,
    startDate: addDays(days[0], -1),
    endDate: addDays(days[0], 4),
  });
  for (const [id, name, day, start, end] of visits) {
    const activityId = idFor("activity-" + id);
    trip.activities.push({
      ...newRow(trip, activityId),
      name,
      kind: "activity",
    });
    trip.visits.push({
      ...newRow(trip, idFor(id)),
      time: makeRange(day, start, end, timeZone),
      notes,
      bookings: [{ activityId }],
      plan: { kind: "activity", activityId },
    });
  }
  return trip;
}
const spring = () =>
  booked("Asia/Tokyo", [
    ["tea", "Tea workshop", "2027-04-06", "13:30", "14:30"],
    ["museum", "Museum", "2027-04-06", "16:00", "16:45"],
  ]);
const { startDate, endDate, timeZone } = spring();

test("independent schedule edits merge and a stale edit of the same visit gets rejected", () => {
  const base = spring();
  const a = moveItem(base, idFor("tea"), { date: "2027-04-07", time: "10:00" });
  const b = moveItem(base, idFor("museum"), { date: "2027-04-08", time: "15:00" });
  const first = mergeEdit(base, a, base);
  const both = mergeEdit(base, b, first);
  expect(both.visits.map((v) => clockFields(v.time).date)).toEqual(["2027-04-07", "2027-04-08"]);
  expect(() => mergeEdit(base, a, both)).toThrow(/Someone else changed/);
});

test("a date-only visit edit preserves elapsed duration across daylight saving", () => {
  const trip = booked("America/New_York", [["tea", "Tea workshop", "2027-03-13", "01:00", "04:00"]]);
  const visit = editableItems(trip)[0];
  const moved = applyItem(trip, { ...visit, date: "2027-03-14" });
  expect(clockFields(moved.visits[0].time)).toEqual({
    date: "2027-03-14",
    time: "01:00",
    endTime: "05:00",
  });
});

test("a visit stays in its separate plan through edits", () => {
  const trip = spring();
  for (const name of ["guest", "friend"]) trip.travelers.push(traveler(trip, name));
  trip.separatePlans.push({
    ...newRow(trip, idFor("afternoon")),
    title: "Afternoon",
    time: makeRange(startDate, "12:00", "18:00", timeZone),
    paths: [
      { id: idFor("art"), name: "Art", travelerIds: [idFor("guest")] },
      { id: idFor("walk"), name: "Walk", travelerIds: [idFor("friend")] },
    ],
  });
  for (const [id, pathId] of [
    ["tea", "art"],
    ["museum", "walk"],
  ])
    Object.assign(
      trip.visits.find((v) => v.id === idFor(id!))!,
      {
        pathId: idFor(pathId!),
        time: makeRange(startDate, "12:30", "13:30", timeZone),
      },
    );
  const inPlan = (t: Trip, id: PathId) => t.visits.filter((v) => v.pathId === id);
  let next = moveItem(trip, idFor("tea"), { date: startDate, time: "14:00" });
  next = moveItem(next, idFor("museum"), { date: startDate, time: "14:00" });
  validateTrip(next);
  expect(
    agendaItems(next)
      .filter(isTimed)
      .map((i) => i.conflict),
  ).toEqual([false, false]);
  expect(agendaItems(next, idFor("guest")).map((i) => i.id)).toEqual([idFor("tea")]);
  const reassigned = moveItem(next, idFor("museum"), {
    date: startDate,
    time: "14:00",
    pathId: idFor("art"),
  });
  validateTrip(reassigned);
  expect(agendaItems(reassigned, idFor("guest")).every((i) => isTimed(i) && i.conflict)).toBe(true);
  expect(inPlan(reassigned, idFor("walk"))).toEqual([]);
  const repeat = moveItem(next, trip.activities[0].id, {
    date: startDate,
    time: "15:00",
    pathId: idFor("art"),
  });
  validateTrip(repeat);
  expect(inPlan(repeat, idFor("art"))).toHaveLength(2);
  expect(() => validateTrip(moveItem(next, idFor("tea"), { date: endDate, time: "14:00" }))).toThrow(
    /within its separate plans/,
  );
  const tea = editableItems(next).find((i) => i.id === idFor("tea"))!;
  const shared = applyItem(next, { ...tea, pathId: null });
  validateTrip(shared);
  expect(agendaItems(shared).every((i) => isTimed(i) && i.conflict)).toBe(true);
  const removed = deleteItem(next, idFor("tea"));
  validateTrip(removed);
  expect(inPlan(removed, idFor("art"))).toEqual([]);
});

test("a placement cannot overwrite research and an anytime note follows only that occurrence", () => {
  const base = spring();
  const research = base.activities[0];
  research.notes = "Shared research";
  const first = moveItem(base, research.id, { date: endDate });
  const idea = agendaItems(first).find((v) => v.kind === "idea")!;
  expect(idea.notes).toBe("");
  const edited = applyItem(first, {
    ...idea,
    title: "Stale title",
    activityNotes: "Stale research",
    notes: "Bring the passes",
  });
  const converted = moveItem(decodeTrip(edited), idea.id, { date: endDate, time: "11:00" });
  expect(converted.activities).toEqual(base.activities);
  expect(converted.visits.find((v) => v.id === asId(idea.id))?.notes).toBe("Bring the passes");
  expect(converted.visits.find((v) => v.id === idFor("tea"))?.notes).toBe(notes);
});

test("moving a booking twice retains its first confirmed instant, reference and zone", () => {
  const trip = spring();
  trip.visits[0].bookings[0].reference = "FICTIONAL-42";
  const first = moveItem(trip, idFor("tea"), { date: "2027-04-07", time: "11:30" });
  const second = moveItem(first, idFor("tea"), { date: "2027-04-08", time: "16:00" });
  expect(second.visits[0].bookings[0]).toMatchObject({
    ticketTime: trip.visits[0].time,
    reference: "FICTIONAL-42",
  });
  expect(trip.visits[0].bookings[0].ticketTime).toBeUndefined();
});

test("a trip that breaks a rule is refused, with a reason", () => {
  const good = () => structuredClone(sampleTrip);
  validateTrip(good());
  const cases: [RegExp, (trip: Trip) => void][] = [
    [/duplicate/, (t) => t.visits.push(t.visits[0])],
    [/Invalid or duplicate/, (t) => (t.visits[0].tripId = idFor("another-trip"))],
    [
      /activities and bookings/,
      (t) => (t.visits[0].plan = { kind: "activity", activityId: idFor("missing") }),
    ],
    [/activities and bookings/, (t) => (t.visits[0].bookings = [{ activityId: t.activities[1].id }])],
    [/unknown parent/, (t) => (t.visits[0].parentId = idFor("missing"))],
    [/main agenda/, (t) => (t.visits.find((v) => v.parentId)!.holds = true)],
    [/day suggestion/, (t) => (t.dayIdeas[0].placement = { kind: "parent", parentId: t.visits[0].id })],
    [/day suggestion/, (t) => (t.dayIdeas[0].placement = { kind: "day", date: "2027-04-11" })],
    [/outside its trip/, (t) => (t.visits[0].time = makeRange("2027-04-11", "09:00", "10:00", t.timeZone))],
    [/properties and reservations/, (t) => (t.stays[0].primaryActivityId = t.activities[0].id)],
    [/check-in during the trip/, (t) => (t.stays[0].checkIn = "2027-04-04")],
    [
      /overnight override/,
      (t) =>
        t.nightOverrides.push({
          ...newRow(t),
          day: t.startDate,
          travelerId: idFor("nobody"),
          status: "In transit",
        } as Trip["nightOverrides"][number]),
    ],
  ];
  for (const [reason, spoil] of cases) {
    const trip = good();
    spoil(trip);
    expect(() => validateTrip(trip), String(reason)).toThrow(reason);
    expect(() => decodeTrip(trip)).toThrow("could not be read");
  }
});

test("shorter or later dates never drop a plan", () => {
  const change = (startDate: string, endDate: string) =>
    updateTripDetails(sampleTrip, { ...sampleTrip, startDate, endDate });
  expect(() => change("2027-04-05", "2027-04-07")).toThrow(/outside|day suggestion|check-in/);
  expect(() => change("2027-04-06", "2027-04-10")).toThrow(/outside|day suggestion|check-in/);
  const longer = change("2027-04-01", "2027-04-20");
  expect(longer).toEqual({ ...sampleTrip, startDate: "2027-04-01", endDate: "2027-04-20" });
});

test("every new sample trip has its own records", () => {
  const ids = (trip: Trip) => JSON.stringify(trip).match(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g)!;
  const [one, two] = ["Alex", "Alex"].map((name) => newSampleTrip(name).trip);
  expect(new Set(ids(one)).isDisjointFrom(new Set(ids(two)))).toBe(true);
  const names = (trip: Trip) => trip.activities.map(({ name }) => name);
  expect(names(one)).toEqual(expect.arrayContaining(names(sampleTrip)));
});
