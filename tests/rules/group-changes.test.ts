import { expect, test } from "vitest";
import { clockFields, type Trip, validateTrip } from "../../lib/model";
import { changeSelection, editActivities, updateTripDetails } from "../../lib/planning";
import { everyDetail } from "../everyDetail";
import { idFor } from "../ids";
import { lisbon, plan } from "../trips";

const visit = (trip: Trip, id: string) => trip.visits.find((v) => v.id === idFor(id))!;
const wrong = "Choose Move to day for stays and untimed ideas, or select only timed plans.";

test("activities edited together change type, and drop a kind that the new type doesn’t have", () => {
  const trip = everyDetail();
  const edited = editActivities(trip, [idFor("a1")], { category: "food" });
  const [a] = edited.activities.filter((row) => row.id === idFor("a1"));
  expect(a).toMatchObject({ kind: "food", region: "Kansai", subRegion: "Kyoto", suggestedDuration: 90 });
  expect(a.subcategory).toBeUndefined();
  const same = editActivities(trip, [idFor("a1")], { category: "activity" });
  expect(same.activities.find((row) => row.id === idFor("a1"))!.subcategory).toBe("Museum");
  const detailed = editActivities(trip, [idFor("a2")], { region: "Kansai", subRegion: " Nara " });
  expect(detailed.activities.find((row) => row.id === idFor("a2"))).toMatchObject({
    region: "Kansai",
    subRegion: "Nara",
  });
  expect(detailed.activities.find((row) => row.id === idFor("a1"))).toEqual(
    trip.activities.find((row) => row.id === idFor("a1")),
  );
});

test("activities can’t be edited together with a stay, a quick item, a deleted one or an impossible length", () => {
  const trip = everyDetail();
  const edit = (id: string, duration?: number) => () => editActivities(trip, [idFor(id)], { duration });
  expect(edit("h1")).toThrow("Choose saved activities or meals.");
  expect(edit("a3")).toThrow("Choose saved activities or meals.");
  expect(edit("gone")).toThrow();
  expect(edit("a1", 0)).toThrow(/^Use /);
  expect(edit("a1", 1.5)).toThrow(/^Use /);
  expect(edit("a1", 100_000)).toThrow(/^Use /);
  expect(edit("a1", 1)).not.toThrow();
});

test("plans without an hour can’t shift by minutes, and a move needs another day of the trip", () => {
  const trip = everyDetail();
  const shift =
    (minutes: number, ...ids: string[]) =>
    () =>
      changeSelection(trip, ids.map(idFor), { kind: "shift", minutes });
  expect(shift(30, "st1")).toThrow(wrong);
  expect(shift(30, "i1")).toThrow(wrong);
  expect(shift(30, "i2")).toThrow(wrong);
  expect(shift(0, "v2")).toThrow("Choose how many whole minutes to shift.");
  expect(shift(1.5, "v2")).toThrow("Choose how many whole minutes to shift.");
  const move = (date: string) => () => changeSelection(trip, [idFor("i1")], { kind: "move", date });
  for (const date of ["", "2027-03-31", "2027-04-13"])
    expect(move(date)).toThrow("Choose a day within the trip.");
  expect(move("2027-04-03")).toThrow("Choose a different day.");
  expect(move("2027-04-12")).not.toThrow();
  expect(() => changeSelection(trip, [], { kind: "remove" })).toThrow();
  expect(() => changeSelection(trip, [idFor("v2"), idFor("gone")], { kind: "remove" })).toThrow();
});

test("a parent activity moves with what it holds, and its possible stops don’t leave without it", () => {
  const trip = everyDetail();
  const moved = changeSelection(trip, [idFor("v1")], { kind: "move", date: "2027-04-03" });
  expect(clockFields(visit(moved, "v1").time).date).toBe("2027-04-03");
  expect(clockFields(visit(moved, "v2").time).date).toBe("2027-04-03");
  expect(moved.dayIdeas.find((i) => i.id === idFor("i2"))!.placement).toEqual({
    kind: "parent",
    parentId: idFor("v1"),
  });
  const alone = (date: string) => () => changeSelection(trip, [idFor("i2")], { kind: "move", date });
  expect(alone("2027-04-04")).toThrow(
    "Select the parent activity to move its possible stops to another day.",
  );
  const late = () => changeSelection(trip, [idFor("v2")], { kind: "shift", minutes: 600 });
  expect(late).toThrow("Keep this visit inside its parent activity or select the whole parent activity.");
  const shifted = changeSelection(trip, [idFor("v1")], { kind: "shift", minutes: 30 });
  expect(clockFields(visit(shifted, "v1").time).time).toBe("09:30");
  expect(clockFields(visit(shifted, "v2").time).time).toBe("10:30");
});

test("plans of several days keep their distance when they move together", () => {
  const trip = everyDetail();
  const ids = ["st2", "i1", "v2", "l3"].map(idFor);
  const moved = changeSelection(trip, ["st2", "i1"].map(idFor), { kind: "move", date: "2027-04-04" });
  expect(moved.stays.find((s) => s.id === idFor("st2"))).toMatchObject({
    checkIn: "2027-04-06",
    checkOut: "2027-04-07",
  });
  expect(moved.dayIdeas.find((i) => i.id === idFor("i1"))!.placement).toMatchObject({ date: "2027-04-04" });
  const removed = changeSelection(trip, ids, { kind: "remove" });
  expect(removed.stays.map((s) => s.id)).toEqual([idFor("st1")]);
  expect(removed.dayIdeas.map((i) => i.id)).toEqual([idFor("i2")]);
  expect(removed.transport.map((j) => j.id)).toEqual([idFor("j2")]);
  expect(removed.visits.some((v) => v.id === idFor("v2"))).toBe(false);
  expect(removed.activities.some((a) => a.id === idFor("a3"))).toBe(false);
});

test("copied plans hang together and start without bookings", () => {
  const trip = everyDetail();
  const copied = changeSelection(trip, [idFor("v1")], { kind: "duplicate", date: "2027-04-07" });
  const added = copied.visits.filter((v) => !trip.visits.some((old) => old.id === v.id));
  const parent = added.find((v) => v.holds)!;
  expect(added).toHaveLength(2);
  expect(parent.bookings).toEqual([]);
  expect(added.find((v) => v !== parent)!.parentId).toBe(parent.id);
  const ideas = copied.dayIdeas.filter((i) => !trip.dayIdeas.some((old) => old.id === i.id));
  expect(ideas.map((i) => i.placement)).toEqual([{ kind: "parent", parentId: parent.id }]);
  const inside = changeSelection(trip, [idFor("v2")], { kind: "duplicate", date: "2027-04-02" });
  expect(inside.visits.filter((v) => v.parentId === idFor("v1"))).toHaveLength(2);
});

test("a trip with another main time zone keeps its hours and settles transport without a known zone", () => {
  const trip = everyDetail();
  trip.transport = trip.transport.filter((j) => j.id === idFor("j2"));
  const [timed, untimed] = trip.transport[0].legs;
  trip.transport[0].legs = [untimed];
  const { title, destination, startDate, endDate } = trip;
  const details = { title, destination, startDate, endDate, timeZone: "Asia/Seoul" };
  const pending = updateTripDetails(trip, details);
  expect(pending.transport[0].legs[0].pending).toMatchObject({
    departureZone: "Asia/Seoul",
    arrivalZone: "Asia/Seoul",
  });
  expect(visit(pending, "v2").time.start).toEqual({ instant: "2027-04-02T01:00:00Z", zone: "Asia/Seoul" });
  const earlier = { ...details, timeZone: "Asia/Bangkok" };
  trip.transport[0].legs = [{ ...timed, zoneAssumed: true }];
  const moved = updateTripDetails(trip, earlier);
  const [leg] = moved.transport[0].legs;
  expect(leg.time!.start).toEqual({ instant: "2027-04-08T02:00:00Z", zone: "Asia/Bangkok" });
  expect(leg.booking!.ticketTime!.start).toEqual({ instant: "2027-04-08T02:00:00Z", zone: "Asia/Bangkok" });
  expect(clockFields(visit(moved, "v2").time).time).toBe("10:00");
  const renamed = updateTripDetails(trip, { ...details, title: "New", timeZone: trip.timeZone });
  expect(renamed).toEqual({ ...trip, title: "New" });
});

test("transport without a known zone follows the leg before it, or else the next known one", () => {
  const trip = everyDetail();
  const [timed, untimed] = trip.transport.find((j) => j.id === idFor("j2"))!.legs;
  const seoul = (day: string) => ({
    start: { instant: `2027-04-${day}T00:00:00Z`, zone: "Asia/Seoul" },
    end: { instant: `2027-04-${day}T02:00:00Z`, zone: "Asia/Seoul" },
  });
  const settled = (legs: Trip["transport"][number]["legs"]) => {
    const base = { ...trip, transport: [{ ...trip.transport[0], legs }] };
    const { title, destination, startDate, endDate } = trip;
    const next = updateTripDetails(base, {
      title,
      destination,
      startDate,
      endDate,
      timeZone: "Asia/Bangkok",
    });
    return next.transport[0].legs.find((l) => l.id === untimed.id)!.pending!.departureZone;
  };
  const known = (day: string) => ({
    ...timed,
    id: idFor("known" + day),
    time: seoul(day),
    pending: undefined,
    booking: undefined,
  });
  expect(settled([known("07"), untimed])).toBe("Asia/Seoul");
  expect(settled([untimed, known("10")])).toBe("Asia/Seoul");
  expect(settled([untimed])).toBe("Asia/Bangkok");
  const pending = { ...untimed.pending!, arrivalDate: untimed.pending!.date };
  const between = { ...untimed, id: idFor("between"), time: undefined, pending };
  expect(settled([between, untimed, known("10")])).toBe("Asia/Seoul");
});

test("plans after midnight that shift to an earlier hour keep their evening only while they need it", () => {
  const trip = plan(lisbon("Night"), "Bar", "2027-05-05", "25:00", { endTime: "26:00" });
  const shift = (minutes: number) =>
    changeSelection(trip, [trip.visits[0].id], { kind: "shift", minutes }).visits[0].time;
  expect(trip.visits[0].time.displayDay).toBe("2027-05-05");
  expect(clockFields(shift(30))).toMatchObject({ date: "2027-05-05", time: "25:30" });
  expect(shift(-120).displayDay).toBeUndefined();
  expect(clockFields(shift(-120))).toMatchObject({ date: "2027-05-05", time: "23:00" });
  validateTrip(trip);
});
