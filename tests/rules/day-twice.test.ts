import { expect, test } from "vitest";
import {
  agendaItems,
  calendarDays,
  clockFields,
  dayOf,
  travelClock,
  type Trip,
  type VisitItem,
  validateTrip,
  zoneForClock,
} from "../../lib/model";
import { openVisit, readVisit, visitBase } from "../../components/visits/visitDraft";
import { moveEntry, saveTransport } from "../../lib/planning";
import { nightInfo } from "../../lib/stays";
import { again, dayFlightHome, nightFlightHome, saturday, vancouver } from "../dayTwice";
import { lisbon } from "../trips";

const days = (trip: Trip) => calendarDays(travelClock(trip), trip);
const named = (trip: Trip, title: string) => agendaItems(trip).find((item) => item.title === title)!;

test("a flight that lands before it leaves gives that date a second day, from the landing on", () => {
  const night = days(nightFlightHome()).map(({ day, from, until }) => [day, from, until]);
  expect(night.slice(3, 5)).toEqual([
    [saturday, undefined, 1470],
    [again, 1285, undefined],
  ]);
  expect(night.map(([day]) => day)).toEqual([
    "2027-03-03",
    "2027-03-04",
    "2027-03-05",
    saturday,
    again,
    "2027-03-07",
    "2027-03-08",
  ]);
  expect(days(dayFlightHome()).slice(3, 5)).toMatchObject([
    { day: saturday, zone: "Asia/Tokyo", until: 1020 },
    { day: again, zone: vancouver, from: 595 },
  ]);
});

test("a trip that ends on the day of the landing still shows both days, and other trips show each date once", () => {
  const dates = days(nightFlightHome(saturday)).map(({ day }) => day);
  expect(dates.slice(-2)).toEqual([saturday, again]);
  const plain = days(lisbon("Lisbon", 4));
  expect(plain).toHaveLength(4);
  expect(plain.some(({ zone }) => zone)).toBe(false);
});

test("a time that comes twice is the first one, unless the later one was chosen", () => {
  const clock = travelClock(dayFlightHome());
  expect(zoneForClock(clock, saturday, "12:00")).toBe("Asia/Tokyo");
  expect(zoneForClock(clock, saturday, "12:00", vancouver)).toBe(vancouver);
  expect(zoneForClock(clock, saturday, "18:00")).toBe(vancouver);
  expect(zoneForClock(clock, saturday, "08:00", vancouver)).toBe("Asia/Tokyo");
});

test("a plan moves between the two days, and goes back to the only one when the flight is removed", () => {
  const trip = dayFlightHome();
  const temple = named(trip, "Temple");
  const later = moveEntry(trip, temple.id, { date: saturday, time: "12:00", zone: vancouver });
  expect(dayOf(named(later, "Temple"))).toBe(again);
  expect(clockFields(later.visits[0]!.time)).toMatchObject({ date: saturday, time: "12:00" });
  expect(() => validateTrip(later)).not.toThrow();

  const back = moveEntry(later, temple.id, { date: saturday, time: "12:00", zone: "Asia/Tokyo" });
  expect(dayOf(named(back, "Temple"))).toBe(saturday);

  const home = saveTransport(later, later.transport[0], []);
  expect(named(home, "Temple")).toMatchObject({ date: saturday, time: "12:00" });
  expect(dayOf(named(home, "Temple"))).toBe(saturday);
});

test("a plan without a time stays on the day it was put on", () => {
  const trip = dayFlightHome();
  const temple = named(trip, "Temple");
  const place = (zone?: string) => named(moveEntry(trip, temple.id, { date: saturday, zone }), "Temple");
  expect(dayOf(place(vancouver))).toBe(again);
  expect(dayOf(place())).toBe(saturday);
});

test("the form asks which day only when the date and time come twice", () => {
  const trip = dayFlightHome();
  const temple = named(trip, "Temple") as VisitItem;
  const choice = (values: Partial<VisitItem>) => {
    const start = { initial: { ...temple, ...values }, trip, isNew: false };
    return readVisit(visitBase(start), openVisit(start)).twoDays;
  };
  expect(choice({})).toEqual({ zones: ["Asia/Tokyo", vancouver], chosen: "Asia/Tokyo" });
  expect(choice({ agendaZone: vancouver })?.chosen).toBe(vancouver);
  expect(choice({ time: "18:00", endTime: "19:00" })).toBeUndefined();
  expect(choice({ date: "2027-03-05" })).toBeUndefined();
});

test("the night after landing earlier than it left is at home, not in transit", () => {
  expect(nightInfo(nightFlightHome(), saturday).status).not.toBe("In transit");
});
