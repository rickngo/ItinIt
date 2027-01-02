import { expect, test } from "vitest";
import {
  agendaItems,
  attendees,
  itineraryNames,
  localEndpoint,
  makeRange,
  newRow,
  validateTrip,
  type Trip,
  type TravelerId,
} from "../../lib/model";
import {
  addTravelers,
  changeAttendance,
  changeNight,
  deleteTraveler,
  mergeEdit,
  personalEdit,
  planSeparately,
  reverseEdit,
  saveTransport,
  travelerPlans,
} from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { coverage } from "../../lib/stays";
import { idFor, me, traveler } from "../ids";

const travelers = [
  traveler(sampleTrip, "You", me),
  ...["Amy", "Kai", "Rin"].map((name) => traveler(sampleTrip, name)),
];
function plans() {
  const base = addTravelers(sampleTrip, travelers);
  const trip = planSeparately(base, {
    time: makeRange(base.startDate, "10:00", "14:00", base.timeZone),
    forId: idFor("Amy"),
    joining: [idFor("Amy")],
    guests: [],
    choices: {},
    action: "take",
    keepBookings: false,
  });
  const [_, temple, lunch] = trip.visits;
  if (temple.plan.kind !== "activity" || lunch.plan.kind !== "activity") throw Error();
  temple.bookings = [{ activityId: temple.plan.activityId, reference: "TEMPLE" }];
  lunch.bookings = [{ activityId: lunch.plan.activityId, reference: "LUNCH" }];
  lunch.attendance = { include: [idFor("Kai")], exclude: [] };
  const stay = trip.stays[0];
  stay.travelerIds = [idFor("Amy"), idFor("Rin")];
  stay.bookings[0].reference = "HOTEL";
  trip.stays.push({
    ...stay,
    ...newRow(trip, idFor("only-amy")),
    travelerIds: [idFor("Amy")],
    bookings: [{ activityId: stay.primaryActivityId!, reference: "ROOM" }],
  });
  const night = changeNight(trip, trip.startDate, idFor("Amy"), "No stay needed", "Personal note");
  const mode = { name: "Train", type: "Train" };
  const common = {
    mode,
    booked: true,
    departureZone: trip.timeZone,
    arrivalZone: trip.timeZone,
    date: trip.startDate,
    arrivalDate: trip.startDate,
  };
  return saveTransport(night, undefined, [
    {
      ...common,
      id: idFor("one"),
      time: makeRange(trip.startDate, "17:00", "18:00", trip.timeZone),
      travelerIds: [idFor("Amy")],
      route: { from: "East", to: "Central" },
      reference: "ONE",
    },
    {
      ...common,
      id: idFor("two"),
      time: makeRange(trip.startDate, "18:30", "19:30", trip.timeZone),
      travelerIds: [idFor("Amy"), idFor("Kai")],
      route: { from: "Central", to: "West" },
      reference: "TWO",
    },
    {
      ...common,
      id: idFor("three"),
      travelerIds: [idFor("Amy")],
      route: { from: "West", to: "North" },
      reference: "THREE",
    },
    {
      ...common,
      id: idFor("four"),
      travelerIds: [idFor("Rin")],
      route: { from: "North", to: "Kyoto" },
      reference: "FOUR",
    },
  ]);
}
const schedule = (t: Trip, id: TravelerId) =>
  agendaItems(t, id)
    .map((r) => r.id)
    .sort();

test("deletion removes only exclusive records and keeps the other travelers’ actual schedules and reservations", () => {
  const t = plans();
  const preview = travelerPlans(t, idFor("Amy"));
  const labels = preview.flatMap((p) => p.bookings).join();
  for (const name of ["LUNCH", "TEMPLE", "ROOM", "HOTEL", "ONE", "TWO", "THREE"])
    expect(labels).toContain(name);
  expect(labels).not.toContain("FOUR");
  expect(() => deleteTraveler(t, idFor("Amy"), false, [])).toThrow(/bookings/);
  expect(() => deleteTraveler(t, idFor("Amy"), true, [idFor("Amy")])).toThrow(/Unlink/);
  const result = deleteTraveler(t, idFor("Amy"), true, []);
  validateTrip(result);
  expect(result.activities).toEqual(t.activities);
  expect(result.nightOverrides).toHaveLength(0);
  expect(result.stays).toHaveLength(1);
  expect(result.stays[0].travelerIds).toEqual([idFor("Rin")]);
  expect(result.stays[0].bookings).toEqual(t.stays[0].bookings);
  expect(result.transport.at(-1)!.legs.map((l) => l.id)).toEqual([idFor("two"), idFor("four")]);
  expect(result.transport.at(-1)!.legs[0].travelerIds).toEqual([idFor("Kai")]);
  expect(result.transport.at(-1)!.legs[0].booking!.reference).toBe("TWO");
  expect(result.visits.some((v) => v.id === t.visits[1].id)).toBe(false);
  const lunch = result.visits.find((v) => v.id === t.visits[2].id)!;
  expect(lunch.bookings).toEqual(t.visits[2].bookings);
  expect(attendees(result, lunch)).toEqual([idFor("Kai")]);
  expect(JSON.stringify(result)).not.toContain("Amy");
  for (const person of result.travelers) {
    expect(schedule(result, person.id)).toEqual(schedule(t, person.id));
    expect(coverage(result, person.id).map((n) => n.status)).toEqual(
      coverage(t, person.id).map((n) => n.status),
    );
  }
  expect(t.travelers).toHaveLength(4);
});

test("ends separate plans if everyone remaining attends, keeps an unaffected path and clears empty transport", () => {
  const t = plans();
  t.visits[2].attendance = { include: [idFor("Kai"), idFor("Rin"), me], exclude: [] };
  const only = t.transport.at(-1)!.legs.splice(2, 1);
  t.transport.push({ ...newRow(t), legs: only });
  const next = deleteTraveler(t, idFor("Amy"), true, []);
  expect(next.separatePlans).toHaveLength(0);
  expect(next.transport).toHaveLength(sampleTrip.transport.length + 1);
  expect(next.visits.find((v) => v.id === t.visits[2].id)?.attendance).toBeUndefined();
  const more = planSeparately(t, {
    time: t.separatePlans[0].time,
    forId: idFor("Rin"),
    joining: [idFor("Rin")],
    guests: [],
    choices: {},
    action: "fresh",
    keepBookings: true,
  });
  const remaining = deleteTraveler(more, idFor("Amy"), true, []);
  expect(remaining.separatePlans[0].paths).toHaveLength(2);
  for (const person of remaining.travelers)
    expect(schedule(remaining, person.id)).toEqual(schedule(more, person.id));
});

test("an excluded attendee does not trigger an unrelated confirmation or change who attends", () => {
  const t = plans();
  const customized = changeAttendance(t, t.separatePlans[0].id, t.visits[1].id, [idFor("Rin"), idFor("Kai")]);
  expect(
    travelerPlans(customized, idFor("Amy"))
      .flatMap((p) => p.bookings)
      .join(),
  ).not.toContain("TEMPLE");
  const result = deleteTraveler(customized, idFor("Amy"), true, []);
  for (const person of result.travelers)
    expect(schedule(result, person.id)).toEqual(schedule(customized, person.id));
});

test("a stale delete, ordinary removal, and personal history cannot recreate a traveler", () => {
  const t = plans();
  const newer = structuredClone(t);
  newer.visits[1].notes = "Changed";
  const gone = deleteTraveler(t, idFor("Amy"), true, []);
  expect(() => mergeEdit(t, gone, t)).toThrow(/Someone else changed/);
  expect(personalEdit(t, gone)).toBeUndefined();
  expect(() => reverseEdit({ before: t, after: gone, label: "Old edit" }, gone)).toThrow(
    /Someone else changed/,
  );
  expect(() => reverseEdit(personalEdit(t, newer)!, gone)).toThrow(/Someone else changed/);
  const edited = { ...t, title: "Latest title" };
  const saved = mergeEdit(t, edited, gone);
  expect(saved.travelers).toEqual(gone.travelers);
  const undo = reverseEdit(personalEdit(t, edited)!, saved);
  expect(undo.travelers).toEqual(gone.travelers);
  expect(undo.title).toBe(t.title);
});

test("undo of separate plans started with guests preserves the roster and Redo cannot restore a deleted participant", () => {
  const t = planSeparately(sampleTrip, {
    time: makeRange(sampleTrip.startDate, "10:00", "14:00", sampleTrip.timeZone),
    forId: idFor("Amy"),
    joining: [idFor("Amy")],
    guests: travelers,
    choices: {},
    action: "fresh",
    keepBookings: true,
  });
  const step = personalEdit(sampleTrip, t)!;
  const undo = reverseEdit(step, t);
  expect(undo.travelers).toEqual(t.travelers);
  expect(undo.separatePlans).toEqual([]);
  const deleted = deleteTraveler(undo, idFor("Amy"), true, []);
  expect(() => reverseEdit({ ...step, before: step.after, after: step.before }, deleted)).toThrow(
    /Someone else changed/,
  );
});

test("people with one name are told apart by an initial, then a number", () => {
  const names = (guests: string[], accounts: [name: string, initial: string][]) => {
    const trip = structuredClone(sampleTrip);
    trip.travelers = [...guests, ...accounts].map((_, i) => traveler(trip, "Saved" + i));
    guests.forEach((name, i) => (trip.travelers[i].name = name));
    const labels = accounts.map(([name, initial], i) => ({
      id: idFor("Saved" + (guests.length + i)),
      name,
      initial,
    }));
    return [...itineraryNames(trip, labels).values()];
  };
  expect(
    names(
      [],
      [
        ["Alex", "M"],
        ["Kai", "P"],
      ],
    ),
  ).toEqual(["Alex", "Kai"]);
  expect(
    names(
      [],
      [
        ["Alex", "M"],
        ["alex", "P"],
      ],
    ),
  ).toEqual(["Alex M.", "alex P."]);
  expect(names(["Alex"], [["Alex", "M"]])).toEqual(["Alex M."]);
  expect(
    names(
      [],
      [
        ["Alex", "M"],
        ["Alex", "M"],
        ["Alex", ""],
      ],
    ),
  ).toEqual(["Alex M.", "Alex M. 2", "Alex"]);
});

test("what everyone left is going to becomes everyone’s, with its time zone", () => {
  const people = ["You", "Amy", "Kai"].map((name) => traveler(sampleTrip, name));
  const [you, amy, kai] = people.map(({ id }) => id);
  const base = addTravelers(sampleTrip, people);
  const zones = { departureZone: base.timeZone, arrivalZone: "Europe/Paris" };
  const date = "2027-04-06";
  const flown = saveTransport(base, undefined, [
    {
      ...zones,
      id: idFor("flight"),
      mode: { name: "Flight", type: "Flight" },
      route: { from: "Kyoto", to: "Paris" },
      booked: false,
      date,
      arrivalDate: date,
      travelerIds: [you, amy],
    },
  ]);
  flown.stays[0].travelerIds = [you, amy];
  flown.dayIdeas.push({
    ...newRow(flown),
    activityId: flown.dayIdeas[0].activityId,
    order: 9,
    placement: { kind: "day", date, travelerIds: [you, amy] },
  });
  const left = deleteTraveler(flown, kai, true, []);
  expect(left.stays[0].travelerIds).toBeUndefined();
  expect(left.dayIdeas.at(-1)!.placement).not.toHaveProperty("travelerIds", expect.anything());
  expect(left.transport.at(-1)!.legs[0].travelerIds).toBeUndefined();
  const later = left.visits.filter((v) => localEndpoint(v.time.start).date > date);
  expect(later.length).toBeGreaterThan(0);
  expect(later.every((v) => v.time.start.zone === "Europe/Paris")).toBe(true);
});
