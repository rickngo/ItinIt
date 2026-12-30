import { expect, test } from "vitest";
import { dayNames, ridesOf } from "../../components/agenda/days/dayNames";
import { dayPlaces } from "../../components/agenda/days/DayPlaces";
import { agendaItems, calendarDays, newRow, travelClock, type Trip } from "../../lib/model";
import { saveTransport } from "../../lib/planning";
import { again, away, dayFlightHome, flight, nightFlightHome, saturday } from "../dayTwice";
import { plan, save } from "../trips";

const cities: Record<string, string> = {
  HAN: "Hanoi",
  CAN: "Guangzhou",
  YVR: "Vancouver",
  YYC: "Calgary",
  NRT: "Tokyo",
};

function names(trip: Trip) {
  const clock = travelClock(trip);
  const days = calendarDays(clock, trip);
  const items = agendaItems(trip);
  const legs = trip.transport.flatMap((ride) => ride.legs);
  const rides = ridesOf(legs, days, (leg, end) => cities[leg.route[end]]);
  return Object.fromEntries(dayNames({ days, plans: dayPlaces(items), items, rides, clock }));
}

function stay(trip: Trip, region: string | undefined, checkIn: string, checkOut: string): Trip {
  const next = save(trip, "stay", "Inn");
  const place = next.activities.at(-1)!;
  place.region = region;
  const options = [{ activityId: place.id }];
  const row = { ...newRow(next), checkIn, checkOut, options, primaryActivityId: place.id, bookings: [] };
  return { ...next, stays: [...next.stays, row] };
}

const zones = { calgary: "America/Edmonton", vancouver: "America/Vancouver", china: "Asia/Shanghai" };
const hanoi = "Asia/Bangkok";

/** Calgary, an evening in Vancouver, a night and a day in the air, then Hanoi by way of Guangzhou. */
const there = (trip: Trip) =>
  saveTransport(trip, undefined, [
    flight("YYC", "YVR", ["2027-03-03", "13:00", zones.calgary], ["2027-03-03", "13:47", zones.vancouver]),
    flight("YVR", "CAN", ["2027-03-04", "00:20", zones.vancouver], ["2027-03-05", "05:35", zones.china]),
    flight("CAN", "HAN", ["2027-03-05", "09:30", zones.china], ["2027-03-05", "10:40", hanoi]),
  ]);

test("a day is named after where you land, past a layover, and stays so on the days after", () => {
  expect(names(there(away("Hanoi", hanoi, "2027-03-08")))).toEqual({
    "2027-03-03": ["Vancouver"],
    "2027-03-04": [],
    "2027-03-05": ["Hanoi"],
    "2027-03-06": ["Hanoi"],
    "2027-03-07": ["Hanoi"],
    "2027-03-08": ["Hanoi"],
  });
});

test("the stay comes before the landing, and activities with a region before both", () => {
  const trip = stay(there(away("Hanoi", hanoi, "2027-03-08")), "Old Quarter", "2027-03-05", "2027-03-07");
  const planned = plan(trip, "Cruise", "2027-03-06", "10:00", { region: "Ha Long" });
  expect(names(planned)).toMatchObject({
    "2027-03-05": ["Old Quarter"],
    "2027-03-06": ["Ha Long"],
    "2027-03-07": ["Hanoi"],
  });
  expect(names(stay(trip, undefined, "2027-03-07", "2027-03-08"))["2027-03-07"]).toEqual(["Hanoi"]);
});

test("a trip where nothing is known names no day", () => {
  const trip = plan(away("Hanoi", hanoi, "2027-03-04"), "Lunch", "2027-03-03", "12:00");
  expect(names(trip)).toEqual({ "2027-03-03": [], "2027-03-04": [] });
});

test("of two days with one date, each has the name of where you are", () => {
  expect(names(nightFlightHome())).toMatchObject({ [saturday]: ["Hanoi"], [again]: ["Vancouver"] });
  expect(names(dayFlightHome())).toMatchObject({ [saturday]: ["Tokyo"], [again]: ["Vancouver"] });
});
