import { expect, test } from "vitest";
import { editQuestions } from "../../lib/editQuestions";
import { agendaItems, type IdeaItem, type Trip, validateTrip, type TravelerId } from "../../lib/model";
import { applyItem, deleteTraveler, mergeEdit, moveItem, travelerPlans } from "../../lib/planning";
import { quickItem } from "../../components/visits/quickItems";
import { ownAttendance } from "../../components/visits/offers";
import { anytimeForSome, apart, sleepingApart } from "../trips";
import { idFor, me } from "../ids";

const [maya, sam] = [idFor("Maya"), idFor("Sam")];
const named = (trip: Trip, title: string, person?: TravelerId) =>
  agendaItems(trip, person).find((item) => item.title === title);
const run = (trip: Trip) => named(trip, "Morning run") as IdeaItem;
const kinds = (base: Trip, next: Trip) => editQuestions(base, next).map(({ kind }) => kind);
const trip = anytimeForSome();

test("an Anytime item is only on the itineraries of the people it is for", () => {
  const seenBy = (title: string) => [me, maya, sam].filter((person) => named(trip, title, person));
  expect(seenBy("Morning run")).toEqual([maya, sam]);
  expect(seenBy("Shopping")).toEqual([maya]);
  expect(seenBy("Buy snacks")).toEqual([me, maya, sam]);
  expect(run(trip).attendeeIds).toEqual([maya, sam]);
});

test("a traveler joins and leaves, but the last one stays", () => {
  const joined = ownAttendance(trip, run(trip), me)!;
  expect(joined.joins).toBe(true);
  const together = applyItem(trip, joined.item);
  expect(run(together).attendeeIds).toBeUndefined();
  const left = applyItem(together, ownAttendance(together, run(together), sam)!.item);
  expect(run(left).attendeeIds).toEqual([me, maya]);
  const shopping = named(trip, "Shopping") as IdeaItem;
  expect(ownAttendance(trip, shopping, maya)).toBeUndefined();
  expect(ownAttendance(trip, run(trip), undefined)).toBeUndefined();
});

test("an Anytime item keeps its people on another day, and asks before a time shares it", () => {
  const { id } = run(trip);
  const later = moveItem(trip, id, { date: "2027-04-08" });
  expect(run(later)).toMatchObject({ date: "2027-04-08", attendeeIds: [maya, sam] });
  expect(kinds(trip, later)).toEqual([]);
  const timed = moveItem(trip, id, { date: "2027-04-07", time: "15:00", travelerId: maya });
  expect(editQuestions(trip, timed)[0]).toEqual({ kind: "share", name: "Morning run", booked: false });
  expect(named(timed, "Morning run")).toMatchObject({ attendeeIds: [me, maya, sam] });
  const everyones = named(trip, "Buy snacks")!.id;
  expect(kinds(trip, moveItem(trip, everyones, { date: "2027-04-07", time: "15:00" }))).toEqual([]);
});

test("a possible stop inside a parent activity is for everyone, so it asks first", () => {
  const base = applyItem(trip, { ...quickItem("2027-04-07", "09:00", "Old town"), holds: true });
  const parentId = base.visits.at(-1)!.id;
  const inside = moveItem(base, run(base).id, { date: "2027-04-07", parentId });
  validateTrip(inside);
  expect(run(inside)).toMatchObject({ parentId, attendeeIds: undefined });
  expect(kinds(base, inside)).toEqual(["share"]);
});

test("a plan from separate plans keeps its people in Anytime, and joins the plan it is dropped in", () => {
  const walk = named(apart, "Bamboo grove walk")!;
  const anytime = moveItem(apart, walk.id, { date: walk.date!, share: true });
  const going = (walk as IdeaItem).attendeeIds!;
  expect(named(anytime, "Bamboo grove walk")).toMatchObject({ kind: "idea", attendeeIds: going });
  expect(kinds(apart, anytime)).toEqual([]);
  const back = moveItem(anytime, walk.id, { date: walk.date!, time: walk.time!, travelerId: going[0] });
  expect(named(back, "Bamboo grove walk")).toMatchObject({ kind: "visit", attendeeIds: going });
  expect(kinds(anytime, back)).toEqual([]);
});

test("deleting a traveler deletes what only they had in Anytime", () => {
  expect(travelerPlans(trip, maya).filter(({ label }) => label.endsWith("Anytime"))).toMatchObject([
    { exclusive: false },
    { exclusive: true },
  ]);
  const next = deleteTraveler(trip, maya, true, []);
  validateTrip(next);
  expect(run(next).attendeeIds).toEqual([sam]);
  expect(named(next, "Shopping")).toBeUndefined();
  expect(next.activities.some(({ name }) => name === "Shopping")).toBe(false);
});

test("naming people in Anytime competes with a traveler who is deleted meanwhile", () => {
  const base = { ...anytimeForSome(), stays: [], transport: [] };
  const joined = applyItem(base, ownAttendance(base, run(base), me)!.item);
  expect(() => mergeEdit(base, joined, deleteTraveler(base, maya, true, []))).toThrow(/Someone else/);
});

test("a trip with unknown or repeated people in Anytime is refused", () => {
  for (const travelerIds of [[idFor("nobody")], [maya, maya], []]) {
    const wrong = sleepingApart();
    const base = applyItem(wrong, quickItem("2027-04-07", undefined, "Morning run"));
    base.dayIdeas[0]!.placement = { kind: "day", date: "2027-04-07", travelerIds };
    expect(() => validateTrip(base)).toThrow();
  }
});
