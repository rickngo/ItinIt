import { expect, test } from "vitest";
import { coverage, defaultGuests, nightInfo, quoteAmounts } from "../../lib/accommodation";
import {
  addDays,
  agendaItems,
  decodeTrip,
  instantAt,
  libraryItem,
  makeRange,
  newRow,
  stayStatus,
  validateTrip,
  type Trip,
} from "../../lib/model";
import { addTravelers, changeNight, deleteEntry, mergeEdit, moveEntry, saveStay } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";

const day = sampleTrip.startDate;
const bare: Trip = { ...sampleTrip, stays: [] };
const people = addTravelers(
  bare,
  ["local-traveler", "Maya"].map((id) => ({ ...newRow(bare, id), name: id === "Maya" ? id : "Alex" })),
);

test("measures the entire overnight window on the departure clock across DST and the date line", () => {
  for (const [evening, zone, hours] of [
    ["2027-03-13", "America/New_York", 4],
    ["2027-11-06", "America/New_York", 6],
    ["2027-04-05", "Pacific/Kiritimati", 5],
  ] as const) {
    const t = structuredClone(bare);
    const hotel = t.activities.find((a) => a.kind === "hotel")!;
    const v = t.visits.find(
      (v) =>
        v.plan.kind === "activity" &&
        t.activities.find((a) => v.plan.kind === "activity" && a.id === v.plan.activityId)?.kind ===
          "transport",
    )!;
    t.visits = [v];
    const morning = addDays(evening, 1);
    const start = Date.parse(instantAt(morning, "00:00", zone));
    v.time = {
      start: { instant: new Date(start).toISOString(), zone: "UTC", localZone: zone },
      end: { instant: new Date(start + hours * 3600000).toISOString(), zone: "Pacific/Honolulu" },
    };
    expect(nightInfo(t, evening).status).toBe("In transit");
    v.time.end.instant = new Date(start + hours * 3600000 - 60000).toISOString();
    expect(nightInfo(t, evening).status).toBe("Needs accommodation");
    v.time.start.instant = new Date(start + 60000).toISOString();
    v.time.end.instant = new Date(start + 10 * 3600000).toISOString();
    expect(nightInfo(t, evening).status).toBe("Needs accommodation");
    v.plan = { kind: "activity", activityId: hotel.id };
    v.time.start.instant = new Date(start).toISOString();
    expect(nightInfo(t, evening).leg).toBeUndefined();
  }
});

test("stays snapshot split guests, keep their own attendees, and survive cloud copy and competing edits", () => {
  const t = structuredClone(people);
  t.splits.push({
    ...newRow(t),
    title: "Two plans",
    time: makeRange(day, "14:00", "20:00", t.timeZone),
    paths: t.travelers.map((p) => ({
      id: "path-" + p.id,
      name: p.name,
      travelerIds: [p.id],
      visitIds: [],
    })),
  });
  expect(defaultGuests(t, "Maya", day)).toEqual(["Maya"]);
  expect(defaultGuests(t, "Maya", day, "21:00")).toBeUndefined();
  const first = moveEntry(
    t,
    sampleTrip.stays[0].activityId,
    day,
    undefined,
    undefined,
    undefined,
    "local-traveler",
  );
  const s = first.stays[0];
  expect(agendaItems(first, "Maya").some((a) => a.kind === "stay")).toBeFalsy();
  expect(s.travelerIds).toEqual(["local-traveler"]);
  const saved = changeNight(
    first,
    addDays(day, 1),
    "local-traveler",
    "No accommodation needed",
    "Staying with family",
  );
  const changed = saveStay(first, { ...s, notes: "Updated" });
  const latest = mergeEdit(first, changed, first);
  expect(() => mergeEdit(first, moveEntry(first, s.id, addDays(day, 1)), latest)).toThrow(
    /Someone else changed/,
  );
  expect(mergeEdit(first, saved, latest).stays[0].notes).toBe("Updated");
  expect(() => saveStay(first, { ...s, travelerIds: ["other"] })).toThrow(/travelers/);
  expect(() => changeNight(first, day, "other", "In transit")).toThrow(/traveler/);
  expect(() => saveStay(first, { ...s, options: [{ activityId: "missing" }] })).toThrow(/properties/);
});

test("legacy reservations retain their dates and quotes while alternatives move together", () => {
  const doc: Partial<Trip> = structuredClone(sampleTrip);
  delete doc.nightOverrides;
  const t = decodeTrip(doc);
  const s = t.stays[0];
  const saved = t.activities.find((a) => a.id === s.activityId)!;
  const second = { ...libraryItem(t, saved), id: newRow(t).id, title: "River Inn" };
  const quote = {
    currency: "EUR",
    basis: "nightly",
    amount: 99.5,
    fees: "included",
    dates: { checkIn: s.checkIn, checkOut: s.checkOut },
  } as const;
  const compare = saveStay(
    t,
    { ...s, comparing: true, options: [{ activityId: s.activityId }, { activityId: second.id, quote }] },
    [second],
  );
  expect(() => deleteEntry(compare, second.id)).toThrow(/Remove/);
  const moved = moveEntry(compare, s.id, addDays(day, 1));
  validateTrip(moved);
  expect(coverage(moved)).toHaveLength(6);
  expect(stayStatus(moved.stays[0])).toBe("Comparing · 2 options");
  expect(agendaItems(moved).find((a) => a.kind === "stay")?.booked).toBeFalsy();
  const result = saveStay(moved, {
    ...moved.stays[0],
    comparing: false,
    activityId: second.id,
    checkOut: s.checkOut,
  });
  expect(coverage(result)).toHaveLength(5);
  expect(result.stays[0].bookings[0].reserved).toEqual(quote.dates);
  expect(result.stays[0].options![1].quote).toEqual(quote);
  expect(quoteAmounts(quote, result.stays[0]).total).toContain("398.00");
  expect(coverage(result)[1].status).toBe("Planned");
});

test("a stay from Friday to Sunday covers two nights, for the people on it", () => {
  const [friday, sunday] = ["2027-04-09", "2027-04-11"];
  const hotel = people.activities.find((a) => a.kind === "hotel")!;
  const trip = saveStay(
    { ...people, endDate: sunday },
    {
      ...newRow(people),
      activityId: hotel.id,
      checkIn: friday,
      checkOut: sunday,
      travelerIds: ["Maya"],
      bookings: [],
    },
  );
  const nights = (person: string) =>
    coverage(trip, person)
      .filter((night) => night.day >= friday)
      .map((night) => [night.day, night.status]);
  // Nobody needs a bed after the last day.
  expect(nights("Maya")).toEqual([
    [friday, "Planned"],
    ["2027-04-10", "Planned"],
  ]);
  expect(nights("local-traveler").map(([, status]) => status)).toEqual([
    "Needs accommodation",
    "Needs accommodation",
  ]);
});

test("prices convert between nights and totals", () => {
  const dates = { checkIn: "2027-04-05", checkOut: "2027-04-08" };
  const quote = { currency: "EUR", amount: 90, fees: "included", dates } as const;
  const plain = (money: string) => money.replace(/\s/g, " ");
  const nightly = quoteAmounts({ ...quote, basis: "nightly" }, dates);
  expect([nightly.total, nightly.nightly].map(plain)).toEqual(["EUR 270.00", "EUR 90.00"]);
  const total = quoteAmounts({ ...quote, basis: "total" }, dates);
  expect([total.total, total.nightly].map(plain)).toEqual(["EUR 90.00", "EUR 30.00"]);
});
