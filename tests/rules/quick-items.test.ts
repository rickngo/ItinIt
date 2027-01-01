import { expect, test } from "vitest";
import { agendaItems, clockFields, type Trip, validateTrip, type VisitId } from "../../lib/model";
import {
  applyItem,
  changeSelection,
  deleteItem,
  editActivities,
  keepQuickItem,
  moveItem,
  personalEdit,
  removePlan,
  reverseEdit,
} from "../../lib/planning";
import { QUICK_ITEM } from "../../components/agenda/agendaDrag";
import { placementPreview } from "../../components/agenda/agendaPreview";
import { editableItems, apart, lisbon, plan } from "../trips";

const [first, second] = ["2027-05-05", "2027-05-06"];
const quick = (trip: Trip, more = {}) => plan(trip, "Walk", first, "10:00", { itineraryOnly: true, ...more });
const walks = (trip: Trip) => editableItems(trip).filter((item) => item.title === "Walk");

test("a quick item keeps its mark while it moves, and goes with its place on the itinerary", () => {
  const trip = quick(lisbon("Quick"));
  const [walk] = walks(trip);
  const moved = moveItem(trip, walk!.id, { date: second, time: "12:00" });
  const anytime = applyItem(moved, { ...walks(moved)[0]!, time: null, endTime: null, kind: "idea" });
  expect(walks(anytime)).toMatchObject([{ kind: "idea", date: second, itineraryOnly: true }]);
  for (const planned of [trip, moved, anytime]) {
    const removed = deleteItem(planned, walk!.id);
    expect([removed.activities, removed.visits, removed.dayIdeas]).toEqual([[], [], []]);
  }
});

test("undoing the removal of a quick item brings back all of it", () => {
  const trip = quick(lisbon("Quick"), { notes: "Along the river" });
  const removed = deleteItem(trip, walks(trip)[0]!.id);
  const back = reverseEdit(personalEdit(trip, removed)!, removed);
  expect(walks(back)).toMatchObject([{ notes: "Along the river", itineraryOnly: true }]);
});

test("a copy of a quick item is separate, and removing a group deletes only its own", () => {
  const trip = quick(plan(lisbon("Quick"), "Museum", first, "12:00"));
  const both = trip.visits.map((v) => v.id);
  const copied = changeSelection(trip, both, { kind: "duplicate", date: second });
  validateTrip(copied);
  expect(copied.activities.map((a) => a.name).sort()).toEqual(["Museum", "Walk", "Walk"]);
  expect(new Set(walks(copied).map((item) => item.activityId)).size).toBe(2);
  const left = changeSelection(copied, both, { kind: "remove" });
  expect(left.activities.map((a) => a.name).sort()).toEqual(["Museum", "Walk"]);
  expect(walks(left)).toMatchObject([{ date: second }]);
});

test("a quick item saved as an activity stays in the lists after its visit is gone", () => {
  const trip = quick(lisbon("Quick"));
  const [walk] = walks(trip);
  const kept = keepQuickItem(trip, walk!.activityId!);
  expect(kept.visits).toEqual(trip.visits);
  expect(deleteItem(kept, walk!.id).activities).toMatchObject([{ name: "Walk" }]);
  expect(kept.activities[0]).not.toHaveProperty("itineraryOnly");
});

test("a quick item can’t be unplanned, so it stays where others go back to the lists", () => {
  const parent = plan(lisbon("Quick"), "Alfama", first, "09:00", { endTime: "13:00", holds: true });
  const holder = parent.visits[0]!;
  const inside = quick(plan(parent, "Museum", first, "11:00", { parentId: holder.id }), {
    parentId: holder.id,
  });
  const emptied = applyItem(inside, {
    ...editableItems(inside).find((item) => item.id === holder.id)!,
    holds: undefined,
    inside: "unplan",
  });
  expect(emptied.visits).toHaveLength(2);
  expect(walks(emptied)).toMatchObject([{ time: "10:00" }]);

  const separatePlans = apart.separatePlans[0]!;
  const path = separatePlans.paths[1]!;
  const { date, time } = clockFields(separatePlans.time);
  const trip = quick(apart, { date, time, pathId: path.id });
  expect(walks(trip)).toMatchObject([{ pathId: path.id }]);
  expect(walks(removePlan(trip, separatePlans.id, path.id, true))).toHaveLength(1);
});

test("a quick item isn’t changed along with saved activities", () => {
  const trip = quick(lisbon("Quick"));
  expect(() => editActivities(trip, [trip.activities[0]!.id], { category: "food" })).toThrow(/Choose saved/);
});

test("a dragged quick item says whether it fits, also inside a parent activity", () => {
  const trip = plan(lisbon("Quick"), "Alfama", first, "09:00", { endTime: "13:00", holds: true });
  const items = agendaItems(trip);
  const at = (minute: number, parentId?: VisitId) =>
    placementPreview(trip, items, { id: QUICK_ITEM, day: first, minute, parentId });
  expect(at(840)).toMatchObject({ range: "2:00–3:00 PM", status: "Fits" });
  expect(at(600)).toMatchObject({ conflict: true });
  expect(at(600, trip.visits[0]!.id)).toMatchObject({ status: "Fits" });
});
