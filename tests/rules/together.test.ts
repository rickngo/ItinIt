import { expect, test } from "vitest";
import {
  agendaItems,
  clockFields,
  makeRange,
  newId,
  newRow,
  ticketEndpoint,
  type Trip,
  usualModes,
  validateTrip,
} from "../../lib/model";
import {
  deleteItem,
  foreseeEdit,
  keepMine,
  type LegPlan,
  mergeEdit,
  personalEdit,
  removePlan,
  reverseEdit,
  saveTransport,
} from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { apart, lisbon, plan } from "../trips";
import { idFor } from "../ids";

const [bangkok, tokyo] = ["Asia/Bangkok", "Asia/Tokyo"];
const [separatePlans] = apart.separatePlans;
const [here, there] = separatePlans!.paths.map((p) => p.id);
const day = "2027-04-06";
const mine = plan(apart, "Tea house", day, "10:00", { endTime: "10:30", pathId: here });
const named = (t: Trip, title: string) => {
  const item = agendaItems(t).find((i) => i.title === title);
  return item && t.visits.find((v) => v.id === item.id);
};
const noted = (t: Trip, title: string, notes = "Bring cash") => {
  const next = structuredClone(t);
  named(next, title)!.notes = notes;
  return next;
};

function ride(t: Trip, name: string, date: string, to = bangkok, id = newId()): Trip {
  const usual = usualModes.find((m) => m.name === name);
  const own = t.modes.find((m) => m.name === name);
  const leg: LegPlan = {
    id,
    mode: usual ?? own ?? { ...newRow(t), name },
    route: { from: "Here", to: "There" },
    date,
    arrivalDate: date,
    departureZone: tokyo!,
    arrivalZone: to,
    time: { start: ticketEndpoint(date, "20:00", tokyo!), end: ticketEndpoint(date, "23:00", to) },
    booked: false,
  };
  return saveTransport(t, undefined, [leg]);
}

test("friends in two separate plans don't stop each other", () => {
  const theirs = plan(apart, "Ramen", day, "11:00", { endTime: "11:30", pathId: there });
  const both = mergeEdit(apart, mine, theirs);
  expect(named(both, "Tea house")!.pathId).toBe(here);
  expect(named(both, "Ramen")!.pathId).toBe(there);
  const annotated = mergeEdit(theirs, noted(theirs, "Ramen"), both);
  expect(named(annotated, "Ramen")!.notes).toBe("Bring cash");
  const undone = reverseEdit(personalEdit(apart, mine)!, both);
  expect(named(undone, "Tea house")).toBeUndefined();
  expect(named(undone, "Ramen")!.pathId).toBe(there);
  expect(named(mergeEdit(mine, deleteItem(mine, named(mine, "Tea house")!.id), both), "Ramen")).toBeDefined();
});

test("keeping mine leaves a friend's new visit in its plan, or gives it to everyone once that plan ended", () => {
  const theirs = noted(
    plan(apart, "Ramen", day, "11:00", { endTime: "11:30", pathId: there }),
    "Bamboo grove walk",
  );
  const kept = keepMine(apart, noted(mine, "Bamboo grove walk", "Mine"), theirs);
  expect(named(kept, "Bamboo grove walk")!.notes).toBe("Mine");
  expect(named(kept, "Ramen")!.pathId).toBe(there);
  const ended = keepMine(apart, removePlan(apart, separatePlans!.id, there!), theirs);
  expect(ended.separatePlans).toEqual([]);
  expect(named(ended, "Ramen")!.pathId).toBeUndefined();
});

test("a friend's edits go through while transport moves the itinerary to another time zone", () => {
  const flown = ride(sampleTrip, "Flight", "2027-04-07");
  const later = "Philosopher’s Path";
  expect(named(flown, later)!.time.start.zone).toBe(bangkok);
  for (const title of ["Morning coffee", later]) {
    const theirs = noted(sampleTrip, title);
    for (const both of [mergeEdit(sampleTrip, flown, theirs), mergeEdit(sampleTrip, theirs, flown)]) {
      expect(named(both, title)!.notes).toBe("Bring cash");
      expect(both.transport).toHaveLength(flown.transport.length);
      for (const visit of both.visits) {
        const { time } = flown.visits.find((v) => v.id === visit.id)!;
        expect(visit.time).toEqual(time);
      }
    }
  }
  const dinner = plan(sampleTrip, "Dinner", "2027-04-09", "19:00");
  const added = named(mergeEdit(sampleTrip, flown, dinner), "Dinner")!;
  expect(added.time.start.zone).toBe(bangkok);
  expect(clockFields(added.time)).toMatchObject({ date: "2027-04-09", time: "19:00" });
});

test("a plan that only changed time zone counts as changed for a page that is still open", () => {
  const theirs = noted(sampleTrip, "Morning coffee");
  const both = mergeEdit(sampleTrip, ride(sampleTrip, "Flight", "2027-04-07"), theirs);
  const before = named(theirs, "Philosopher’s Path")!;
  expect(named(both, "Philosopher’s Path")!.revision).toBe(before.revision + 1);
  expect(named(both, "Kiyomizu-dera")!.revision).toBe(named(theirs, "Kiyomizu-dera")!.revision);
});

test("two people editing the same visit still get the question when transport was added too", () => {
  const flown = noted(ride(sampleTrip, "Flight", "2027-04-07"), "Philosopher’s Path", "Mine");
  const theirs = noted(sampleTrip, "Philosopher’s Path");
  expect(() => mergeEdit(sampleTrip, flown, theirs)).toThrow(/Someone else changed/);
  const other = noted(theirs, "Picnic by the canal");
  const kept = keepMine(sampleTrip, flown, other);
  expect(named(kept, "Philosopher’s Path")!.notes).toBe("Mine");
  expect(named(kept, "Picnic by the canal")!.notes).toBe("Bring cash");
  expect(named(kept, "Picnic by the canal")!.time.start.zone).toBe(bangkok);
});

test("a booking with its own time zone keeps its moment while two edits are combined", () => {
  const ticketTime = makeRange("2027-04-08", "20:00", "21:00", "America/Toronto");
  const base = plan(sampleTrip, "Video call", "2027-04-09", "09:00", {
    booked: true,
    useTicketTime: true,
    ticketTime,
    ticketZoneChosen: true,
  });
  const both = mergeEdit(base, ride(base, "Flight", "2027-04-07"), noted(base, "Morning coffee"));
  const call = named(both, "Video call")!;
  expect(call.time.start).toEqual({ instant: ticketTime.start.instant, zone: bangkok });
  expect(call.bookings[0]!.ticketTime).toEqual(ticketTime);
});

test("an hour that a clock change skips in the other time zone asks instead of moving a friend's plan", () => {
  // Outside: Lisbon skips the hour from 1 to 2 on March 28, 2027.
  const dates = { startDate: "2027-03-26", endDate: "2027-03-29", timeZone: tokyo! };
  const base = plan({ ...lisbon("Clock change"), ...dates }, "Museum", "2027-03-27", "10:00");
  const flown = ride(base, "Flight", "2027-03-26", "Europe/Lisbon");
  const theirs = plan(base, "Night market", "2027-03-28", "01:30");
  expect(() => mergeEdit(base, flown, theirs)).toThrow(/Someone else changed/);
});

test("a mistake in the app is never shown as a friend's change", () => {
  const flown = ride(sampleTrip, "Flight", "2027-04-07", bangkok);
  const broken = structuredClone(sampleTrip);
  broken.visits[0]!.time.start.instant = "nonsense";
  const merging = () => mergeEdit(sampleTrip, flown, broken);
  expect(merging).toThrow();
  expect(merging).not.toThrow(/Someone else changed/);
});

test("two people who add the same mode at once share it", () => {
  const theirs = ride(sampleTrip, "Rickshaw", "2027-04-07", tokyo);
  const both = mergeEdit(sampleTrip, ride(sampleTrip, "Rickshaw", "2027-04-08", tokyo), theirs);
  validateTrip(both);
  expect(both.modes.map((m) => m.name)).toEqual(["Rickshaw"]);
  const used = both.transport.flatMap((j) => j.legs.flatMap((l) => l.modeId ?? []));
  expect(used).toEqual(Array(2).fill(both.modes[0]!.id));
  expect(both.transport).toHaveLength(theirs.transport.length + 1);
});

test("new transport is shown where the database will put it", () => {
  const next = ride(sampleTrip, "Bus", "2027-04-07", tokyo);
  next.transport.at(-1)!.id = idFor("0-first-by-id");
  expect(foreseeEdit(sampleTrip, next, sampleTrip).transport.at(-1)!.id).toBe(idFor("0-first-by-id"));
});
