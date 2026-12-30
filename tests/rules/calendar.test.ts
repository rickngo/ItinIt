import { expect, test } from "vitest";
import {
  agendaScale,
  dayGaps,
  type Span,
  separatePlansSpans,
  transportSpans,
} from "../../components/agenda/agendaLayout";
import { earlierPlans } from "../../components/agenda/days/earlierPlans";
import { placementPreview } from "../../components/agenda/agendaPreview";
import { withNewZone, zoneLines } from "../../components/agenda/zoneLines";
import {
  agendaItems,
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
import { lisbon, plan } from "../trips";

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
  const on = (date: string) =>
    separatePlansSpans([separatePlans], date, 1440).map((s) => [s.start, s.end, s.last]);
  expect(on(day)).toEqual([[1200, 1440, false]]);
  expect(on("2027-05-06")).toEqual([[0, 600, true]]);
  expect(on("2027-05-07")).toEqual([]);
});

function flown([date, time, from]: string[], [arrivalDate, until, to]: string[]) {
  const trip = { ...lisbon("Flight"), timeZone: from };
  return saveTransport(trip, undefined, [
    {
      id: "flight",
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
