import { expect, test } from "vitest";
import {
  clockFields,
  addDays,
  emptyTrip,
  encodeTrip,
  decodeSharedTrip,
  decodeTrip,
  validateTrip,
  agendaItems,
  isTimed,
  makeRange,
  newRow,
  type Trip,
} from "../../lib/model";
import { moveEntry, mergeEdit, applyItem, deleteEntry, updateTripDetails } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { withOutings } from "../trips";

const notes = "Meet by the entrance";
/** A trip of booked visits, given as ID, name, day, start and end. */
function booked(timeZone: string, visits: [string, string, string, string, string][]) {
  const days = visits.map((v) => v[2]).sort();
  const trip = emptyTrip({
    id: "test-trip",
    title: "Spring trip",
    destination: "Kyoto",
    timeZone,
    startDate: addDays(days[0], -1),
    endDate: addDays(days[0], 4),
  });
  for (const [id, name, day, start, end] of visits) {
    const activityId = "activity-" + id;
    trip.activities.push({
      ...newRow(trip, activityId),
      name,
      kind: "activity",
      regionId: null,
    });
    trip.visits.push({
      ...newRow(trip, id),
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
  const a = moveEntry(base, "tea", "2027-04-07", "10:00");
  const b = moveEntry(base, "museum", "2027-04-08", "15:00");
  const first = mergeEdit(base, a, base);
  const both = mergeEdit(base, b, first);
  expect(both.visits.map((v) => clockFields(v.time).date)).toEqual(["2027-04-07", "2027-04-08"]);
  expect(() => mergeEdit(base, a, both)).toThrow(/Someone else changed/);
});

test("a date-only visit edit preserves elapsed duration across daylight saving", () => {
  const trip = booked("America/New_York", [["tea", "Tea workshop", "2027-03-13", "01:00", "04:00"]]);
  const visit = agendaItems(trip)[0];
  const moved = applyItem(trip, { ...visit, date: "2027-03-14" });
  expect(clockFields(moved.visits[0].time)).toEqual({
    date: "2027-03-14",
    time: "01:00",
    endTime: "05:00",
  });
});

test("opens trips saved before separate plans existed and preserves path membership through visit edits", () => {
  const trip = spring();
  const { splits: _splits, travelers: _travelers, ...beforeSplits } = trip;
  expect(decodeTrip(beforeSplits)).toEqual(trip);
  trip.travelers.push({ ...newRow(trip, "guest"), name: "Guest" });
  trip.splits.push({
    ...newRow(trip, "afternoon"),
    title: "Afternoon",
    time: makeRange(startDate, "12:00", "18:00", timeZone),
    paths: [
      { id: "art", name: "Art", travelerIds: ["guest"], visitIds: ["tea"] },
      { id: "walk", name: "Walk", travelerIds: [], visitIds: ["museum"] },
    ],
  });
  let next = moveEntry(trip, "tea", startDate, "14:00");
  next = moveEntry(next, "museum", startDate, "14:00");
  validateTrip(next);
  expect(
    agendaItems(next)
      .filter(isTimed)
      .map((i) => i.conflict),
  ).toEqual([false, false]);
  expect(agendaItems(next, "guest").map((i) => i.id)).toEqual(["tea"]);
  const reassigned = moveEntry(next, "museum", startDate, "14:00", undefined, "art");
  validateTrip(reassigned);
  expect(agendaItems(reassigned, "guest").every((i) => isTimed(i) && i.conflict)).toBe(true);
  expect(reassigned.splits[0].paths[1].visitIds).toEqual([]);
  const repeat = moveEntry(next, trip.activities[0].id, startDate, "15:00", undefined, "art");
  validateTrip(repeat);
  expect(repeat.splits[0].paths[0].visitIds).toHaveLength(2);
  expect(() => validateTrip(moveEntry(next, "tea", endDate, "14:00"))).toThrow(/split window/);
  const tea = agendaItems(next).find((i) => i.id === "tea")!;
  const shared = applyItem(next, { ...tea, pathId: null });
  validateTrip(shared);
  expect(agendaItems(shared).every((i) => isTimed(i) && i.conflict)).toBe(true);
  const removed = deleteEntry(next, "tea");
  validateTrip(removed);
  expect(removed.splits[0].paths[0].visitIds).toEqual([]);
});

test("a placement cannot overwrite research and an anytime note follows only that occurrence", () => {
  const base = spring();
  const research = base.activities[0];
  research.notes = "Shared research";
  const first = moveEntry(base, research.id, endDate);
  const idea = agendaItems(first).find((v) => v.kind === "idea")!;
  expect(idea.notes).toBe("");
  const edited = applyItem(first, {
    ...idea,
    title: "Stale title",
    activityNotes: "Stale research",
    notes: "Bring the passes",
  });
  const converted = moveEntry(decodeTrip(edited), idea.id, endDate, "11:00");
  expect(converted.activities).toEqual(base.activities);
  expect(converted.visits.find((v) => v.id === idea.id)?.notes).toBe("Bring the passes");
  expect(converted.visits.find((v) => v.id === "tea")?.notes).toBe(notes);
});

test("moving a booking twice retains its first confirmed instant, reference and zone", () => {
  const trip = spring();
  trip.visits[0].bookings[0].reference = "FICTIONAL-42";
  const first = moveEntry(trip, "tea", "2027-04-07", "11:30");
  const second = moveEntry(first, "tea", "2027-04-08", "16:00");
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
    [/Invalid or duplicate/, (t) => (t.visits[0].tripId = "another-trip")],
    [/Unknown region/, (t) => (t.activities[0].regionId = "missing")],
    [/activities and bookings/, (t) => (t.visits[0].plan = { kind: "activity", activityId: "missing" })],
    [/activities and bookings/, (t) => (t.visits[0].bookings = [{ activityId: t.activities[1].id }])],
    [/unknown parent/, (t) => (t.visits[0].parentId = "missing")],
    [/main agenda/, (t) => (t.visits.find((v) => v.parentId)!.holds = true)],
    [/day suggestion/, (t) => (t.dayIdeas[0].placement = { kind: "parent", parentId: t.visits[0].id })],
    [/day suggestion/, (t) => (t.dayIdeas[0].placement = { kind: "day", date: "2027-04-11" })],
    [/outside its trip/, (t) => (t.visits[0].time = makeRange("2027-04-11", "09:00", "10:00", t.timeZone))],
    [/properties and reservations/, (t) => (t.stays[0].activityId = t.activities[0].id)],
    [/check-in during the trip/, (t) => (t.stays[0].checkIn = "2027-04-04")],
    [
      /overnight override/,
      (t) =>
        t.nightOverrides.push({
          ...newRow(t),
          day: t.startDate,
          travelerId: "nobody",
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

test("an outing saved before parent activities opens as one, with everything inside it", () => {
  const trip = decodeTrip(withOutings(sampleTrip));
  const parent = agendaItems(trip).find((item) => item.id === "explore-gion");
  expect(parent).toMatchObject({
    kind: "visit",
    holds: true,
    title: "Explore Gion",
    region: "Kyoto",
    category: "activity",
    subcategory: "Sightseeing",
    date: "2027-04-05",
    time: "15:00",
    endTime: "18:00",
  });
  const inside = agendaItems(trip).filter((item) => "parentId" in item && item.parentId === parent!.id);
  expect(inside.map((item) => item.title).sort()).toEqual(["Matcha parfait", "Walk through Gion"]);
  // Every device reads the same trip, also after it is saved.
  expect(decodeTrip(withOutings(sampleTrip))).toEqual(trip);
  expect(decodeTrip(JSON.parse(JSON.stringify(encodeTrip(trip))))).toMatchObject(trip);
});

test("shorter or later dates never drop a plan", () => {
  const change = (startDate: string, endDate: string) =>
    updateTripDetails(sampleTrip, { ...sampleTrip, startDate, endDate });
  expect(() => change("2027-04-05", "2027-04-07")).toThrow(/outside|day suggestion|check-in/);
  expect(() => change("2027-04-06", "2027-04-10")).toThrow(/outside|day suggestion|check-in/);
  const longer = change("2027-04-01", "2027-04-20");
  expect(longer).toEqual({ ...sampleTrip, startDate: "2027-04-01", endDate: "2027-04-20" });
});

test("activities saved as Heritage are sightseeing, in the group's trip and on the view link", () => {
  const saved = JSON.parse(JSON.stringify(sampleTrip));
  saved.activities[1].subcategory = "Heritage";
  for (const trip of [decodeTrip(saved), decodeSharedTrip(saved).trip])
    expect(trip.activities.map((activity) => activity.subcategory)).toEqual(
      sampleTrip.activities.map((activity) => activity.subcategory),
    );
});
