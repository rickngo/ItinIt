import { editableItems } from "../trips";
import { expect, test } from "vitest";
import {
  clockFields,
  agendaItems,
  decodeSharedTrip,
  decodeTrip,
  makeRange,
  newRow,
  ticketEndpoint,
  usualModes,
  validateTrip,
  type Trip,
} from "../../lib/model";
import {
  addTravelers,
  applyItem,
  changeAttendance,
  arrangePlans,
  joinPlans,
  moveItem,
  mergeEdit,
  moveSeparatePlans,
  planSeparately,
  removePlan,
  resizeSeparatePlans,
  saveTransport,
  type SeparatePlan,
} from "../../lib/planning";
import { blankItem } from "../../components/ui/items";
import { sampleTrip } from "../../lib/sampleTrip";

const ids = ["local-traveler", "Amy", "Sam", "Lee"];
const trip = addTravelers(
  sampleTrip,
  ids.map((id) => ({ ...newRow(sampleTrip, id), name: id })),
);
const time = (start: string, end: string) => makeRange(trip.startDate, start, end, trip.timeZone);
const plan: SeparatePlan = {
  time: time("10:00", "14:00"),
  forId: ids[0],
  joining: ids.slice(0, 2),
  guests: [],
  action: "fresh",
  choices: {},
  keepBookings: true,
};
const [coffee, temple, lunch] = trip.visits;
const view = (t: Trip, id: string, visit: string) => editableItems(t, id).filter((v) => v.id === visit);

test("linked edits affect every attendee once and preserve explicit guests through membership changes", () => {
  const first = planSeparately(trip, plan);
  const separatePlans = first.separatePlans[0];
  const linked = changeAttendance(first, separatePlans.id, temple.id, ["Sam", "Lee", "Amy"]);
  const item = view(linked, "Amy", temple.id)[0];
  const edited = applyItem(linked, { ...item, time: "10:15", notes: "North door" });
  const joined = arrangePlans(
    edited,
    separatePlans.id,
    [["Sam", "Lee", "Amy"], [ids[0]]],
    separatePlans.time,
  );
  const left = arrangePlans(joined, separatePlans.id, [["Sam", "Lee"], ids.slice(0, 2)], separatePlans.time);
  for (const person of ["Sam", "Lee", "Amy"]) {
    expect(view(left, person, temple.id)).toMatchObject([{ time: "10:15", notes: "North door" }]);
    expect(view(left, person, coffee.id)).toHaveLength(1);
  }
  expect(view(left, ids[0], temple.id)).toHaveLength(0);
  expect(view(left, "Amy", lunch.id)).toHaveLength(0);
  const stale = mergeEdit(linked, joined, linked);
  expect(() => mergeEdit(linked, edited, stale)).toThrow(/Someone else changed/);
  const unrelated = applyItem(linked, { ...view(linked, "Sam", coffee.id)[0], notes: "Meet at the door" });
  const merged = mergeEdit(linked, unrelated, stale);
  expect(view(merged, "Sam", coffee.id)[0].notes).toBe("Meet at the door");
  expect(merged.separatePlans).toEqual(stale.separatePlans);
  const invalid = structuredClone(linked);
  invalid.visits[1].attendance!.include.push("unknown");
  expect(() => validateTrip(invalid)).toThrow(/attending/);
});

test("copy keeps the original reservation and never copies its private details", () => {
  const base = structuredClone(trip);
  base.visits[1].bookings = [
    { activityId: trip.activities[1].id, reference: "private", ticketTime: temple.time },
  ];
  base.visits[1].notes = "Bring tickets";
  const kept = planSeparately(base, { ...plan, action: "copy" });
  expect(kept.visits.filter((v) => v.notes === "Bring tickets")).toHaveLength(1);
  expect(view(kept, ids[0], temple.id)[0].booked).toBe(true);
  const copied = planSeparately(base, { ...plan, action: "copy", keepBookings: false });
  const copies = copied.visits.filter((v) => v.notes === "Bring tickets");
  expect(copies).toHaveLength(2);
  const other = copies.find((v) => v.id !== temple.id)!;
  expect(other.time).toEqual(temple.time);
  expect(other.plan).toEqual(temple.plan);
  expect(other.bookings).toEqual([]);
  expect(JSON.stringify(other)).not.toMatch(/private|ticketTime/);
  expect(view(copied, "Amy", temple.id)).toHaveLength(0);
  expect(view(copied, "Sam", temple.id)[0]).toMatchObject({ bookingReference: "private" });
  const added = addTravelers(copied, [{ ...newRow(copied, "Bea"), name: "Bea" }]);
  expect(view(added, "Bea", temple.id)).toHaveLength(1);
  expect(view(added, "Bea", other.id)).toHaveLength(0);
});

test("crossing visits stay shared unless explicitly reassigned, parent activities remain intact", () => {
  const period = { ...plan, time: time("11:00", "17:00") };
  const shared = planSeparately(trip, period);
  expect(view(shared, ids[0], temple.id)).toMatchObject([{ crossing: true, unusualAttendance: true }]);
  const taken = planSeparately(trip, { ...period, choices: { [temple.id]: "take" } });
  expect(view(taken, ids[0], temple.id)).toHaveLength(1);
  expect(view(taken, "Lee", temple.id)).toHaveLength(0);
  expect(taken.visits[1].time).toEqual(temple.time);
  expect(view(taken, ids[0], trip.visits[3].id)).toHaveLength(1);
  const dissolved = removePlan(taken, taken.separatePlans[0].id, taken.separatePlans[0].paths[1].id);
  expect(dissolved.visits).toEqual(trip.visits);
  expect(dissolved.travelers).toEqual(trip.travelers);
});

test("a new plan takes only its people and their booking, and an emptied one gives its visits to everyone", () => {
  const base = structuredClone(trip);
  base.visits[1].bookings = [{ activityId: trip.activities[1].id, reference: "", ticketTime: temple.time }];
  const first = planSeparately(base, { ...plan, action: "take" });
  const [separatePlans] = first.separatePlans;
  const third = arrangePlans(
    first,
    separatePlans.id,
    [["Sam", "Lee"], [ids[0]], ["Amy"]],
    separatePlans.time,
  );
  expect(third.separatePlans[0].paths.map((p) => p.travelerIds)).toEqual([["Sam", "Lee"], [ids[0]], ["Amy"]]);
  expect(view(third, "Amy", temple.id)).toHaveLength(1);
  expect(view(third, "Amy", lunch.id)).toHaveLength(0);
  const merged = arrangePlans(
    third,
    separatePlans.id,
    [["Sam", "Lee", ids[0]], [], ["Amy"]],
    separatePlans.time,
  );
  expect(merged.separatePlans[0].paths).toHaveLength(2);
  for (const id of ids) expect(view(merged, id, lunch.id)).toHaveLength(1);
  const swapped = arrangePlans(third, separatePlans.id, [[], ids.slice(0, 3), ["Lee"]], separatePlans.time);
  expect(swapped.separatePlans[0].paths.map((p) => p.travelerIds)).toEqual([ids.slice(0, 3), ["Lee"]]);
});

test("separate plans of several days move their linked visit once and preserve each local day", () => {
  const multi = planSeparately(trip, { ...plan, time: time("10:00", "38:00"), action: "shared" });
  const moved = moveSeparatePlans(multi, multi.separatePlans[0].id, "2027-04-07", "10:00");
  validateTrip(moved);
  expect(view(moved, "Amy", temple.id)).toMatchObject([{ date: "2027-04-07", time: "10:00" }]);
  expect(view(moved, "Sam", trip.visits[4].id)).toMatchObject([{ date: "2027-04-08", time: "10:00" }]);
  const roundtrip = decodeTrip(JSON.parse(JSON.stringify(moved)));
  expect(roundtrip.visits).toHaveLength(trip.visits.length);
});

test("separate plans moved across a flight put each visit on the clock of its own day", () => {
  const { visits } = trip;
  const multi = planSeparately(trip, { ...plan, time: time("10:00", "38:00"), action: "shared" });
  const flying = saveTransport(multi, undefined, [
    {
      id: "flight",
      mode: usualModes.find((m) => m.type === "Flight")!,
      route: { from: "KIX", to: "BKK" },
      date: "2027-04-08",
      arrivalDate: "2027-04-08",
      departureZone: trip.timeZone,
      arrivalZone: "Asia/Bangkok",
      time: {
        start: ticketEndpoint("2027-04-08", "02:00", trip.timeZone),
        end: ticketEndpoint("2027-04-08", "06:00", "Asia/Bangkok"),
      },
      booked: false,
    },
  ]);
  const moved = moveSeparatePlans(flying, multi.separatePlans[0].id, "2027-04-07", "10:00");
  expect(moved.visits.find((v) => v.id === visits[4].id)!.time.start.zone).toBe("Asia/Bangkok");
  expect(decodeTrip(moved)).toEqual(moved);
});

test("a view link drops private labels, even when the database sends them", () => {
  const { separatePlans, travelers, visits } = planSeparately(trip, plan);
  const groupOf = (id: string) => visits.filter((v) => v.pathId === id).map((v) => v.id);
  const plans = separatePlans.map((s) => ({ time: s.time, groups: s.paths.map((p) => groupOf(p.id)) }));
  const visible = decodeSharedTrip({ ...sampleTrip, travelers, separatePlans, plans, legs: [] });
  expect(visible.plans[0].groups).toEqual([[temple.id, lunch.id], []]);
  expect(visible.trip.travelers).toEqual([]);
  expect(visible.trip.separatePlans).toEqual([]);
});

test("everyone is in exactly one plan per period", () => {
  const apart = planSeparately(trip, plan);
  const [separatePlans] = apart.separatePlans;
  expect(separatePlans.paths.flatMap((p) => p.travelerIds).sort()).toEqual([...ids].sort());
  const third = planSeparately(apart, { ...plan, forId: "Sam", joining: ["Sam"] });
  expect(third.separatePlans[0].paths.flatMap((p) => p.travelerIds).sort()).toEqual([...ids].sort());
  expect(() => planSeparately(third, { ...plan, forId: "Lee", joining: ["Lee"] })).toThrow(/at least one/);
  const twice = structuredClone(apart);
  twice.separatePlans[0].paths[0].travelerIds.push(ids[0]);
  expect(() => validateTrip(twice)).toThrow(/only one of the separate plans/);
  expect(() => planSeparately(apart, { ...plan, time: time("12:00", "16:00") })).toThrow(/don’t overlap/);
});

test("start fresh, keep shared and take each do what they say", () => {
  const seen = (action: SeparatePlan["action"]) => {
    const next = planSeparately(trip, { ...plan, action });
    return ["Amy", "Lee"].map((person) => view(next, person, temple.id).length);
  };
  expect(seen("fresh")).toEqual([0, 1]);
  expect(seen("shared")).toEqual([1, 1]);
  expect(seen("take")).toEqual([1, 0]);
});

test("a visit after midnight stays with its evening when what it belongs to moves to an earlier hour", () => {
  const late = "2027-04-05";
  const evening = planSeparately(trip, { ...plan, time: time("22:00", "26:00") });
  const [separatePlans] = evening.separatePlans;
  const bar = { ...blankItem(late, "24:30", "food"), endTime: "25:00", kind: "visit" as const, title: "Bar" };
  const apart = applyItem(evening, { ...bar, pathId: separatePlans.paths[0]!.id });
  const night = applyItem(trip, {
    ...blankItem(late, "22:00", "activity"),
    ...{ kind: "visit", title: "Night out", endTime: "26:00", holds: true },
  });
  const inside = applyItem(night, { ...bar, parentId: night.visits.at(-1)!.id });
  const shown = (t: Trip) => agendaItems(t).find((i) => i.title === "Bar");
  for (const [from, id] of [
    [apart, separatePlans.id],
    [inside, night.visits.at(-1)!.id],
  ] as const) {
    const to = (date: string, time: string) =>
      from === apart ? moveSeparatePlans(from, id, date, time) : moveItem(from, id, { date, time });
    expect(shown(to("2027-04-06", "22:00"))).toMatchObject({ date: "2027-04-06", time: "24:30" });
    expect(shown(to("2027-04-06", "20:00"))).toMatchObject({ date: "2027-04-06", time: "22:30" });
  }
});

test("a visit nobody skips anymore is saved without exceptions, so its plans can still be undone", () => {
  const first = planSeparately(trip, plan);
  const { id, time: when, paths } = first.separatePlans[0];
  const skipping = changeAttendance(first, id, temple.id, ["Lee"]);
  expect(skipping.visits.find((v) => v.id === temple.id)!.attendance).toEqual({
    include: [],
    exclude: ["Sam"],
  });
  const joined = joinPlans(skipping, "Sam", { [id]: paths[1]!.id });
  expect(joined.visits.find((v) => v.id === temple.id)).not.toHaveProperty("attendance");
  expect(joined.separatePlans[0].time).toEqual(when);
});

test("changing a period's end keeps its visits inside", () => {
  const apart = planSeparately(trip, plan);
  const longer = resizeSeparatePlans(apart, apart.separatePlans[0].id, "16:00");
  expect(longer.visits).toEqual(apart.visits);
  expect(() => resizeSeparatePlans(apart, apart.separatePlans[0].id, "11:00")).toThrow(
    /within its separate plans/,
  );
});

test("changing a period's start keeps its end and the visits inside", () => {
  const apart = planSeparately(trip, plan);
  const [separatePlans] = apart.separatePlans;
  const earlier = resizeSeparatePlans(apart, separatePlans.id, "08:15", "start");
  expect(clockFields(earlier.separatePlans[0].time).time).toBe("08:15");
  expect(earlier.separatePlans[0].time.end).toEqual(separatePlans.time.end);
  expect(earlier.visits).toEqual(apart.visits);
  expect(() => resizeSeparatePlans(apart, separatePlans.id, "23:00", "start")).toThrow();
});

test("one person can go with others in each period, and what the rest planned stays", () => {
  const first = planSeparately(trip, plan);
  const both = planSeparately(first, { ...plan, time: time("16:00", "18:00") });
  const [morning, evening] = both.separatePlans;
  const going = joinPlans(both, "Sam", { [morning!.id]: morning!.paths[1]!.id });
  const people = going.separatePlans.map((s) => s.paths.map((p) => p.travelerIds));
  expect(people).toEqual([[["Lee"], [...ids.slice(0, 2), "Sam"]], evening!.paths.map((p) => p.travelerIds)]);
  expect(going.visits).toEqual(both.visits);
  expect(joinPlans(both, "Sam", { [morning!.id]: morning!.paths[0]!.id })).toBe(both);
});
