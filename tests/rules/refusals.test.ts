import { expect, test } from "vitest";
import {
  type AgendaItem,
  isCalendarDate,
  makeRange,
  newId,
  newRow,
  type Trip,
  validateTrip,
  validTravelerAccess,
} from "../../lib/model";
import {
  addOption,
  applyItem,
  changeAttendance,
  arrangePlans,
  deleteTraveler,
  editActivities,
  moveEntry,
  moveSeparatePlans,
  planSeparately,
  removePlan,
  saveMode,
  type SeparatePlan,
  startEntry,
} from "../../lib/planning";
import { agendaItems } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { allApart, apart } from "../trips";

const [separatePlans] = apart.separatePlans;
const [original, separate] = separatePlans!.paths;
const inside = apart.visits.find((v) => v.time.start.instant === separatePlans!.time.start.instant)!;
const outside = apart.visits.find((v) => !v.parentId && v.id !== inside.id)!;

function spoiled(trip: Trip, spoil: (trip: Trip) => void) {
  const copy = structuredClone(trip);
  spoil(copy);
  return () => validateTrip(copy);
}

test("separate plans that contradict themselves are refused", () => {
  validateTrip(structuredClone(apart));
  const path = (t: Trip) => t.separatePlans[0]!.paths[1]!;
  expect(spoiled(apart, (t) => (path(t).name = original!.name.toUpperCase()))).toThrow(/distinct name/);
  expect(spoiled(apart, (t) => (path(t).id = t.visits[0]!.id))).toThrow(/distinct name/);
  expect(spoiled(apart, (t) => (t.visits.find((v) => v.id === outside.id)!.pathId = "missing"))).toThrow(
    /within its separate plans/,
  );
  expect(
    spoiled(apart, (t) => {
      const visit = t.visits.find((v) => v.id === inside.id)!;
      visit.holds = true;
      visit.pathId = path(t).id;
    }),
  ).toThrow(/within its separate plans/);
});

test("a choice can't have chosen something that isn't an option", () => {
  const coffee = agendaItems(sampleTrip).find((i) => i.title === "Morning coffee")! as AgendaItem;
  const other = sampleTrip.activities[1]!;
  const trip = applyItem(sampleTrip, addOption(coffee, { id: other.id, title: other.name }));
  const choose = (id: string | null) =>
    spoiled(trip, (t) => {
      const { plan } = t.visits.find((v) => v.id === coffee.id)!;
      if (plan.kind === "choice") plan.primaryActivityId = id;
    });
  expect(choose(null)).not.toThrow();
  expect(choose(other.id)).not.toThrow();
  expect(choose(sampleTrip.activities[2]!.id)).toThrow(/activities and bookings/);
});

test("untimed transport may arrive the day after the trip, but a flight may not", () => {
  const arriving = (arrivalDate: string, type: "Train" | "Flight") =>
    spoiled(sampleTrip, (t) => {
      t.transport.push({
        ...newRow(t),
        legs: [
          {
            id: newId(),
            type,
            route: { from: "Kyoto", to: "Osaka" },
            pending: {
              date: t.endDate,
              arrivalDate,
              departureZone: t.timeZone,
              arrivalZone: t.timeZone,
            },
          },
        ],
      });
    });
  expect(arriving("2027-04-11", "Train")).not.toThrow();
  expect(arriving("2027-04-12", "Train")).toThrow(/arrival falls outside/);
  expect(arriving("2027-04-10", "Flight")).not.toThrow();
  expect(arriving("2027-04-11", "Flight")).toThrow(/landing falls outside/);
});

test("over the date line, a flight may leave the day after the trip when it lands within it", () => {
  const flying = (date: string, arrivalDate: string) =>
    spoiled(sampleTrip, (t) => {
      const pending = { date, arrivalDate, departureZone: "Asia/Tokyo", arrivalZone: "America/Vancouver" };
      const route = { from: "HND", to: "YVR" };
      t.transport.push({ ...newRow(t), legs: [{ id: newId(), type: "Flight", route, pending }] });
    });
  expect(flying("2027-04-11", "2027-04-10")).not.toThrow();
  expect(flying("2027-04-11", "2027-04-11")).toThrow(/departure date within the trip/);
  expect(flying("2027-04-12", "2027-04-10")).toThrow(/departure date within the trip/);
});

test("an account can only be linked to travelers on the trip", () => {
  const access = { linkedIds: ["Maya"], selfId: "Maya", prompt: false };
  expect(validTravelerAccess(apart, access)).toBe(true);
  expect(validTravelerAccess(apart, { ...access, linkedIds: ["Maya", "nobody"] })).toBe(false);
  expect(validTravelerAccess(apart, { ...access, linkedIds: ["Maya", "Maya"] })).toBe(false);
  expect(validTravelerAccess(apart, { ...access, selfId: "local-traveler" })).toBe(false);
});

test("only a real day written in full is a date", () => {
  expect(isCalendarDate("2027-04-05")).toBe(true);
  for (const wrong of ["2027-02-30", "2027-4-5", "2027-04-05T00:00", "", null, 20270405])
    expect(isCalendarDate(wrong), String(wrong)).toBe(false);
});

test("a separate plan needs people who share a plan, and leaves someone in the other", () => {
  const trip = allApart("Maya", "Kai");
  const draft: SeparatePlan = {
    time: trip.separatePlans[0]!.time,
    forId: "local-traveler",
    joining: ["local-traveler"],
    guests: [],
    action: "fresh",
    choices: {},
    keepBookings: true,
  };
  const attempt = (changes: Partial<SeparatePlan>) => () => planSeparately(trip, { ...draft, ...changes });
  expect(attempt({ forId: "nobody", joining: ["nobody"] })).toThrow(/same plan/);
  expect(attempt({ joining: ["Maya"] })).toThrow(/same plan/);
  expect(attempt({ joining: ["local-traveler", "Maya"] })).toThrow(/same plan/);
  expect(attempt({})).toThrow(/at least one traveler/);
});

test("a separate plan started from a visit keeps that visit inside", () => {
  const start = (time: SeparatePlan["time"], fromVisit: string) => () =>
    planSeparately(
      { ...apart, separatePlans: [] },
      {
        time,
        forId: "Maya",
        joining: ["Maya"],
        guests: [],
        action: "fresh",
        choices: {},
        keepBookings: true,
        fromVisit,
      },
    );
  expect(start(separatePlans!.time, inside.id)).not.toThrow();
  expect(start(separatePlans!.time, outside.id)).toThrow(/starting visit/);
  const shorter = makeRange("2027-04-06", "10:30", "11:30", apart.timeZone);
  expect(start(shorter, inside.id)).toThrow(/starting visit/);
});

test("separate plans need two groups with people in them", () => {
  const arrange =
    (...groups: string[][]) =>
    () =>
      arrangePlans(apart, separatePlans!.id, groups, separatePlans!.time);
  expect(arrange(["local-traveler", "Maya"], [])).toThrow(/Leave someone/);
  expect(arrange([], ["local-traveler", "Maya"])).toThrow(/Leave someone/);
  expect(arrange(["Maya"], ["local-traveler"])).not.toThrow();
  expect(() => arrangePlans(apart, "missing", [["Maya"], ["local-traveler"]], separatePlans!.time)).toThrow(
    /no longer available/,
  );
});

test("attendance can only change for visits during separate plans, and not to nobody", () => {
  const attend =
    (visitId: string, ids: string[], separatePlansId = separatePlans!.id) =>
    () =>
      changeAttendance(apart, separatePlansId, visitId, ids);
  expect(attend(inside.id, ["Maya"])).not.toThrow();
  expect(attend(inside.id, [])).toThrow(/Choose attendees/);
  expect(attend(inside.id, ["Maya"], "missing")).toThrow(/Choose attendees/);
  expect(attend("missing", ["Maya"])).toThrow(/Choose attendees/);
  expect(attend(outside.id, ["Maya"])).toThrow(/Choose attendees/);
});

test("only a timed visit can be placed in a separate plan", () => {
  const pathId = separate!.id;
  const date = "2027-04-06";
  const time = "10:00";
  const parent = apart.visits.find((v) => v.holds)!;
  const move = (id: string, to: { time?: string; parentId?: string }) => () =>
    moveEntry(apart, id, { date, pathId, ...to });
  expect(move(inside.id, { time })).not.toThrow();
  expect(move(inside.id, {})).toThrow(/Only timed visits/);
  expect(move(inside.id, { time, parentId: parent.id })).toThrow(/Only timed visits/);
  expect(move(parent.id, { time })).toThrow(/Only timed visits/);
  expect(move(apart.stays[0]!.id, { time })).toThrow(/Only timed visits/);
  expect(move(apart.stays[0]!.primaryActivityId!, { time })).toThrow(/Only timed visits/);
});

test("changing something that is gone, or nothing, says so", () => {
  expect(() => moveSeparatePlans(apart, "missing", "2027-04-06", "10:00")).toThrow(/no longer available/);
  expect(() => startEntry(apart, "missing", "10:00")).toThrow(/no longer available/);
  expect(() => deleteTraveler(apart, "missing", true, [])).toThrow(/no longer on the trip/);
  expect(() => editActivities(apart, [], { category: "food" })).toThrow(/Choose activities/);
});

test("a transport mode can be renamed but keeps its type", () => {
  const ferry = { ...newRow(sampleTrip), name: "Water bus", type: "Ferry" };
  const trip = saveMode(sampleTrip, ferry);
  expect(saveMode(trip, { ...ferry, name: "Vaporetto" }).modes).toEqual([{ ...ferry, name: "Vaporetto" }]);
  expect(() => saveMode(trip, { ...ferry, type: "Bus" })).toThrow(/change its type/);
  for (const name of [" water BUS ", "Train"])
    expect(() => saveMode(trip, { ...newRow(trip), name })).toThrow(/different mode name/);
});

test("removing the only separate plan ends separate plans", () => {
  expect(removePlan(apart, separatePlans!.id, separate!.id).separatePlans).toEqual([]);
  const three = allApart("Maya", "Kai");
  const [period] = three.separatePlans;
  const left = removePlan(three, period!.id, period!.paths[1]!.id);
  expect(left.separatePlans[0]!.paths).toHaveLength(2);
});
