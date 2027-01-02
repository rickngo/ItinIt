import { expect, test } from "vitest";
import {
  agendaScale,
  calendarSpans,
  dayGaps,
  daySpans,
  endsLeg,
  type Span,
  transportSpans,
} from "../../components/agenda/agendaLayout";
import { earlierPlans } from "../../components/agenda/days/earlierPlans";
import { placementPreview } from "../../components/agenda/agendaPreview";
import { resolveAgendaSpans } from "../../components/agenda/agendaSpans";
import { separatePlansSpans } from "../../components/agenda/separatePlansSpans";
import { withNewZone, zoneLines } from "../../components/agenda/zoneLines";
import {
  agendaItems,
  calendarDays,
  isTimed,
  makeRange,
  newRow,
  rangeLabel,
  ticketEndpoint,
  timedLegs,
  timeMinutes,
  travelClock,
  type Trip,
} from "../../lib/model";
import { saveTransport } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { again, flight, nightFlightHome, saturday, vancouver } from "../dayTwice";
import { lisbon, plan } from "../trips";
import { idFor } from "../ids";

const day = "2027-05-05";
const minutes = (time: string) => timeMinutes(time);
const spans = (trip: Trip) => agendaItems(trip).filter(isTimed).flatMap(transportSpans);
const scale = agendaScale(60);
const lanes = (list: { lane: number; lanes: number; item: { title: string } }[]) =>
  Object.fromEntries(list.map((s) => [s.item.title, [s.lane, s.lanes]]));

test("overlapping plans stand side by side, and the next one has the full width again", () => {
  let trip = lisbon("Lanes");
  for (const [title, time, endTime] of [
    ["Castle", "09:00", "12:00"],
    ["Coffee", "09:30", "10:30"],
    ["Market", "10:30", "11:30"],
    ["Lunch", "13:00", "14:00"],
  ])
    trip = plan(trip, title, day, time, { endTime });
  const { visible, columns } = scale.layoutDay(day, spans(trip), []);
  expect(lanes(visible)).toEqual({ Castle: [0, 2], Coffee: [1, 2], Market: [1, 2], Lunch: [0, 1] });
  expect(columns).toBe(2);
});

test("a card starts and ends on its time lines", () => {
  const trip = plan(lisbon("Lines"), "Castle", day, "09:15", { endTime: "11:00" });
  const [card] = scale.layoutDay(day, spans(trip), []).visible;
  const { top, height } = scale.placement(card, minutes("08:00"), undefined, 0);
  expect([top, height]).toEqual([75, 105]);
});

test("free time is found around plans, with overlaps counted once", () => {
  let trip = lisbon("Gaps");
  for (const [title, time, endTime] of [
    ["Castle", "09:00", "12:00"],
    ["Coffee", "10:00", "11:00"],
    ["Lunch", "13:00", "14:00"],
  ])
    trip = plan(trip, title, day, time, { endTime });
  const { visible } = scale.layoutDay(day, spans(trip), []);
  const gaps = (periods: { start: number; end: number }[] = []) =>
    dayGaps(visible, minutes("08:00"), minutes("18:00"), periods).map((g) => rangeLabel(g.start, g.end));
  expect(gaps()).toEqual(["8:00–9:00 AM", "12:00–1:00 PM", "2:00–6:00 PM"]);
  expect(gaps([{ start: minutes("15:00"), end: minutes("16:00") }]).slice(2)).toEqual([
    "2:00–3:00 PM",
    "3:00–4:00 PM",
    "4:00–6:00 PM",
  ]);
  expect(dayGaps([], 0, 60)).toHaveLength(1);
});

test("separate plans over two days fill both", () => {
  const trip = lisbon("Two days");
  const separatePlans = {
    ...newRow(trip),
    title: "Apart",
    time: makeRange(day, "20:00", "34:00", trip.timeZone),
    paths: [],
  };
  const calendar = { days: [], cut: 0, clock: travelClock(trip) };
  const on = (date: string) =>
    separatePlansSpans([separatePlans], date, 1440, calendar).map((s) => [s.start, s.end, s.last]);
  expect(on(day)).toEqual([[1200, 1440, false]]);
  expect(on("2027-05-06")).toEqual([[0, 600, true]]);
  expect(on("2027-05-07")).toEqual([]);
});

function flown([date, time, from]: string[], [arrivalDate, until, to]: string[]) {
  const trip = { ...lisbon("Flight"), timeZone: from };
  return saveTransport(trip, undefined, [
    {
      id: idFor("flight"),
      mode: { name: "Flight", type: "Flight" },
      route: { from: "A", to: "B" },
      date,
      arrivalDate,
      departureZone: from,
      arrivalZone: to,
      time: time
        ? { start: ticketEndpoint(date, time, from), end: ticketEndpoint(arrivalDate, until, to) }
        : undefined,
      booked: false,
    },
  ]);
}
const drawn = (from: string[], to: string[]) =>
  spans(flown(from, to)).map((s: Span) => [s.item.date, s.start, s.end, s.legSegment]);

test("overnight transport is drawn on every day it touches", () => {
  const lisbonTime = "Europe/Lisbon";
  expect(drawn([day, "23:00", lisbonTime], ["2027-05-06", "02:00", lisbonTime])).toEqual([
    [day, 1380, 1440, "first"],
    ["2027-05-06", 0, 120, "last"],
  ]);
  expect(drawn([day, "09:00", lisbonTime], [day, "10:00", lisbonTime])).toEqual([[day, 540, 600, "only"]]);
});

test("a flight that lands before it leaves has a card where it leaves and one that ends at the landing", () => {
  const pieces = drawn(["2027-05-06", "00:30", "Asia/Tokyo"], [day, "17:30", "America/Los_Angeles"]);
  expect(pieces).toEqual([
    ["2027-05-06", 30, 90, "first"],
    [day, 990, 1050, "last"],
  ]);
});

test("only the card where transport ends names the new time zone", () => {
  const [tokyo, la, seoul] = ["Asia/Tokyo", "America/Los_Angeles", "Asia/Seoul"];
  const named = (from: string[], to: string[]) => {
    const trip = flown(from, to);
    const lines = zoneLines(travelClock(trip));
    return spans(trip).map((span) => [span.legSegment, withNewZone(span, lines).newZone]);
  };
  expect(named([day, "13:00", la], ["2027-05-06", "16:00", tokyo])).toEqual([
    ["first", undefined],
    ["last", "Tokyo time"],
  ]);
  expect(named([day, "09:00", la], ["2027-05-07", "00:00", tokyo])).toEqual([
    ["first", undefined],
    ["last", undefined],
    ["marker", "Tokyo time"],
  ]);
  expect(named(["2027-05-06", "00:30", tokyo], [day, "17:30", la])).toEqual([
    ["first", undefined],
    ["last", "Los Angeles time"],
  ]);
  expect(named([day, "09:00", tokyo], [day, "11:30", seoul])).toEqual([["only", "Seoul time"]]);
  expect(named([day, "09:00", tokyo], [day, "10:00", tokyo])).toEqual([["only", undefined]]);
});

test("transport without times changes the zone from the start of its arrival day", () => {
  const trip = flown([day, "", "Europe/London"], ["2027-05-06", "", "Europe/Paris"]);
  expect(zoneLines(travelClock(trip))).toEqual([{ name: "Paris time", day: "2027-05-06", minute: 0 }]);
});

test("dragging transport shows how long it takes and what it overlaps, as for a visit", () => {
  const items = agendaItems(sampleTrip);
  const [ride] = timedLegs(sampleTrip);
  const coffee = items.find((i) => i.title === "Morning coffee")!;
  const length = (Date.parse(ride!.time.end.instant) - Date.parse(ride!.time.start.instant)) / 60_000;
  const moved = placementPreview(sampleTrip, items, {
    id: ride!.id,
    day: coffee.date!,
    minute: minutes("08:00"),
  });
  expect(moved).toMatchObject({
    range: rangeLabel(minutes("08:00"), minutes("08:00") + length),
    conflict: true,
    status: expect.stringContaining("Morning coffee"),
  });
  const onto = { id: coffee.id, day: items.find((i) => i.id === ride!.id)!.date!, minute: 0 };
  onto.minute = minutes(items.filter(isTimed).find((i) => i.id === ride!.id)!.time);
  expect(placementPreview(sampleTrip, items, onto)?.status).toContain("Overlaps Train");
});

test("only a plan that begins before the opening hour is earlier, and a night ride counts by its arrival", () => {
  const at = (date: string, start: number, end: number, legSegment?: Span["legSegment"]) =>
    ({ item: { date }, start, end, legSegment }) as Span;
  const night = [at("05", 1380, 1440, "first"), at("06", 0, 300, "last")];
  const early = earlierPlans(
    [...night, at("06", 380, 410), at("07", 20, 600), at("08", 420, 480), at("09", 0, 480, "last")],
    420,
  );
  expect(Object.fromEntries([...early].map(([day, plans]) => [day, plans.map((p) => p.minute)]))).toEqual({
    "06": [300, 380],
    "07": [20],
  });
});

test("with a 2 AM cutoff, overnight and early-morning legs sit under the evening before while Earlier keeps them on their own day", () => {
  const [la, ny] = ["America/Los_Angeles", "America/New_York"];
  const cut = 120;
  const trip = flown([day, "22:00", la], ["2027-05-06", "06:30", la]);
  const dates = calendarDays(travelClock(trip), trip);
  const lines = zoneLines(travelClock(trip), dates, cut);
  const overnight = daySpans(agendaItems(trip).filter(isTimed), dates, cut).map((span) =>
    withNewZone(span, lines),
  );
  expect(overnight.map((s) => [s.day, s.start, s.end, s.legSegment, endsLeg(s)])).toEqual([
    [day, 1320, 1560, "first", false],
    ["2027-05-06", 120, 390, "last", true],
  ]);

  const lateZone = flown([day, "22:00", la], ["2027-05-06", "01:30", ny]);
  const lateDates = calendarDays(travelClock(lateZone), lateZone);
  const lateLines = zoneLines(travelClock(lateZone), lateDates, cut);
  const [single] = daySpans(agendaItems(lateZone).filter(isTimed), lateDates, cut).map((span) =>
    withNewZone(span, lateLines),
  );
  expect([single!.day, single!.start, single!.end, single!.legSegment, single!.newZone]).toEqual([
    day,
    1320,
    1530,
    "only",
    "New York time",
  ]);

  const shortEarly = flown(["2027-05-06", "00:20", la], ["2027-05-06", "01:45", la]);
  const shortItems = agendaItems(shortEarly).filter(isTimed);
  const shortDates = calendarDays(travelClock(shortEarly), shortEarly);
  expect(daySpans(shortItems, shortDates, cut).map((s) => [s.day, s.start, s.end, s.legSegment])).toEqual([
    [day, 1460, 1545, "only"],
  ]);
  expect(
    earlierPlans(daySpans(shortItems, shortDates, 0), 420)
      .get("2027-05-06")
      ?.map((p) => p.minute),
  ).toEqual([20]);

  const crossing = flown(["2027-05-06", "00:20", la], ["2027-05-06", "05:35", la]);
  const crossingItems = agendaItems(crossing).filter(isTimed);
  const crossingDates = calendarDays(travelClock(crossing), crossing);
  expect(
    daySpans(crossingItems, crossingDates, cut).map((s) => [s.day, s.start, s.end, s.legSegment]),
  ).toEqual([
    [day, 1460, 1560, "first"],
    ["2027-05-06", 120, 335, "last"],
  ]);
  expect(
    earlierPlans(daySpans(crossingItems, crossingDates, 0), 420)
      .get("2027-05-06")
      ?.map((p) => p.minute),
  ).toEqual([20]);
});

test("after-midnight visits, parent activities, and Day 1 respect the 2 AM cutoff", () => {
  let trip = plan(lisbon("Visits"), "Late town", "2027-05-06", "00:30", { endTime: "01:45", holds: true });
  const parentId = trip.visits[0]!.id;
  trip = plan(trip, "Night ramen", "2027-05-06", "00:45", { endTime: "01:30", parentId });
  trip = plan(trip, "Day one flight prep", day, "00:20", { endTime: "01:00" });
  const dates = calendarDays(travelClock(trip), trip);
  const placed = daySpans(agendaItems(trip).filter(isTimed), dates, 120);
  const byTitle = Object.fromEntries(placed.map((s) => [s.item.title, [s.day, s.start, s.end, s.shift]]));
  expect(byTitle).toEqual({
    "Late town": [day, 1470, 1545, 1440],
    "Night ramen": [day, 1485, 1530, 1440],
    "Day one flight prep": [day, 20, 60, undefined],
  });
});

test("separate plans divide and shift cleanly at a 2 AM cutoff", () => {
  const trip = lisbon("Plans");
  const clock = travelClock(trip);
  const dates = calendarDays(clock, trip);
  const make = (date: string, from: string, to: string) => ({
    ...newRow(trip),
    title: "Apart",
    time: makeRange(date, from, to, trip.timeZone),
    paths: [],
  });
  const on = (period: ReturnType<typeof make>, date: string) =>
    separatePlansSpans([period], date, 1560, { days: dates, cut: 120, clock }).map((s) => [
      s.start,
      s.end,
      s.first,
      s.last,
    ]);
  const overnight = make(day, "20:00", "34:00");
  expect([on(overnight, day), on(overnight, "2027-05-06")]).toEqual([
    [[1200, 1560, true, false]],
    [[120, 600, false, true]],
  ]);
  const endingLate = make(day, "20:00", "25:30");
  expect([on(endingLate, day), on(endingLate, "2027-05-06")]).toEqual([[[1200, 1530, true, true]], []]);
  const earlyShort = make("2027-05-06", "00:30", "01:30");
  expect([on(earlyShort, day), on(earlyShort, "2027-05-06")]).toEqual([[[1470, 1530, true, true]], []]);
  const earlyLong = make("2027-05-06", "00:30", "05:00");
  expect([on(earlyLong, day), on(earlyLong, "2027-05-06")]).toEqual([
    [[1470, 1560, true, false]],
    [[120, 300, false, true]],
  ]);
});

test("after-midnight plans after a date-line landing shift to the landing day, never across the date line", () => {
  const trip = plan(nightFlightHome(), "Late unpack", "2027-03-07", "00:30", { endTime: "01:15" });
  const dates = calendarDays(travelClock(trip), trip);
  const unpack = agendaItems(trip)
    .filter(isTimed)
    .find((item) => item.title === "Late unpack")!;
  const [placed] = calendarSpans(unpack, dates, 120);
  expect([placed!.day, placed!.start, placed!.end, placed!.shift]).toEqual([again, 1470, 1515, 1440]);
  const can = agendaItems(trip)
    .filter(isTimed)
    .find((item) => item.kind === "leg" && item.route.from === "CAN")!;
  expect(calendarSpans(can, dates, 120).map((s) => [s.day, s.start, s.end])).toEqual([
    [saturday, 1470, 1530],
    [again, 1225, 1285],
  ]);
  const back = plan(trip, "After landing", "2027-03-07", "00:15", {
    endTime: "00:45",
    agendaZone: vancouver,
  });
  const backItem = agendaItems(back)
    .filter(isTimed)
    .find((item) => item.title === "After landing")!;
  expect(calendarSpans(backItem, dates, 120)[0]!.day).toBe(again);
  const onlyFirst = earlierPlans(
    [{ item: { date: "2027-05-06" }, start: 20, end: 80 } as Span],
    420,
    new Set([day]),
  );
  expect(onlyFirst.size).toBe(0);
});

test("plans extending past midnight set the same cutoff for every day, unless on phone Whole trip", () => {
  const trip = saveTransport(nightFlightHome(), undefined, [
    flight("YVR", "CAN", ["2027-03-04", "00:20", vancouver], ["2027-03-05", "05:35", "Asia/Shanghai"]),
  ]);
  const clock = travelClock(trip);
  const dates = calendarDays(clock, trip);
  const items = agendaItems(trip).filter(isTimed);
  const resolved = resolveAgendaSpans(items, trip.separatePlans, dates, clock, 7, 1440, false);
  expect(resolved.cutHour).toBe(2);
  expect(
    resolved.timed
      .filter((s) => s.item.kind === "leg" && s.item.route.from === "YVR")
      .map((s) => [s.day, s.start, s.end, s.legSegment]),
  ).toEqual([
    ["2027-03-03", 1460, 1560, "first"],
    ["2027-03-04", 120, 1560, "middle"],
    ["2027-03-05", 120, 335, "last"],
  ]);
  const early = earlierPlans(resolved.baseTimed, 420);
  expect(early.get("2027-03-04")?.map((p) => p.minute)).toEqual([20]);
  expect(early.get("2027-03-05")?.map((p) => p.minute)).toEqual([335]);
  expect(resolveAgendaSpans(items, trip.separatePlans, dates, clock, 7, 1440, true).cutHour).toBe(0);

  let cascade = plan(lisbon("Cascade"), "Late show", day, "22:00", { endTime: "25:30" });
  cascade = plan(cascade, "Afterparty", "2027-05-06", "01:30", { endTime: "02:45" });
  const cascadeDates = calendarDays(travelClock(cascade), cascade);
  const cascadeResolved = resolveAgendaSpans(
    agendaItems(cascade).filter(isTimed),
    cascade.separatePlans,
    cascadeDates,
    travelClock(cascade),
    7,
    1440,
    false,
  );
  expect(cascadeResolved.cutHour).toBe(3);
  expect(
    Object.fromEntries(cascadeResolved.timed.map((s) => [s.item.title, [s.day, s.start, s.end]])),
  ).toEqual({
    "Late show": [day, 1320, 1530],
    Afterparty: [day, 1530, 1605],
  });
});

test("a parent activity reaches around a visit that ends after it, and free time starts below both", () => {
  let trip = plan(lisbon("Lisbon"), "Museum", day, "09:00", { endTime: "10:00", holds: true });
  const parentId = trip.visits[0]!.id;
  trip = plan(trip, "Painting", day, "09:00", { endTime: "11:00", parentId });
  trip = plan(trip, "Sketches", day, "10:30", { endTime: "12:00", parentId });
  const placed = daySpans(agendaItems(trip).filter(isTimed), calendarDays(travelClock(trip), trip));
  const { visible, regions } = scale.layoutDay(day, placed, []);
  expect(visible.map((row) => [row.item.title, row.start, row.end])).toEqual([
    ["Museum", minutes("09:00"), minutes("12:00")],
  ]);
  expect(regions.get(parentId)!.visits.map((visit) => visit.item.title)).toEqual(["Painting", "Sketches"]);
  expect(dayGaps(visible, minutes("07:00"), 1440).map((gap) => [gap.start, gap.end])).toEqual([
    [minutes("07:00"), minutes("09:00")],
    [minutes("12:00"), 1440],
  ]);
});
