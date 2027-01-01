import { expect, test } from "vitest";
import { asId, makeRange, newRow, type Trip } from "../../lib/model";
import {
  afterOwnEdits,
  applyItem,
  changeNight,
  foreseeEdit,
  keepMine,
  mergeEdit,
  moveItem,
  planSeparately,
  sameTrip,
  sentVersions,
} from "../../lib/planning";
import { quickItem } from "../../components/visits/quickItems";
import { sampleTrip } from "../../lib/sampleTrip";
import { editableItems, apart, lisbon, plan, save, sleepingApart } from "../trips";
import { idFor } from "../ids";

const asks = /Someone else changed/;
const day = "2027-05-06";
const edited = (trip: Trip, change: (next: Trip) => void) => {
  const next = structuredClone(trip);
  change(next);
  return next;
};

const empty = plan(lisbon("Merging"), "Old town", day, "09:00", { endTime: "13:00", holds: true });
const old = empty.visits[0]!;
const base = plan(empty, "Tram ride", day, "10:00", { endTime: "10:30", parentId: old.id });
const tram = base.visits.find((v) => v.parentId)!;
const later = moveItem(base, old.id, { date: day, time: "14:00" });
const withoutOldTown = edited(base, (next) => {
  next.visits = next.visits.filter((v) => v.id !== old.id);
  delete next.visits[0]!.parentId;
});

test("a parent activity doesn't move or go while a friend changes what is inside", () => {
  const noted = mergeEdit(
    base,
    edited(base, (t) => (t.visits.find((v) => v.id === tram.id)!.notes = "Cash")),
    base,
  );
  const added = plan(base, "Viewpoint", day, "11:00", { endTime: "11:30", parentId: old.id });
  for (const theirs of [noted, added])
    for (const mine of [later, withoutOldTown]) expect(() => mergeEdit(base, mine, theirs)).toThrow(asks);
});

test("a parent activity moves while a friend changes something else", () => {
  const theirs = plan(base, "Dinner", day, "20:00", { endTime: "21:00" });
  const both = mergeEdit(base, later, theirs);
  expect(both.visits).toHaveLength(3);
  expect(both.visits.find((v) => v.id === old.id)!.time).toEqual(
    later.visits.find((v) => v.id === old.id)!.time,
  );
  const renamed = edited(base, (next) => (next.visits.find((v) => v.id === old.id)!.notes = "Steep"));
  expect(
    mergeEdit(base, renamed, plan(base, "Viewpoint", day, "11:00", { endTime: "11:30", parentId: old.id }))
      .visits,
  ).toHaveLength(3);
});

test("a parent activity doesn't go while a friend adds a possible stop to it", () => {
  const stop = { ...newRow(base), activityId: base.activities[0]!.id, order: 1, notes: "" };
  const theirs = edited(base, (next) =>
    next.dayIdeas.push({ ...stop, placement: { kind: "parent", parentId: old.id } }),
  );
  expect(() => mergeEdit(base, withoutOldTown, theirs)).toThrow(asks);
  expect(mergeEdit(base, later, theirs).dayIdeas).toHaveLength(1);
});

test("two people who change the same trip detail get the question, and different ones are joined", () => {
  const mine = { ...base, title: "Lisbon in May" };
  expect(() => mergeEdit(base, mine, { ...base, title: "Spring break" })).toThrow(asks);
  const both = mergeEdit(base, mine, { ...base, destination: "Portugal" });
  expect(both).toMatchObject({ title: "Lisbon in May", destination: "Portugal" });
  expect(mergeEdit(base, { ...base, destination: "Porto" }, mine).title).toBe("Lisbon in May");
});

test("keeping one version keeps only the trip details that it changed", () => {
  const mine = { ...base, title: "Lisbon in May" };
  const kept = keepMine(base, mine, { ...base, title: "Spring break", destination: "Portugal" });
  expect(kept).toMatchObject({ title: "Lisbon in May", destination: "Portugal" });
});

test("something that was added already isn't added twice", () => {
  const added = save(base, "activity", "Lantern shop");
  expect(() => mergeEdit(base, added, added)).toThrow(asks);
  const both = mergeEdit(base, added, save(base, "activity", "Bookshop"));
  expect(both.activities.map((a) => a.name)).toEqual(expect.arrayContaining(["Lantern shop", "Bookshop"]));
});

test("a record that changes kind goes on counting its versions", () => {
  const trip = applyItem(base, quickItem(day, undefined, "Ferry"));
  const [idea] = trip.dayIdeas;
  const ferry = editableItems(trip).find((item) => item.id === idea!.id)!;
  const timed = applyItem(trip, { ...ferry, kind: "visit", time: "16:00", endTime: "17:00" });
  const both = mergeEdit(trip, timed, trip);
  const visit = both.visits.find((v) => v.id === asId(idea!.id));
  expect(visit?.revision).toBe(idea!.revision + 1);
});

test("trips with another ID are never combined", () => {
  const other = { ...base, id: idFor("another") };
  expect(() => mergeEdit(other, base, base)).toThrow(asks);
  expect(() => mergeEdit(base, base, other)).toThrow(asks);
  expect(() => mergeEdit(base, other, base)).toThrow(asks);
});

test("records are in the order of the database", () => {
  const names = ["b", "a", "aa", "ab", "B", "a-b"];
  const next = edited(base, (trip) => {
    for (const name of names) trip.activities.push({ ...newRow(trip, idFor(name)), kind: "activity", name });
  });
  const foreseen = foreseeEdit(base, next, base).activities.map((a) => a.id);
  expect(foreseen).toEqual([...foreseen].sort());
  expect(sameTrip(base, structuredClone(base))).toBe(true);
  expect(sameTrip(base, next)).toBe(false);
});

const sentBy = (from: Trip, to: Trip) => new Set(sentVersions({ base: from, next: to }));

test("a second edit follows a title that the same person just changed", () => {
  const first = { ...base, title: "Lisbon in May" };
  const noted = edited(base, (next) => (next.visits[0]!.notes = "Steep"));
  const own = afterOwnEdits({ base, next: noted }, first, sentBy(base, first))!;
  const both = mergeEdit(own.base, own.next, first);
  expect(both.title).toBe("Lisbon in May");
  expect(both.visits[0]!.notes).toBe("Steep");
  expect(sentBy(base, first).size).toBe(1);
});

test("a second edit follows an activity that the same person just added", () => {
  const first = save(base, "activity", "Lantern shop");
  const id = first.activities.at(-1)!.id;
  const sent = sentBy(base, first);
  const named = (trip: Trip) => trip.activities.find((a) => a.id === id)?.name;

  const elsewhere = { ...base, title: "Lisbon in May" };
  const kept = afterOwnEdits({ base, next: elsewhere }, first, sent)!;
  expect(named(mergeEdit(kept.base, kept.next, first))).toBe("Lantern shop");

  const again = edited(first, (next) => (next.activities.at(-1)!.name = "Lantern shops"));
  const changed = afterOwnEdits({ base, next: again }, first, sent)!;
  const both = mergeEdit(changed.base, changed.next, first);
  expect(named(both)).toBe("Lantern shops");
  expect(both.activities.find((a) => a.id === id)!.revision).toBe(2);
});

test("a second edit that removes what the same person just changed removes it", () => {
  const first = mergeEdit(base, later, base);
  const own = afterOwnEdits({ base, next: withoutOldTown }, first, sentBy(base, later))!;
  const both = mergeEdit(own.base, own.next, first);
  expect(both.visits.map((v) => v.id)).toEqual([tram.id]);
});

test("nothing is followed when nothing of the same person is in the way, or when it no longer fits", () => {
  expect(afterOwnEdits({ base, next: later }, base, sentBy(base, later))).toBeUndefined();
  const shorter = { ...base, endDate: day };
  const dinner = plan(base, "Dinner", "2027-05-08", "20:00", { endTime: "21:00" });
  expect(afterOwnEdits({ base, next: dinner }, shorter, sentBy(base, shorter))).toBeUndefined();
});

test("a friend's traveler stays when someone else changes the travelers too", () => {
  const traveler = (trip: Trip, name: string) => ({ ...newRow(trip), name });
  const mine = edited(sampleTrip, (next) => next.travelers.push(traveler(next, "Maya")));
  const theirs = edited(sampleTrip, (next) => next.travelers.push(traveler(next, "Sam")));
  expect(() => mergeEdit(sampleTrip, mine, theirs)).toThrow(asks);
  expect(mergeEdit(sampleTrip, mine, sampleTrip).travelers.at(-1)!.name).toBe("Maya");
  const renamed = edited(apart, (next) => (next.travelers[0]!.name = "Lee"));
  expect(() => mergeEdit(apart, renamed, apart)).toThrow(asks);
});

test("a review is out of date once what it showed changed, and only then", () => {
  const trip = sleepingApart();
  const [first, second] = trip.transport;
  const mine = { ...trip, title: "Kyoto again" };
  const noted = (id: string) =>
    edited(trip, (next) => (next.transport.find((t) => t.id === id)!.legs[0]!.notes = "Platform 4"));
  const reviewing = (reviewed: string[], theirs: Trip) => () => mergeEdit(trip, mine, theirs, reviewed);
  const leg = first!.legs[0]!.id;
  expect(reviewing([leg], noted(first!.id))).toThrow(asks);
  expect(reviewing([leg], noted(second!.id))).not.toThrow();
  expect(reviewing([], noted(first!.id))).not.toThrow();

  const inside = plan(base, "Viewpoint", day, "11:00", { endTime: "11:30", parentId: old.id });
  const titled = { ...base, title: "Lisbon in May" };
  expect(() => mergeEdit(base, titled, inside, [old.id])).toThrow(asks);
  const outside = plan(base, "Dinner", day, "20:00", { endTime: "21:00" });
  expect(() => mergeEdit(base, titled, outside, [old.id])).not.toThrow();
});

test("two people who mark the same night get the question, and keeping one version keeps one mark", () => {
  const night = base.startDate;
  const mine = changeNight(base, night, undefined, "In transit", "Night bus");
  const theirs = changeNight(base, night, undefined, "No stay needed");
  expect(() => mergeEdit(base, mine, theirs)).toThrow(asks);
  expect(keepMine(base, mine, theirs).nightOverrides).toEqual(mine.nightOverrides);
  const nextNight = changeNight(base, "2027-05-06", undefined, "No stay needed");
  expect(keepMine(base, mine, nextNight).nightOverrides).toHaveLength(2);
});

test("two people who plan separately at the same time get the question", () => {
  const separately = () =>
    planSeparately(apart, {
      time: makeRange("2027-04-08", "10:00", "11:00", apart.timeZone),
      forId: idFor("Maya"),
      joining: [idFor("Maya")],
      guests: [],
      action: "fresh",
      choices: {},
      keepBookings: true,
    });
  expect(() => mergeEdit(apart, separately(), separately())).toThrow(asks);
});

test("an edit that breaks a rule by itself says which", () => {
  const wrong = edited(base, (next) => (next.visits[0]!.parentId = next.visits[0]!.id));
  expect(() => mergeEdit(base, wrong, base)).not.toThrow(asks);
  expect(() => mergeEdit(base, wrong, base)).toThrow();
});
