import { expect, test } from "vitest";
import { blankItem } from "../../components/ui/items";
import { stayWord } from "../../lib/accommodation";
import { visitTime } from "../../lib/editQuestions";
import {
  agendaItems,
  clockChanges,
  clockFields,
  inZone,
  makeRange,
  newRow,
  periodLabel,
  ticketEndpoint,
  travelClock,
  type Trip,
  type VisitItem,
} from "../../lib/model";
import {
  applyItem,
  changeSelection,
  type LegPlan,
  saveJourney,
  startEntry,
  travelerPlans,
  moveEntry,
  changeNight,
} from "../../lib/planning";
import { moveRange } from "../../lib/planning/clocks";
import { sampleTrip } from "../../lib/sampleTrip";
import { apart, lisbon, plan } from "../trips";

const [tokyo, taipei, seoul] = ["Asia/Tokyo", "Asia/Taipei", "Asia/Seoul"] as const;
const day = "2027-04-06";
const visit = (trip: Trip, id: string) => {
  const item = agendaItems(trip).find((i) => i.id === id);
  if (item?.kind !== "visit") throw Error("No visit " + id);
  return item;
};
const named = (trip: Trip, title: string) => agendaItems(trip).find((i) => i.title === title) as VisitItem;

function travel(trip: Trip, mode: string, from: [string, string], to: [string, string], people?: string[]) {
  const leg: LegPlan = {
    id: mode + from[0],
    mode: {
      ...newRow(trip, "mode-" + mode),
      kind: "transport",
      name: mode,
      subcategory: mode,
      regionId: null,
    },
    route: { from: "North", to: "South" },
    date: day,
    arrivalDate: day,
    departureZone: from[1],
    arrivalZone: to[1],
    time: { start: ticketEndpoint(day, from[0], from[1]), end: ticketEndpoint(day, to[0], to[1]) },
    booked: false,
    travelerIds: people,
  };
  return saveJourney(trip, undefined, [leg]);
}
const empty = (): Trip => ({
  ...lisbon("Clocks"),
  startDate: "2027-04-05",
  endDate: "2027-04-10",
  timeZone: tokyo,
});

test("a visit at midnight belongs to the evening before, and one has to last some time", () => {
  expect(clockFields(makeRange(day, "24:00", "25:00", tokyo))).toEqual({
    date: day,
    time: "24:00",
    endTime: "25:00",
  });
  expect(() => makeRange(day, "10:00", "10:00", tokyo)).toThrow(/must follow/);
  expect(clockFields(makeRange(day, "23:00", "01:00", tokyo)).endTime).toBe("25:00");
});

test("a time that a zone skips can't move there", () => {
  const night = makeRange("2027-03-28", "01:15", "03:00", tokyo);
  expect(() => inZone(night, "Europe/Lisbon")).toThrow(/does not exist in Europe\/Lisbon/);
  expect(clockFields(inZone(night, seoul))).toMatchObject({ time: "01:15", endTime: "03:00" });
});

test("the calendar marks a change of clocks, and every flight, but not a train to the same time", () => {
  const marks = (mode: string, zone: string) =>
    clockChanges(travelClock(travel(empty(), mode, ["09:00", tokyo], ["12:00", zone])));
  expect(marks("Train", taipei)).toHaveLength(1);
  expect(marks("Train", seoul)).toHaveLength(0);
  expect(marks("Flight", seoul)).toHaveLength(1);
});

test("only a flight has a landing", () => {
  const item = (mode: string) =>
    visit(travel(empty(), mode, ["09:00", tokyo], ["12:00", taipei]), mode + "09:00");
  expect(item("Flight").landing).toMatchObject({ zone: taipei });
  expect(item("Train").landing).toBeUndefined();
  expect(named(sampleTrip, "Morning coffee").landing).toBeUndefined();
});

test("transport shows where it leaves and arrives, and a visit its hours", () => {
  const flight = visit(travel(empty(), "Flight", ["09:00", tokyo], ["12:00", taipei]), "Flight09:00");
  expect(visitTime(flight)).toMatch(/9:00.* – .*12:00/);
  expect(visitTime(named(sampleTrip, "Morning coffee"))).toMatch(/8:00–9:00 AM/);
});

test("a shared plan follows the zone where most of its people are", () => {
  const trip = empty();
  trip.travelers = ["Ana", "Ben", "Caro"].map((name) => ({ ...newRow(trip, name), name }));
  const dinner = plan(trip, "Dinner", "2027-04-07", "19:00");
  const zone = (people: string[]) =>
    named(travel(dinner, "Flight", ["09:00", tokyo], ["12:00", taipei], people), "Dinner").agendaZone;
  expect(zone(["Ana", "Ben"])).toBe(taipei);
  expect(zone(["Caro"])).toBe(tokyo);
});

test("a booked visit keeps its moment and shows it on the clock of its people", () => {
  const booked = structuredClone(plan(empty(), "Show", "2027-04-07", "19:00", { booked: true }));
  const show = booked.visits[0]!;
  show.bookings[0]!.ticketTime = structuredClone(show.time);
  show.bookings[0]!.zoneChosen = true;
  booked.travelers = [{ ...newRow(booked, "Ana"), name: "Ana" }];
  const flown = travel(booked, "Flight", ["09:00", tokyo], ["12:00", taipei], ["Ana"]);
  expect(flown.visits.find((v) => v.id === show.id)!.time.start.instant).toBe(show.time.start.instant);
  expect(named(flown, "Show")).toMatchObject({ time: "18:00", endTime: "19:00", agendaZone: taipei });
});

test("moving a plan keeps the zone of an arrival elsewhere", () => {
  const range = makeRange(day, "09:00", "11:00", tokyo);
  expect(moveRange(range, day, "10:00", taipei).end.zone).toBe(taipei);
  const flight = { ...range, end: { ...range.end, zone: seoul } };
  expect(moveRange(flight, day, "10:00", taipei).end.zone).toBe(seoul);
  const train = { ...range, start: { ...range.start, localZone: tokyo } };
  expect(moveRange(train, day, "10:00", taipei).end.zone).toBe(tokyo);
});

test("a late stop keeps its evening when its parent activity moves", () => {
  let trip = plan(empty(), "Night out", day, "21:00", { endTime: "26:00", holds: true });
  const parent = trip.visits[0]!.id;
  trip = plan(trip, "Karaoke", day, "24:30", { endTime: "25:30", parentId: parent });
  const moved = moveEntry(trip, parent, { date: "2027-04-07", time: "21:30" });
  const stop = named(moved, "Karaoke");
  expect(stop).toMatchObject({ time: expect.stringMatching(/^(25|01):00$/) });
  expect(clockFields(moved.visits.find((v) => v.id === stop.id)!.time).time).toBe("25:00");
});

test("a new start of a booked plan keeps the time on its ticket", () => {
  const trip = plan(empty(), "Show", day, "19:00", { endTime: "21:00", booked: true });
  const { id } = trip.visits[0]!;
  const later = startEntry(trip, id, "19:30");
  expect(visit(later, id)).toMatchObject({ time: "19:30", endTime: "21:00" });
  expect(clockFields(later.visits[0]!.bookings[0]!.ticketTime!).time).toBe("19:00");
});

test("shifting a late plan back before midnight leaves it on that evening", () => {
  const trip = plan(empty(), "Bar", day, "24:30", { endTime: "25:30" });
  const { id } = trip.visits[0]!;
  const shifted = (minutes: number) => {
    const next = changeSelection(trip, [id], { kind: "shift", minutes });
    expect(visit(next, id).date).toBe(day);
    return next.visits[0]!.time;
  };
  expect(shifted(-60).displayDay).toBeUndefined();
  expect(shifted(30).displayDay).toBe(day);
});

test("a copied flight keeps the times that were flown, a copied train has none", () => {
  const copy = (mode: string) =>
    changeSelection(travel(empty(), mode, ["09:00", tokyo], ["12:00", seoul]), [mode + "09:00"], {
      kind: "duplicate",
      date: "2027-04-08",
    }).visits.at(-1)!;
  const flight = copy("Flight");
  expect(flight.flightTime).toEqual(flight.time);
  expect(copy("Train").flightTime).toBeUndefined();
});

test("a traveler's plans list only their own nights", () => {
  const trip = changeNight(apart, apart.startDate, "Maya", "No accommodation needed", "");
  const nights = (id: string) => travelerPlans(trip, id).filter((p) => p.label.startsWith("No stay needed"));
  expect(nights("Maya")).toHaveLength(1);
  expect(nights("local-traveler")).toHaveLength(0);
  expect(stayWord("Needs accommodation")).toBe("No stay yet");
  expect(stayWord("Planned")).toBe("Planned");
});

test("an activity without a type stays without one", () => {
  const bakery = (subcategory: string) =>
    applyItem(sampleTrip, { ...blankItem(null, null, "food"), title: "Bakery", subcategory }).activities.at(
      -1,
    )!;
  expect(bakery("Café").subcategory).toBe("Café");
  expect(bakery("").subcategory).toBeUndefined();
});

test("transport for everyone moves later plans to the new zone, at the same hour", () => {
  const dinner = plan(empty(), "Dinner", "2027-04-07", "19:00");
  const { time } = travel(dinner, "Flight", ["09:00", tokyo], ["12:00", taipei]).visits.find(
    (v) => v.id === dinner.visits[0]!.id,
  )!;
  expect(time.start.zone).toBe(taipei);
  expect(clockFields(time).time).toBe("19:00");
});

test("times on one day in one zone are written as on the cards, and others say what differs", () => {
  const label = (start: string, end: string, zone: string = tokyo, zoned = false) =>
    periodLabel(
      { start: ticketEndpoint("2027-04-07", start, tokyo), end: ticketEndpoint("2027-04-07", end, zone) },
      zoned,
    );
  expect(label("09:30", "11:45")).toBe("Apr 7 · 9:30–11:45 AM");
  expect(label("10:00", "13:00")).toBe("Apr 7 · 10:00 AM–1:00 PM");
  expect(label("09:30", "11:45", tokyo, true)).toBe("Apr 7 · 9:30–11:45 AM · Tokyo time");
  expect(label("09:00", "12:00", taipei, true)).toBe(
    "Apr 7 · 9:00 AM · Tokyo time – Apr 7 · 12:00 PM · Taipei time",
  );
  expect(periodLabel(makeRange("2027-04-07", "23:00", "25:00", tokyo))).toBe(
    "Apr 7 · 11:00 PM – Apr 8 · 1:00 AM",
  );
});
