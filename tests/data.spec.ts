import { expect, test } from "@playwright/test";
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
} from "../lib/model";
import { moveEntry, mergeEdit, applyItem, deleteEntry } from "../lib/planning";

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
      categoryIds: [],
    });
    trip.visits.push({
      ...newRow(trip, id),
      time: makeRange(day, start, end, timeZone),
      regionBlockId: null,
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

test(
  "independent schedule edits merge and a stale edit of the same visit gets rejected",
  { tag: "@rules" },
  () => {
    const base = spring();
    const a = moveEntry(base, "tea", "2027-04-07", "10:00");
    const b = moveEntry(base, "museum", "2027-04-08", "15:00");
    const first = mergeEdit(base, a, base);
    const both = mergeEdit(base, b, first);
    expect(both.visits.map((v) => clockFields(v.time).date)).toEqual(["2027-04-07", "2027-04-08"]);
    expect(() => mergeEdit(base, a, both)).toThrow(/Someone else changed/);
  },
);

test("a date-only visit edit preserves elapsed duration across daylight saving", { tag: "@rules" }, () => {
  const trip = booked("America/New_York", [["tea", "Tea workshop", "2027-03-13", "01:00", "04:00"]]);
  const visit = agendaItems(trip)[0];
  const moved = applyItem(trip, { ...visit, date: "2027-03-14" });
  expect(clockFields(moved.visits[0].time)).toEqual({
    date: "2027-03-14",
    time: "01:00",
    endTime: "05:00",
  });
});

test(
  "opens trips saved before separate plans existed and preserves path membership through visit edits",
  { tag: "@rules" },
  () => {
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
  },
);

test(
  "a placement cannot overwrite research and an anytime note follows only that occurrence",
  { tag: "@rules" },
  () => {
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
  },
);

test(
  "moving a booking twice retains its first confirmed instant, reference and zone",
  { tag: "@rules" },
  () => {
    const trip = spring();
    trip.visits[0].bookings[0].reference = "FICTIONAL-42";
    const first = moveEntry(trip, "tea", "2027-04-07", "11:30");
    const second = moveEntry(first, "tea", "2027-04-08", "16:00");
    expect(second.visits[0].bookings[0]).toMatchObject({
      ticketTime: trip.visits[0].time,
      reference: "FICTIONAL-42",
    });
    expect(trip.visits[0].bookings[0].ticketTime).toBeUndefined();
  },
);
