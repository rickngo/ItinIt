import { expect, test } from "@playwright/test";
import {
  clockFields,
  migrateTrip,
  decodeTrip,
  validateTrip,
  agendaItems,
  makeRange,
  newRow,
} from "../lib/model";
import type { Item, Trip } from "../lib/legacy";
import { moveEntry, mergeEdit, applyItem, deleteEntry } from "../lib/planning";

const item: Item = {
  id: "tea",
  title: "Tea workshop",
  category: "activity",
  location: "Gion",
  date: "2027-04-06",
  time: "13:30",
  endTime: null,
  endDate: null,
  notes: "Meet by the entrance",
  url: "",
  booked: true,
};
const old: Trip = {
  id: "test-trip",
  title: "Spring trip",
  destination: "Kyoto",
  timeZone: "Asia/Tokyo",
  startDate: "2027-04-05",
  endDate: "2027-04-10",
  items: [item, { ...item, id: "museum", title: "Museum", time: "16:00", endTime: "16:45" }],
};

test(
  "upgrades the original trip with stable IDs, preserving explicit end times and booking notes",
  { tag: "@rules" },
  () => {
    const trip = migrateTrip(old);
    expect(migrateTrip(old)).toEqual(trip);
    expect(clockFields(trip.visits[0].time)).toEqual({
      date: "2027-04-06",
      time: "13:30",
      endTime: "14:30",
    });
    expect(clockFields(trip.visits[1].time).endTime).toEqual("16:45");
    expect(trip.visits[0].notes).toBe(item.notes);
    expect(trip.visits[0].bookings[0].activityId).toBe(trip.activities[0].id);
  },
);

test(
  "independent schedule edits merge and a stale edit of the same visit gets rejected",
  { tag: "@rules" },
  () => {
    const base = migrateTrip(old);
    const a = moveEntry(base, "tea", "2027-04-07", "10:00");
    const b = moveEntry(base, "museum", "2027-04-08", "15:00");
    const first = mergeEdit(base, a, base);
    const both = mergeEdit(base, b, first);
    expect(both.visits.map((v) => clockFields(v.time).date)).toEqual(["2027-04-07", "2027-04-08"]);
    expect(() => mergeEdit(base, a, both)).toThrow(/Someone else changed/);
  },
);

test("a date-only visit edit preserves elapsed duration across daylight saving", { tag: "@rules" }, () => {
  const trip = migrateTrip({
    ...old,
    timeZone: "America/New_York",
    startDate: "2027-03-13",
    endDate: "2027-03-14",
    items: [{ ...item, date: "2027-03-13", time: "01:00", endTime: "04:00" }],
  });
  const visit = agendaItems(trip)[0];
  const moved = applyItem(trip, { ...visit, date: "2027-03-14" });
  expect(clockFields(moved.visits[0].time)).toEqual({
    date: "2027-03-14",
    time: "01:00",
    endTime: "05:00",
  });
});

test(
  "upgrades existing v2 trips and preserves path membership through visit edits",
  { tag: "@rules" },
  () => {
    const trip = migrateTrip(old);
    const { splits: _splits, travelers: _travelers, ...beforeSplits } = trip;
    expect(decodeTrip(beforeSplits)).toEqual(trip);
    trip.travelers.push({ ...newRow(trip, "guest"), name: "Guest" });
    trip.splits.push({
      ...newRow(trip, "afternoon"),
      title: "Afternoon",
      time: makeRange(old.startDate, "12:00", "18:00", old.timeZone),
      paths: [
        { id: "art", name: "Art", travelerIds: ["guest"], visitIds: ["tea"] },
        { id: "walk", name: "Walk", travelerIds: [], visitIds: ["museum"] },
      ],
    });
    let next = moveEntry(trip, "tea", old.startDate, "14:00");
    next = moveEntry(next, "museum", old.startDate, "14:00");
    validateTrip(next);
    expect(agendaItems(next).map((i) => i.conflict)).toEqual([false, false]);
    expect(agendaItems(next, "guest").map((i) => i.id)).toEqual(["tea"]);
    const reassigned = moveEntry(next, "museum", old.startDate, "14:00", undefined, "art");
    validateTrip(reassigned);
    expect(agendaItems(reassigned, "guest").every((i) => i.conflict)).toBe(true);
    expect(reassigned.splits[0].paths[1].visitIds).toEqual([]);
    const repeat = moveEntry(next, trip.activities[0].id, old.startDate, "15:00", undefined, "art");
    validateTrip(repeat);
    expect(repeat.splits[0].paths[0].visitIds).toHaveLength(2);
    expect(() => validateTrip(moveEntry(next, "tea", old.endDate, "14:00"))).toThrow(/split window/);
    const tea = agendaItems(next).find((i) => i.id === "tea")!;
    const shared = applyItem(next, { ...tea, pathId: null });
    validateTrip(shared);
    expect(agendaItems(shared).every((i) => i.conflict)).toBe(true);
    const removed = deleteEntry(next, "tea");
    validateTrip(removed);
    expect(removed.splits[0].paths[0].visitIds).toEqual([]);
  },
);

test(
  "a placement cannot overwrite research and an anytime note follows only that occurrence",
  { tag: "@rules" },
  () => {
    const base = migrateTrip(old);
    const research = base.activities[0];
    research.notes = "Shared research";
    const first = moveEntry(base, research.id, old.endDate);
    const idea = agendaItems(first).find((v) => v.kind === "idea")!;
    expect(idea.notes).toBe("");
    const edited = applyItem(first, {
      ...idea,
      title: "Stale title",
      activityNotes: "Stale research",
      notes: "Bring the passes",
    });
    const converted = moveEntry(decodeTrip(edited), idea.id, old.endDate, "11:00");
    expect(converted.activities).toEqual(base.activities);
    expect(converted.visits.find((v) => v.id === idea.id)?.notes).toBe("Bring the passes");
    expect(converted.visits.find((v) => v.id === "tea")?.notes).toBe(item.notes);
  },
);

test(
  "moving a legacy booking twice retains its first confirmed instant, reference and zone",
  { tag: "@rules" },
  () => {
    const trip = migrateTrip(old);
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
