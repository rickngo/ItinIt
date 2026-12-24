import { expect, test } from "vitest";
import {
  type AgendaItem,
  agendaItems,
  clockFields,
  newRow,
  reusableActivities,
  type SavedActivity,
  type Trip,
} from "../../lib/model";
import { applyItem, deleteEntry, moveEntry, startEntry } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { lisbon, plan } from "../trips";

const [first, second] = ["2027-05-05", "2027-05-06"];
const visits = (trip: Trip) => agendaItems(trip).filter((item) => item.kind === "visit");
const only = (trip: Trip) => {
  expect(visits(trip)).toHaveLength(1);
  return visits(trip)[0];
};

/** A trip with one idea that has every detail filled in. */
function withIdea(more: Partial<SavedActivity> = {}) {
  const trip = lisbon("Details");
  const region = { ...newRow(trip), name: "Belém" };
  const idea: SavedActivity = {
    ...newRow(trip),
    name: "Tile museum",
    kind: "activity",
    subcategory: "Museum",
    regionId: region.id,
    subRegion: "Riverside",
    address: "Rua da Madre 4",
    website: "https://example.com/tiles",
    notes: "Closed on Mondays",
    ...more,
  };
  return { idea, trip: { ...trip, regions: [region], activities: [idea] } };
}

test("an idea keeps every detail while it gets a day, a time and another day", () => {
  const { trip, idea } = withIdea();
  const anytime = moveEntry(trip, idea.id, first);
  const placed = agendaItems(anytime).find((item) => item.title === idea.name)!;
  expect(placed).toMatchObject({ kind: "idea", date: first, time: null });
  const timed = moveEntry(anytime, placed.id, first, "10:00");
  const moved = moveEntry(timed, only(timed).id, second, "15:30");
  expect(only(moved)).toMatchObject({
    title: "Tile museum",
    subcategory: "Museum",
    region: "Belém",
    subRegion: "Riverside",
    location: "Rua da Madre 4",
    date: second,
    time: "15:30",
    endTime: "16:30",
  });
  expect(moved.activities).toEqual([idea]);
  const removed = deleteEntry(moved, only(moved).id);
  expect(visits(removed)).toEqual([]);
  expect(removed.activities).toEqual([idea]);
});

test("a new visit lasts its usual duration or one hour, and later changes leave it alone", () => {
  const usual = withIdea({ suggestedDuration: 45 });
  const visit = moveEntry(usual.trip, usual.idea.id, first, "10:00");
  expect(only(visit).endTime).toBe("10:45");
  const plain = withIdea();
  expect(only(moveEntry(plain.trip, plain.idea.id, first, "10:00")).endTime).toBe("11:00");
  const longer = structuredClone(visit);
  longer.activities[0].suggestedDuration = 90;
  expect(only(longer).endTime).toBe("10:45");
  expect(only(moveEntry(longer, only(longer).id, second, "12:00")).endTime).toBe("12:45");
});

test("a reusable activity makes a new visit every time", () => {
  const trip = lisbon("Breaks");
  const pause = reusableActivities(trip)[0];
  const twice = moveEntry(moveEntry(trip, pause.id, first, "10:00"), pause.id, first, "15:00");
  expect(visits(twice).map((v) => [v.time, v.endTime])).toEqual([
    ["10:00", "10:30"],
    ["15:00", "15:30"],
  ]);
  expect(twice.activities).toHaveLength(1);
});

test("moving a visit keeps its length and never moves what comes after", () => {
  let trip = plan(lisbon("Lengths"), "Castle", first, "09:00", { endTime: "11:15" });
  trip = plan(trip, "Lunch", first, "12:00");
  const [castle, lunch] = visits(trip);
  const moved = moveEntry(trip, castle.id, first, "11:30");
  expect(visits(moved).find((v) => v.id === castle.id)).toMatchObject({ time: "11:30", endTime: "13:45" });
  expect(moved.visits.find((v) => v.id === lunch.id)).toEqual(trip.visits.find((v) => v.id === lunch.id));
});

test("a visit after midnight belongs to the evening before", () => {
  const late = plan(lisbon("Late"), "Fado", first, "24:30", { endTime: "25:30" });
  expect(only(late)).toMatchObject({ date: first, time: "24:30", endTime: "25:30" });
  expect(late.visits[0].time.start.instant).toBe("2027-05-05T23:30:00Z");
  const moved = moveEntry(late, only(late).id, second, "25:00");
  expect(only(moved)).toMatchObject({ date: second, time: "25:00", endTime: "26:00" });
});

test("an outing carries its visits, and deleting it keeps them", () => {
  const walk = sampleTrip.visits.find((v) => v.regionBlockId)!;
  const inside = (trip: Trip): [AgendaItem, AgendaItem] => [
    agendaItems(trip).find((item) => item.id === walk.id)!,
    agendaItems(trip).find((item) => item.id === "idea-matcha")!,
  ];
  const moved = moveEntry(sampleTrip, "outing-gion", "2027-04-06", "17:00");
  expect(clockFields(moved.blocks[0].time)).toEqual({ date: "2027-04-06", time: "17:00", endTime: "20:00" });
  expect(inside(moved)).toMatchObject([
    { date: "2027-04-06", time: "17:30", endTime: "19:00", blockId: "outing-gion" },
    { date: "2027-04-06", time: null, blockId: "outing-gion" },
  ]);
  const gone = deleteEntry(moved, "outing-gion");
  expect(gone.blocks).toEqual([]);
  expect(inside(gone)).toMatchObject([
    { date: "2027-04-06", time: "17:30", endTime: "19:00" },
    { date: "2027-04-06", time: null },
  ]);
  expect(gone.activities).toEqual(sampleTrip.activities);
});

test("planning a saved idea under another name leaves the idea alone", () => {
  const { trip, idea } = withIdea();
  const visit = moveEntry(trip, idea.id, first, "10:00");
  const renamed = applyItem(visit, { ...only(visit), title: "Something else", notes: "Bring cash" });
  expect(renamed.activities).toEqual([idea]);
  expect(only(renamed).notes).toBe("Bring cash");
});

test("a new start keeps the end of a visit and of an outing", () => {
  const trip = sampleTrip;
  const coffee = agendaItems(trip).find((item) => item.title === "Morning coffee")!;
  const outing = agendaItems(trip).find((item) => item.kind === "block")!;
  const changed = startEntry(startEntry(trip, coffee.id, "07:15"), outing.id, "14:30");
  const items = agendaItems(changed);
  expect(items.find((item) => item.id === coffee.id)).toMatchObject({ time: "07:15", endTime: "09:00" });
  expect(items.find((item) => item.id === outing.id)).toMatchObject({ time: "14:30", endTime: "18:00" });
});
