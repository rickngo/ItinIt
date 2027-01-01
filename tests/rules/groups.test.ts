import { expect, test } from "vitest";
import { sampleTrip } from "../../lib/sampleTrip";
import { agendaItems, makeRange, validateTrip, type Trip } from "../../lib/model";
import {
  addTravelers,
  changeSelection,
  editActivities,
  mergeEdit,
  personalEdit,
  reverseEdit,
  planSeparately,
  saveTransport,
  selectionScope,
} from "../../lib/planning";
import { changeReview } from "../../components/selection/changeReview";
import { lisbon, plan, matcha, exploreGion } from "../trips";
import { idFor, me, traveler } from "../ids";
const monday = sampleTrip.startDate;
const [coffee, temple, lunch] = sampleTrip.visits;
const visit = (trip: Trip, id: string) => agendaItems(trip).find((i) => i.id === id)!;
function tripApart() {
  const trip = addTravelers(
    sampleTrip,
    ["Alex", "Emi", "Leo"].map((name, i) => traveler(sampleTrip, name, i ? undefined : me)),
  );
  return planSeparately(trip, {
    time: makeRange(monday, "09:30", "14:30", trip.timeZone),
    forId: me,
    joining: [me],
    guests: [],
    action: "copy",
    choices: { [lunch.id]: "shared" },
    keepBookings: true,
  });
}

test("a parent activity and its selected child travel once, including untimed stops and reservations", () => {
  const t = structuredClone(sampleTrip);
  const v = t.visits.find((v) => v.parentId)!;
  if (v.plan.kind !== "activity") throw Error();
  v.bookings = [{ activityId: v.plan.activityId, reference: "TEST" }];
  const ids = [v.id, exploreGion.id, v.id];
  const next = changeSelection(t, ids, { kind: "shift", minutes: 45 });
  expect(visit(next, v.id)).toMatchObject({ time: "16:15", endTime: "17:45", ticketTime: v.time });
  expect(visit(next, matcha.id).time).toBeNull();
  const copy = changeSelection(t, ids, { kind: "duplicate", date: "2027-04-09" });
  const parent = copy.visits.at(-1)!;
  expect(copy.visits).toHaveLength(t.visits.length + 2);
  expect(parent.holds).toBe(true);
  expect(copy.visits.at(-2)).toMatchObject({ plan: v.plan, parentId: parent.id, bookings: [] });
  expect(copy.dayIdeas.at(-1)?.placement).toEqual({ kind: "parent", parentId: parent.id });
  expect(() => changeSelection(t, [v.id], { kind: "shift", minutes: 90 })).toThrow(/parent activity/);
  const removed = changeSelection(t, ids, { kind: "remove" });
  expect(removed.visits.some((v) => v.holds)).toBe(false);
  expect(removed.dayIdeas.some((i) => i.id === matcha.id)).toBe(false);
  expect(removed.activities).toEqual(t.activities);
  expect(changeReview(t, removed).bookings.join()).toContain("TEST");
});

test("a move to a day without that hour is refused", () => {
  // Outside: Lisbon skips the hour from 1 to 2 on March 28, 2027.
  const dates = { startDate: "2027-03-26", endDate: "2027-03-29", timeZone: "Europe/Lisbon" };
  const trip = plan({ ...lisbon("Clock change"), ...dates }, "Night market", dates.startDate, "01:30");
  const { id } = trip.visits[0]!;
  const move = (date: string) => changeSelection(trip, [id], { kind: "move", date });
  expect(() => move("2027-03-28")).toThrow(/doesn’t exist/);
  expect(visit(move("2027-03-29"), id).time).toBe("01:30");
});

test("moving and copying separate plans covers all paths once, rejects escaping visits, and keeps shared plans when dissolved", () => {
  const t = tripApart();
  const separatePlans = t.separatePlans[0];
  const ids = [separatePlans.id, temple.id, lunch.id];
  expect(selectionScope(t, ids).visits).toHaveLength(3);
  expect(() => changeSelection(t, [temple.id], { kind: "shift", minutes: -60 })).toThrow(
    /within its separate plans/,
  );
  const moved = changeSelection(t, ids, { kind: "shift", minutes: 30 });
  for (const person of t.travelers) {
    const view = agendaItems(moved, person.id);
    expect(view.filter((i) => i.title === "Kiyomizu-dera")).toMatchObject([
      { time: "10:30", endTime: "12:00" },
    ]);
    expect(view.filter((i) => i.id === lunch.id)).toMatchObject([{ time: "13:00" }]);
  }
  const copy = changeSelection(t, ids, { kind: "duplicate", date: "2027-04-09" });
  expect(copy.separatePlans).toHaveLength(2);
  expect(visit(copy, lunch.id).date).toBe(monday);
  expect(copy.visits.slice(0, t.visits.length)).toEqual(t.visits);
  expect(copy.visits).toHaveLength(t.visits.length + 3);
  expect(copy.separatePlans[1].paths.map((p) => p.id)).not.toContain(
    copy.visits.find((v) => v.id === temple.id)!.pathId,
  );
  expect(() => changeSelection(t, [separatePlans.id], { kind: "duplicate", date: monday })).toThrow(
    /overlap other separate plans/,
  );
  const dissolved = changeSelection(t, ids, { kind: "remove" });
  expect(dissolved.separatePlans).toHaveLength(0);
  expect(dissolved.visits).toEqual(t.visits.map((v) => ({ ...v, pathId: undefined })));
  validateTrip(dissolved);
});

test("booked transport and stays preserve original references, protect connections and omit tickets on copies", () => {
  const t = structuredClone(sampleTrip);
  const mode = { name: "Train", type: "Train" };
  const connected = saveTransport(
    t,
    undefined,
    ["07:00", "08:30"].map((time, i) => ({
      id: idFor("train" + i),
      mode,
      route: { from: i ? "Port" : "Station", to: i ? "River" : "Port" },
      date: monday,
      arrivalDate: monday,
      departureZone: t.timeZone,
      arrivalZone: t.timeZone,
      booked: !i,
      reference: "TEST",
      seat: "21",
      time: makeRange(monday, time, null, t.timeZone),
    })),
  );
  expect(() => changeSelection(connected, [idFor("train0")], { kind: "shift", minutes: 60 })).toThrow(
    /River.*previous arrival/,
  );
  const ids = [idFor("train0"), idFor("train1"), t.stays[0].id];
  const moved = changeSelection(connected, ids, { kind: "move", date: "2027-04-06" });
  const ticket = (t: Trip) =>
    agendaItems(t).flatMap((i) => (i.kind === "leg" && i.id === idFor("train0") ? [i.ticketTime] : []));
  expect(ticket(moved)).toEqual(ticket(connected));
  expect(moved.stays[0].bookings[0].reserved?.checkIn).toBe(monday);
  expect(changeReview(connected, moved).bookings).toHaveLength(2);
  expect(changeReview(connected, moved).connections.join()).toContain("30 min");
  const copy = changeSelection(connected, ids, { kind: "duplicate", date: "2027-04-06" });
  expect(copy.transport.at(-1)?.legs).toHaveLength(2);
  expect(JSON.stringify(copy.transport.at(-1))).not.toMatch(/seat|reservedRoute/);
  expect(copy.stays.at(-1)?.bookings).toEqual([]);
  expect(copy.visits.at(-2)?.bookings).toEqual([]);
  const removed = changeSelection(connected, ids, { kind: "remove" });
  expect(removed.transport).toEqual(t.transport);
  expect(removed.stays).toHaveLength(0);
});

test("history rebases only the writer’s intent and rejects stale reviews and new overlaps", () => {
  const ids = [coffee.id, temple.id];
  const next = changeSelection(sampleTrip, ids, { kind: "shift", minutes: 30 });
  const other = editActivities(sampleTrip, [sampleTrip.activities[0].id], { region: "Central" });
  const latest = mergeEdit(sampleTrip, other, sampleTrip);
  const saved = mergeEdit(sampleTrip, next, latest);
  const reversed = reverseEdit(personalEdit(sampleTrip, next)!, saved);
  expect(reversed.activities).toEqual(latest.activities);
  expect(visit(reversed, coffee.id).time).toBe("08:00");
  const concurrent = mergeEdit(
    saved,
    changeSelection(saved, [temple.id], { kind: "shift", minutes: 5 }),
    saved,
  );
  expect(() => reverseEdit(personalEdit(sampleTrip, next)!, concurrent)).toThrow(/Someone else changed/);
  const copied = changeSelection(sampleTrip, ids, { kind: "duplicate", date: "2027-04-10" });
  expect(() => mergeEdit(sampleTrip, copied, saved, ids)).toThrow(/Someone else changed/);
  const conflict = changeSelection(sampleTrip, [lunch.id], { kind: "shift", minutes: -45 });
  expect(() => mergeEdit(sampleTrip, next, mergeEdit(sampleTrip, conflict, sampleTrip))).toThrow(
    /Someone else changed/,
  );
});

test("bulk activity changes clear only explicit fields", () => {
  const t = structuredClone(sampleTrip);
  const ids = t.activities.slice(0, 3).map((a) => a.id);
  const next = editActivities(t, ids, { subRegion: "Central", duration: 90 });
  const cleared = editActivities(next, ids, { duration: null, region: "", subRegion: "", subcategory: "" });
  expect(cleared.visits).toEqual(t.visits);
  for (const a of cleared.activities.slice(0, 3)) {
    expect(a.region).toBeUndefined();
    expect(a.subcategory).toBeUndefined();
    expect(a.suggestedDuration).toBeUndefined();
    expect(a.subRegion).toBeUndefined();
  }
  expect(() => editActivities(t, ids, { duration: 0 })).toThrow(/whole minutes/);
  expect(() => editActivities(t, [...ids, t.stays[0].primaryActivityId!], { duration: 65 })).toThrow(
    /saved activities/,
  );
});

test("activities that change region together keep only the subregions that the new one has", () => {
  const t = structuredClone(sampleTrip);
  const [first, second, third] = t.activities;
  t.activities.find((a) => a.name === "Uji tea houses")!.subRegion = "higashiyama";
  delete third!.region;
  const next = editActivities(t, [first!.id, second!.id, third!.id], { region: "uji" }).activities;
  expect(next.slice(0, 3).map((a) => [a.region, a.subRegion])).toEqual([
    ["Uji", first!.subRegion],
    ["Uji", second!.subRegion],
    ["Uji", third!.subRegion],
  ]);
  const cleared = editActivities(t, [first!.id], { region: "" }).activities[0]!;
  expect(cleared.subRegion).toBeUndefined();
  const moved = editActivities(sampleTrip, [first!.id], { region: "Uji" }).activities[0]!;
  expect(moved.subRegion).toBeUndefined();
});
