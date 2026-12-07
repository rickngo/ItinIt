import { expect, test } from "@playwright/test";
import { clockFields, migrateTrip } from "../lib/model";
import type { Item, Trip } from "../lib/legacy";
import { moveEntry, mergeEdit } from "../lib/planning";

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
  items: [
    item,
    { ...item, id: "museum", title: "Museum", time: "16:00", endTime: "16:45" },
  ],
};

test("upgrades the original trip with stable IDs, preserving explicit end times and booking notes", () => {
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
});

test("independent schedule edits merge and a stale edit of the same visit gets rejected", () => {
  const base = migrateTrip(old);
  const a = moveEntry(base, "tea", "2027-04-07", "10:00");
  const b = moveEntry(base, "museum", "2027-04-08", "15:00");
  const first = mergeEdit(base, a, base);
  const both = mergeEdit(base, b, first);
  expect(both.visits.map((v) => clockFields(v.time).date)).toEqual([
    "2027-04-07",
    "2027-04-08",
  ]);
  expect(() => mergeEdit(base, a, both)).toThrow(/another session/);
});
