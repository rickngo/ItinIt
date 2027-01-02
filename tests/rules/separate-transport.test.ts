import { expect, test } from "vitest";
import {
  agendaItems,
  calendarDays,
  instantAt,
  localEndpoint,
  newId,
  timeOverlaps,
  travelClock,
  travelerNames,
  type TravelerId,
  type Trip,
} from "../../lib/model";
import { separatePlansSpans } from "../../components/agenda/separatePlansSpans";
import { type LegPlan, planSeparately, saveTransport } from "../../lib/planning";
import { addTravelers } from "../../lib/planning/travelers";
import { idFor, me, traveler } from "../ids";
import { lisbon, plan } from "../trips";

const [edmonton, vancouver, tokyo] = ["America/Edmonton", "America/Vancouver", "Asia/Tokyo"];
const zones: Record<string, string> = {
  YEG: edmonton,
  YYC: edmonton,
  YVR: vancouver,
  HND: tokyo,
  NRT: tokyo,
  KIX: tokyo,
  Tokyo: tokyo,
  Nikko: tokyo,
};
const names = ["Alex", "Maya", "Sam"];
const maya = idFor("Maya");
const sam = idFor("Sam");
const empty = { ...lisbon("Japan"), timeZone: tokyo };
const trip = addTravelers(empty, [
  traveler(empty, "Alex", me),
  ...names.slice(1).map((name) => traveler(empty, name)),
]);

type Stop = [place: string, day: number, time?: string];
function leg([from, leaves, departs]: Stop, [to, lands, arrives]: Stop, type: "Flight" | "Train" = "Flight") {
  const [departureZone, arrivalZone] = [zones[from]!, zones[to]!];
  const [date, arrivalDate] = ["2027-05-0" + leaves, "2027-05-0" + lands];
  const at = (day: string, time: string, zone: string) => ({ zone, instant: instantAt(day, time, zone) });
  return {
    id: newId(),
    mode: { name: type, type },
    route: { from, to },
    ...{ date, arrivalDate, departureZone, arrivalZone },
    booked: false,
    time:
      departs && arrives
        ? { start: at(date, departs, departureZone), end: at(arrivalDate, arrives, arrivalZone) }
        : undefined,
  } satisfies LegPlan;
}
const add = (t: Trip, person: TravelerId, ...legs: LegPlan[]) =>
  saveTransport(
    t,
    undefined,
    legs.map((one) => ({ addedFor: person, ...one })),
  );
const change = (t: Trip, index: number, ...legs: LegPlan[]) => saveTransport(t, t.transport[index], legs);

const who = (t: Trip) =>
  Object.fromEntries(
    t.transport
      .flatMap(({ legs }) => legs)
      .map(({ route, travelerIds }) => [
        route.from + "–" + route.to,
        travelerIds ? travelerNames(t, travelerIds) : "Everyone",
      ]),
  );
const plans = (t: Trip) =>
  t.separatePlans.map(({ time, paths }) => {
    const [start, end] = [localEndpoint(time.start), localEndpoint(time.end)];
    return {
      from: start.date.slice(-1) + " " + start.time,
      to: end.date.slice(-1) + " " + end.time,
      groups: paths.map(({ travelerIds }) => travelerNames(t, travelerIds)),
    };
  });

const theirs = leg(["YEG", 5, "11:00"], ["HND", 6, "14:30"]);
const mine = leg(["YVR", 5, "12:30"], ["HND", 6, "15:20"]);
const together = add(trip, maya, theirs);
const apart = add(together, me, mine);

test("a flight at the same time as the others’ makes separate plans until everyone has landed", () => {
  expect(who(together)).toEqual({ "YEG–HND": "Everyone" });
  expect(together.separatePlans).toEqual([]);
  expect(who(apart)).toEqual({ "YEG–HND": "Maya, Sam", "YVR–HND": "Alex" });
  expect(plans(apart)).toEqual([{ from: "5 11:00", to: "6 15:20", groups: ["Maya, Sam", "Alex"] }]);
});

test("a flight of your own is on the day it leaves, by your own clock", () => {
  const own = agendaItems(apart, me).find((item) => item.kind === "leg");
  expect([own?.date, own?.time]).toEqual(["2027-05-05", "12:30"]);
});

const shown = (t: Trip, person: TravelerId) => {
  const clock = travelClock(t, person);
  const days = calendarDays(clock, t);
  return days.flatMap(({ day }) =>
    separatePlansSpans(t.separatePlans, day, 1440, { days, cut: 0, clock }).map(({ start, end, ends }) => [
      day.slice(9),
      start / 60,
      end / 60,
      ends.slice(9),
    ]),
  );
};

test("the calendar shows separate plans in the clock of whoever is viewed, until the last landing", () => {
  const lands = 15 + 20 / 60;
  expect(shown(apart, me)).toEqual([
    ["5", 10, 24, "6T15:20"],
    ["6", 0, lands, "6T15:20"],
  ]);
  expect(shown(apart, maya)).toEqual([
    ["5", 11, 24, "6T15:20"],
    ["6", 0, lands, "6T15:20"],
  ]);
});

test("separate plans on a flight home over the date line cover both halves of the day", () => {
  const home = add(
    add(trip, maya, leg(["HND", 7, "17:00"], ["YEG", 7, "12:30"])),
    me,
    leg(["HND", 7, "18:00"], ["YVR", 7, "11:00"]),
  );
  expect(shown(home, me)).toEqual([
    ["7", 17, 24, "7T11:30"],
    ["7@America/Vancouver", 0, 11.5, "7T11:30"],
  ]);
});

test("a third flight joins the same separate plans and makes them longer", () => {
  const three = add(apart, sam, leg(["YYC", 5, "10:00"], ["NRT", 6, "16:00"]));
  expect(plans(three)).toEqual([{ from: "5 10:00", to: "6 16:00", groups: ["Maya", "Alex", "Sam"] }]);
});

test("a second flight into the same city that day is different, and a connection isn’t", () => {
  const later = add(together, me, leg(["YVR", 6, "00:30"], ["NRT", 6, "23:00"]));
  expect(who(later)["YEG–HND"]).toBe("Maya, Sam");
  const onward = add(together, me, leg(["HND", 6, "17:00"], ["KIX", 6, "18:00"]));
  expect(who(onward)).toEqual({ "YEG–HND": "Everyone", "HND–KIX": "Everyone" });
  expect(onward.separatePlans).toEqual([]);
});

test("connecting flights stay with their traveler, in whichever order they are added", () => {
  const first = leg(["YEG", 5, "08:00"], ["YVR", 5, "08:40"]);
  const expected = [{ from: "5 08:00", to: "6 15:20", groups: ["Maya, Sam", "Alex"] }];
  for (const [one, other] of [
    [first, mine],
    [mine, first],
  ] as const) {
    const added = add(add(together, me, one), me, other);
    expect(who(added)).toEqual({ "YEG–HND": "Maya, Sam", "YEG–YVR": "Alex", "YVR–HND": "Alex" });
    expect(plans(added)).toEqual(expected);
  }
  expect(plans(add(together, me, first, mine))).toEqual(expected);
});

test("a first leg that everyone shares stays shared", () => {
  const shared = leg(["YEG", 5, "08:00"], ["YVR", 5, "08:40"]);
  const both = add(trip, maya, shared, leg(["YVR", 5, "11:00"], ["HND", 6, "14:00"]));
  const split = add(both, me, leg(["YVR", 5, "12:00"], ["NRT", 6, "15:00"]));
  expect(who(split)).toEqual({ "YEG–YVR": "Everyone", "YVR–HND": "Maya, Sam", "YVR–NRT": "Alex" });
  expect(plans(split)).toMatchObject([{ from: "5 11:00", to: "6 15:00" }]);
});

test("without times the flights have their own travelers, and times make the separate plans", () => {
  const untimed = leg(["YVR", 5], ["HND", 6]);
  const added = add(together, me, untimed);
  expect(who(added)).toEqual({ "YEG–HND": "Maya, Sam", "YVR–HND": "Alex" });
  expect(added.separatePlans).toEqual([]);
  const timed = change(added, 1, { ...untimed, time: mine.time, travelerIds: [me] } as LegPlan);
  expect(plans(timed)).toEqual(plans(apart));
});

test("separate plans follow a changed flight and go away with it, unless something is planned in them", () => {
  const later = leg(["YVR", 5, "14:00"], ["HND", 6, "17:00"]);
  const own: LegPlan = { ...later, id: mine.id, travelerIds: [me] };
  const changed = change(apart, 1, own);
  expect(plans(changed)).toMatchObject([{ from: "5 11:00", to: "6 17:00" }]);
  expect(changed.separatePlans[0]!.id).toBe(apart.separatePlans[0]!.id);
  expect(change(changed, 1).separatePlans).toEqual([]);
  const { paths } = changed.separatePlans[0]!;
  const coffee = plan(changed, "Coffee", "2027-05-06", "15:00", { pathId: paths[0]!.id });
  expect(change(coffee, 1).separatePlans).toHaveLength(1);
});

test("separate plans that somebody changed or ended stay that way", () => {
  const own: LegPlan = { ...mine, travelerIds: [me], notes: "Window" } as LegPlan;
  const ended = { ...apart, separatePlans: [] };
  expect(change(ended, 1, own).separatePlans).toEqual([]);
  const [made] = apart.separatePlans;
  const shorter = { ...made!, time: { ...made!.time, start: mine.time!.start } };
  const longer = leg(["YVR", 5, "13:00"], ["HND", 6, "18:00"]);
  const changed = change({ ...apart, separatePlans: [shorter] }, 1, { ...longer, id: mine.id });
  expect(changed.separatePlans[0]!.time).toEqual(shorter.time);
});

test("existing separate plans at that time are left alone", () => {
  const time = { start: theirs.time!.end, end: mine.time!.end };
  const planned = planSeparately(together, {
    ...{ time, forId: sam, joining: [sam], guests: [] },
    ...{ action: "fresh", choices: {}, keepBookings: true },
  });
  const added = add(planned, me, mine);
  expect(who(added)).toEqual({ "YEG–HND": "Maya, Sam", "YVR–HND": "Alex" });
  expect(added.separatePlans).toEqual(planned.separatePlans);
});

test("a rental car or a walk never takes anyone off other transport, and a chosen group stays", () => {
  const car = { ...leg(["Tokyo", 6, "09:00"], ["Tokyo", 8, "18:00"]), mode: { name: "Car", type: "Car" } };
  const train = leg(["Tokyo", 7, "09:00"], ["Nikko", 7, "11:00"], "Train");
  const both = add(add(trip, me, car as LegPlan), me, train);
  expect(who(both)).toEqual({ "Tokyo–Tokyo": "Everyone", "Tokyo–Nikko": "Everyone" });
  const chosen = add(together, me, { ...mine, addedFor: undefined });
  expect(who(chosen)).toEqual({ "YEG–HND": "Everyone", "YVR–HND": "Everyone" });
});

test("somebody alone on a flight can still add another one", () => {
  const own = add(trip, me, { ...theirs, travelerIds: [me], addedFor: undefined } as LegPlan);
  const added = add(own, me, mine);
  expect(added.separatePlans).toEqual([]);
  expect(who(added)["YEG–HND"]).toBe("Alex");
  expect(timeOverlaps(theirs.time!, mine.time!)).toBe(true);
});
