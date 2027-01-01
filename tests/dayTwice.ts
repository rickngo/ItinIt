import { ticketEndpoint, type Trip } from "../lib/model";
import { saveTransport } from "../lib/planning";
import { lisbon, plan } from "./trips";
import { me, traveler, idFor } from "./ids";

const [hanoi, guangzhou, tokyo] = ["Asia/Ho_Chi_Minh", "Asia/Shanghai", "Asia/Tokyo"];
export const vancouver = "America/Vancouver";
export const saturday = "2027-03-06";
export const again = saturday + "@" + vancouver;

type End = [date: string, time: string, zone: string];

export function flight(from: string, to: string, leaves: End, lands: End) {
  return {
    id: idFor(from),
    mode: { name: "Flight", type: "Flight" as const },
    route: { from, to },
    date: leaves[0],
    arrivalDate: lands[0],
    departureZone: leaves[2],
    arrivalZone: lands[2],
    time: { start: ticketEndpoint(...leaves), end: ticketEndpoint(...lands) },
    booked: true,
  };
}

export function away(title: string, timeZone: string, endDate: string): Trip {
  const trip = { ...lisbon(title, 4), startDate: "2027-03-03", endDate, timeZone };
  return { ...trip, travelers: [traveler(trip, "Alex", me)] };
}

/** Leaves Guangzhou on Sunday, 12:30 AM and lands in Vancouver on Saturday, 9:25 PM. */
export const nightFlightHome = (endDate = "2027-03-08") =>
  saveTransport(
    plan(away("Hanoi", hanoi, endDate), "Lunch", saturday, "12:30", { endTime: "13:30" }),
    undefined,
    [
      flight("HAN", "CAN", [saturday, "19:45", hanoi], [saturday, "22:35", guangzhou]),
      flight("CAN", "YVR", ["2027-03-07", "00:30", guangzhou], [saturday, "21:25", vancouver]),
    ],
  );

/** Leaves Tokyo on Saturday, 5 PM and lands in Vancouver at 9:55 AM on that same Saturday. */
export const dayFlightHome = () =>
  saveTransport(
    plan(away("Tokyo", tokyo, "2027-03-08"), "Temple", saturday, "12:00", { endTime: "13:00" }),
    undefined,
    [flight("NRT", "YVR", [saturday, "17:00", tokyo], [saturday, "09:55", vancouver])],
  );
