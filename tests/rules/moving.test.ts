import { expect, test } from "vitest";
import {
  agendaItems,
  asId,
  clockFields,
  type ItemId,
  makeRange,
  timedLegs,
  type Trip,
  type VisitId,
} from "../../lib/model";
import {
  addOption,
  applyItem,
  deleteItem,
  keepQuickItem,
  moveItem,
  planSeparately,
  startItem,
} from "../../lib/planning";
import { quickItem } from "../../components/visits/quickItems";
import { sampleTrip } from "../../lib/sampleTrip";
import { idFor } from "../ids";
import { apart, editableItems, exploreGion, matcha, plan, save } from "../trips";

const named = (trip: Trip, title: string) => agendaItems(trip).find((item) => item.title === title)!;
const visit = (trip: Trip, id: ItemId) => trip.visits.find((v) => v.id === id)!;
const coffee = named(sampleTrip, "Morning coffee").id as VisitId;
const pottery = named(sampleTrip, "Pottery studio visit").id as VisitId;
const day = "2027-04-06";

test("a visit joins a parent activity, and leaves it for the main agenda", () => {
  const joined = moveItem(sampleTrip, coffee, {
    date: "2027-04-05",
    time: "16:00",
    parentId: exploreGion.id,
  });
  expect(visit(joined, coffee).parentId).toBe(exploreGion.id);
  const left = moveItem(joined, coffee, { date: "2027-04-05", time: "09:00" });
  expect(visit(left, coffee)).not.toHaveProperty("parentId");
  expect(() =>
    moveItem(sampleTrip, exploreGion.id, { date: day, time: "10:00", parentId: exploreGion.id }),
  ).toThrow("Move a parent activity to the main agenda.");
});

test("a visit of separate plans joins a parent activity only when it is shared", () => {
  const separatePlans = apart.separatePlans[0];
  const alone = visit(
    apart,
    apart.visits.find((v) => v.time.start.instant === separatePlans.time.start.instant)!.id,
  );
  const own = moveItem(apart, alone.id, { date: day, time: "10:00", pathId: separatePlans.paths[1].id });
  expect(visit(own, alone.id).pathId).toBe(separatePlans.paths[1].id);
  const to = { date: "2027-04-05", time: "16:00", parentId: exploreGion.id };
  expect(() => moveItem(own, alone.id, to)).toThrow(
    "Share this visit with everyone before adding it to a parent activity.",
  );
  const shared = visit(moveItem(own, alone.id, { ...to, share: true }), alone.id);
  expect(shared).toMatchObject({ parentId: exploreGion.id });
  expect(shared.pathId).toBeUndefined();
  const within = { date: day, time: "10:30", share: true };
  expect(visit(moveItem(own, alone.id, { ...within, time: "10:00" }), alone.id).pathId).toBeDefined();
});

test("transport moves only on the main agenda, and its ticket keeps the old time", () => {
  const train = structuredClone(sampleTrip);
  const [leg] = timedLegs(train);
  leg.booking = { reference: "TR1" };
  for (const to of [{ date: day }, { date: day, time: "07:00", parentId: exploreGion.id }])
    expect(() => moveItem(train, leg.id, to)).toThrow("Move transport to the main agenda.");
  const [moved] = timedLegs(moveItem(train, leg.id, { date: day, time: "07:00" }));
  expect(clockFields(moved.time)).toEqual({ date: day, time: "07:00", endTime: "08:00" });
  expect(moved.booking!.ticketTime).toEqual(leg.time);
});

test("a moved booking keeps the time and the dates it was made for", () => {
  const before = visit(sampleTrip, pottery);
  const moved = visit(moveItem(sampleTrip, pottery, { date: "2027-04-08", time: "15:00" }), pottery);
  expect(moved.bookings[0].ticketTime).toEqual(before.time);
  const [stay] = sampleTrip.stays;
  const short = { ...sampleTrip, stays: [{ ...stay, checkOut: "2027-04-07" }] };
  const [later] = moveItem(short, stay.id, { date: "2027-04-06" }).stays;
  expect(later).toMatchObject({ checkIn: "2027-04-06", checkOut: "2027-04-08" });
  expect(later.bookings[0].reserved).toEqual({ checkIn: "2027-04-05", checkOut: "2027-04-07" });
});

const twoPeriods = planSeparately(apart, {
  time: makeRange("2027-04-09", "13:00", "15:00", apart.timeZone),
  forId: idFor("Maya"),
  joining: [idFor("Maya")],
  guests: [],
  action: "fresh",
  choices: {},
  keepBookings: true,
});

test("a new visit in separate plans ends with them, and keeps an hour where there is room", () => {
  const trip = save(twoPeriods, "food", "Ramen");
  const ramen = trip.activities.at(-1)!.id;
  const [early, late] = trip.separatePlans;
  const end = (date: string, time: string, pathId?: (typeof early)["id"]) => {
    const next = moveItem(trip, ramen, { date, time, pathId: pathId && asId(pathId) });
    return named(next, "Ramen").endTime;
  };
  expect(end(day, "11:00", asId(early.paths[1].id))).toBe("11:30");
  expect(end(day, "10:15", asId(early.paths[1].id))).toBe("11:15");
  expect(end("2027-04-09", "14:30", asId(late.paths[1].id))).toBe("15:00");
  expect(end(day, "11:00")).toBe("12:00");
  const usual = structuredClone(trip);
  usual.activities.at(-1)!.suggestedDuration = 20;
  const short = moveItem(usual, ramen, { date: day, time: "11:00", pathId: early.paths[1].id });
  expect(named(short, "Ramen").endTime).toBe("11:20");
});

test("a visit with something to lose moves to Anytime only in its own form", () => {
  const refused =
    "Use the visit editor to change the placement of a booked visit or a visit with notes or options.";
  const noted = structuredClone(sampleTrip);
  visit(noted, coffee).notes = "Window seat";
  const choice = applyItem(
    sampleTrip,
    addOption(
      editableItems(sampleTrip).find((item) => item.id === coffee)!,
      {
        id: idFor("tea"),
        title: "Tea",
      },
    ),
  );
  for (const [trip, id] of [
    [sampleTrip, pottery],
    [noted, coffee],
    [choice, coffee],
  ] as const)
    expect(() => moveItem(trip, id, { date: day })).toThrow(refused);
  expect(moveItem(sampleTrip, coffee, { date: day }).visits.some((v) => v.id === coffee)).toBe(false);
  expect(() => moveItem(sampleTrip, idFor("gone"), { date: day })).toThrow(
    "This activity is no longer available.",
  );
});

test("a new start of a parent activity leaves what is inside where it is, and its ticket too", () => {
  const trip = structuredClone(sampleTrip);
  const gion = visit(trip, exploreGion.id);
  const { plan } = gion;
  if (plan.kind !== "activity") throw Error();
  gion.bookings = [{ activityId: plan.activityId }];
  const inside = trip.visits.find((v) => v.parentId === gion.id)!;
  const earlier = startItem(trip, gion.id, "14:00");
  expect(clockFields(visit(earlier, gion.id).time)).toMatchObject({ time: "14:00", endTime: "18:00" });
  expect(visit(earlier, gion.id).bookings[0].ticketTime).toEqual(gion.time);
  expect(visit(earlier, inside.id).time).toEqual(inside.time);
  expect(clockFields(visit(startItem(trip, coffee, "07:30"), coffee).time)).toMatchObject({
    time: "07:30",
    endTime: "09:00",
  });
  expect(() => startItem(trip, timedLegs(trip)[0].id, "07:00")).toThrow(
    "Change the times of transport in its own details.",
  );
  expect(() => startItem(trip, matcha.id, "07:00")).toThrow("This plan is no longer available.");
});

test("keeping a quick item keeps only that one", () => {
  const two = applyItem(
    applyItem(sampleTrip, quickItem(day, "20:00", "Break")),
    quickItem(day, "21:00", "Call"),
  );
  const [first, second] = two.activities.slice(-2);
  const kept = keepQuickItem(two, second.id);
  expect(kept.activities.slice(-2).map((a) => a.itineraryOnly)).toEqual([true, undefined]);
  expect(kept.activities.find((a) => a.id === first.id)).toEqual(first);
});

test("a saved activity can be deleted once no plan uses it", () => {
  const refused = "Remove its planned visits and suggestions before deleting this activity.";
  const trip = save(sampleTrip, "food", "Ramen", "Sushi");
  const [ramen, sushi] = trip.activities.slice(-2);
  const options = applyItem(
    trip,
    addOption(
      editableItems(trip).find((item) => item.id === coffee)!,
      { id: sushi.id, title: "Sushi" },
    ),
  );
  const coffeePlan = visit(sampleTrip, coffee).plan;
  const used = [
    matcha.activityId,
    sampleTrip.dayIdeas[0].activityId,
    sampleTrip.stays[0].options[0].activityId,
    sushi.id,
    coffeePlan.kind === "activity" ? coffeePlan.activityId : undefined,
  ];
  for (const id of used) expect(() => deleteItem(options, id!)).toThrow(refused);
  const left = deleteItem(options, ramen.id);
  expect(left.activities).toEqual(options.activities.filter((a) => a.id !== ramen.id));
  expect(deleteItem(trip, sushi.id).activities).toContainEqual(ramen);
});

test("what was Anytime inside a deleted parent activity keeps its day", () => {
  const trip = moveItem(sampleTrip, exploreGion.id, { date: "2027-04-08", time: "17:00" });
  const left = deleteItem(trip, exploreGion.id).dayIdeas.find((idea) => idea.id === matcha.id)!;
  expect(left.placement).toMatchObject({ kind: "day", date: "2027-04-08" });
  const alone = deleteItem(plan(sampleTrip, "Extra", day, "20:00"), coffee);
  expect(alone.dayIdeas).toEqual(sampleTrip.dayIdeas);
});
