import { expect, test } from "vitest";
import { inZone, makeRange, type Mode, newId, newRow, timedLegs, type Trip } from "../../lib/model";
import { deleteMode, type LegPlan, saveMode, saveTransport } from "../../lib/planning";
import { lisbon } from "../trips";

const trip = lisbon("Transport");
const day = trip.startDate;
const zone = trip.timeZone;
const at = (start: string, end: string) => makeRange(day, start, end, zone);
const leg = (more: Partial<LegPlan> = {}): LegPlan => ({
  id: newId(),
  mode: { name: "Train", type: "Train" },
  route: { from: "Lisboa", to: "Porto" },
  date: day,
  arrivalDate: day,
  departureZone: zone,
  arrivalZone: zone,
  time: at("10:00", "13:00"),
  booked: false,
  ...more,
});
const add = (t: Trip, ...plans: LegPlan[]) => saveTransport(t, undefined, plans);
const change = (t: Trip, plan: LegPlan, more: Partial<LegPlan>) =>
  saveTransport(t, t.transport[0], [{ ...plan, ...more }]);
const tram: Mode = { id: newId(), name: "Tram 28", type: "Other" };

test("an own kind of transport is saved with the first leg that uses it, once", () => {
  const first = add(trip, leg({ mode: tram }));
  expect(first.modes).toMatchObject([{ id: tram.id, name: "Tram 28", type: "Other" }]);
  const funicular = { ...tram, id: newId(), name: "Funicular" };
  const both = add(
    first,
    leg({ mode: tram, time: at("14:00", "15:00") }),
    leg({ mode: funicular, time: at("16:00", "17:00") }),
  );
  expect(both.modes.map((m) => m.name)).toEqual(["Tram 28", "Funicular"]);
  expect(both.transport.map((j) => j.legs.length)).toEqual([1, 2]);
  expect(() => add(trip, leg({ mode: { name: "Sled", type: "Sled" } as unknown as Mode }))).toThrow(
    "Choose a transport mode.",
  );
});

test("an own kind of transport needs a name, and changes only itself", () => {
  const row = { ...newRow(trip), type: "Other" as const };
  expect(() => saveMode(trip, { ...row, name: "  " })).toThrow("Enter a name for this mode.");
  expect(() => saveMode(trip, { ...row, name: "Tram", notes: "\0" })).toThrow();
  const one = saveMode(trip, { ...row, name: " Tram " });
  const two = saveMode(one, { ...row, ...newRow(trip), name: "Lift" });
  expect(two.modes.map((m) => m.name)).toEqual(["Tram", "Lift"]);
  const changed = saveMode(two, { ...two.modes[1], name: "Elevador", notes: "Steep" });
  expect(changed.modes.map((m) => [m.name, m.notes])).toEqual([
    ["Tram", undefined],
    ["Elevador", "Steep"],
  ]);
});

test("an own kind of transport can be deleted only while nothing uses it", () => {
  const lift = { ...newRow(trip), name: "Lift", type: "Other" as const };
  const used = saveMode(add(trip, leg(), leg({ mode: tram, time: at("14:00", "15:00") })), lift);
  expect(() => deleteMode(used, tram.id!)).toThrow(
    "Choose another mode for its transport before deleting this one.",
  );
  const left = deleteMode(used, lift.id);
  expect(left.modes.map((m) => m.name)).toEqual(["Tram 28"]);
  expect(left.transport).toEqual(used.transport);
});

test("a booking keeps the time and route of its ticket when the plan changes", () => {
  const plan = leg({ booked: true, reference: " AB12 " });
  const booked = add(trip, plan);
  const saved = (t: Trip) => timedLegs(t)[0];
  expect(saved(booked)).toMatchObject({
    booking: { reference: "AB12", ticketTime: plan.time },
    reservedRoute: plan.route,
  });
  const later = change(booked, plan, { time: at("15:00", "18:00"), route: { from: "Lisboa", to: "Braga" } });
  expect(saved(later)).toMatchObject({
    time: at("15:00", "18:00"),
    route: { to: "Braga" },
    booking: { ticketTime: plan.time },
    reservedRoute: { to: "Porto" },
  });
  expect(saved(change(later, plan, { booked: false }))).not.toHaveProperty("booking");
});

test("a booking without a ticket time takes the time it had once the plan moves", () => {
  const plan = leg({ booked: true });
  const old = structuredClone(add(trip, plan));
  delete old.transport[0].legs[0].booking!.ticketTime;
  delete old.transport[0].legs[0].reservedRoute;
  const same = timedLegs(change(old, plan, { route: { from: "Lisboa", to: "Braga" } }))[0];
  expect(same.booking!.ticketTime).toBeUndefined();
  expect(same.reservedRoute).toEqual(plan.route);
  const moved = timedLegs(change(old, plan, { time: at("15:00", "18:00") }))[0];
  expect(moved.booking!.ticketTime).toEqual(plan.time);
});

test("a booking added to transport without a time takes the new time", () => {
  const { time, ...plan } = leg();
  const pending = add(trip, plan);
  const booked = change(pending, plan, { booked: true });
  expect(booked.transport[0].legs[0].booking).toEqual({});
  const timed = timedLegs(change(booked, plan, { booked: true, time }))[0];
  expect(timed.booking!.ticketTime).toEqual(time);
  expect(timed.reservedRoute).toEqual(plan.route);
});

test("booking a saved leg keeps the route that is entered with it", () => {
  const plan = leg();
  const booked = change(add(trip, plan), plan, { booked: true, route: { from: "Lisboa", to: "Braga" } });
  expect(timedLegs(booked)[0].reservedRoute).toEqual({ from: "Lisboa", to: "Braga" });
});

test("the same moment in another zone counts as a change, and spaces around words don’t", () => {
  const plan = leg({ service: " IC 523 ", seat: " 12A ", notes: " Window " });
  const saved = add(trip, { ...plan, route: { from: " Lisboa ", to: " Porto " } });
  expect(timedLegs(saved)[0]).toMatchObject({
    route: { from: "Lisboa", to: "Porto" },
    service: "IC 523",
    seat: "12A",
    notes: "Window",
  });
  const madrid = inZone(plan.time!, "Europe/Madrid");
  const instants = { start: { ...plan.time!.start }, end: { ...plan.time!.end, zone: "Europe/Madrid" } };
  expect(timedLegs(change(saved, plan, { time: madrid }))[0].time).toEqual(madrid);
  expect(timedLegs(change(saved, plan, { time: instants }))[0].time.end.zone).toBe("Europe/Madrid");
  const start = { start: { ...plan.time!.start, zone: "Europe/Madrid" }, end: plan.time!.end };
  expect(timedLegs(change(saved, plan, { time: start }))[0].time.start.zone).toBe("Europe/Madrid");
  const late = { ...saved.transport[0].legs[0], time: { ...plan.time!, displayDay: day } };
  const odd = { ...saved, transport: [{ ...saved.transport[0], legs: [late] }] } as Trip;
  expect(timedLegs(change(odd, plan, {}))[0].time.displayDay).toBe(day);
});

test("changed transport keeps its place among the others", () => {
  const [first, second] = [leg(), leg({ time: at("14:00", "15:00") })];
  const both = add(add(trip, first), second);
  const [one, two] = both.transport;
  const changed = saveTransport(both, two, [{ ...second, notes: "Platform 4" }]);
  expect(changed.transport.map((j) => j.id)).toEqual([one.id, two.id]);
  expect(saveTransport(both, one, []).transport.map((j) => j.id)).toEqual([two.id]);
});
