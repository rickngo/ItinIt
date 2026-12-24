import { expect, test } from "vitest";
import {
  agendaScale,
  dayGaps,
  rangeLabel,
  type Span,
  splitSpans,
  transportSpans,
} from "../../components/agenda/agendaLayout";
import {
  agendaItems,
  isTimed,
  makeRange,
  newRow,
  ticketEndpoint,
  timeMinutes,
  type Trip,
} from "../../lib/model";
import { saveJourney } from "../../lib/planning";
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
  const { visible, columns } = scale.layoutDay(day, spans(trip), [], 0);
  // The market takes the coffee's place, since the coffee is over.
  expect(lanes(visible)).toEqual({ Castle: [0, 2], Coffee: [1, 2], Market: [1, 2], Lunch: [0, 1] });
  expect(columns).toBe(2);
});

test("a card starts and ends on its time lines", () => {
  const trip = plan(lisbon("Lines"), "Castle", day, "09:15", { endTime: "11:00" });
  const [card] = scale.layoutDay(day, spans(trip), [], 0).visible;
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
  const { visible } = scale.layoutDay(day, spans(trip), [], 0);
  const gaps = (periods: { start: number; end: number }[] = []) =>
    dayGaps(visible, minutes("08:00"), minutes("18:00"), periods).map((g) => rangeLabel(g.start, g.end));
  expect(gaps()).toEqual(["8:00–9:00 AM", "12:00–1:00 PM", "2:00–6:00 PM"]);
  // Separate plans begin and end with an opening of their own.
  expect(gaps([{ start: minutes("15:00"), end: minutes("16:00") }]).slice(2)).toEqual([
    "2:00–3:00 PM",
    "3:00–4:00 PM",
    "4:00–6:00 PM",
  ]);
  expect(dayGaps([], 0, 60)).toHaveLength(1);
});

test("separate plans over two days fill both", () => {
  const trip = lisbon("Two days");
  const split = {
    ...newRow(trip),
    title: "Apart",
    time: makeRange(day, "20:00", "34:00", trip.timeZone),
    paths: [],
  };
  const on = (date: string) => splitSpans([split], date, 0, 1440).map((s) => [s.start, s.end, s.last]);
  expect(on(day)).toEqual([[1200, 1440, false]]);
  expect(on("2027-05-06")).toEqual([[0, 600, true]]);
  expect(on("2027-05-07")).toEqual([]);
});

/** One flight, as the pieces the calendar draws: day, start, end and kind. */
function drawn([date, time, from]: string[], [arrivalDate, until, to]: string[]) {
  const trip = { ...lisbon("Flight"), timeZone: from };
  const flown = saveJourney(trip, undefined, [
    {
      id: "flight",
      mode: { ...newRow(trip), kind: "transport", name: "Flight", subcategory: "Flight", regionId: null },
      route: { from: "A", to: "B" },
      date,
      arrivalDate,
      departureZone: from,
      arrivalZone: to,
      time: { start: ticketEndpoint(date, time, from), end: ticketEndpoint(arrivalDate, until, to) },
      booked: false,
    },
  ]);
  return spans(flown).map((s: Span) => [s.item.date, s.start, s.end, s.legSegment]);
}

test("overnight transport is drawn on every day it touches", () => {
  const lisbonTime = "Europe/Lisbon";
  expect(drawn([day, "23:00", lisbonTime], ["2027-05-06", "02:00", lisbonTime])).toEqual([
    [day, 1380, 1440, "first"],
    ["2027-05-06", 0, 120, "last"],
  ]);
  expect(drawn([day, "09:00", lisbonTime], [day, "10:00", lisbonTime])).toEqual([[day, 540, 600, "only"]]);
});

test("a flight whose clock goes backward shows its real length and marks the landing", () => {
  // Nine hours in the air, landing "before" it left.
  const pieces = drawn(["2027-05-06", "00:30", "Asia/Tokyo"], [day, "17:30", "America/Los_Angeles"]);
  expect(pieces).toEqual([
    ["2027-05-06", 30, 570, "only"],
    [day, 1050, 1050, "marker"],
  ]);
});
