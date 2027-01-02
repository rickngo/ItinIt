import { expect, test } from "vitest";
import {
  coverage,
  defaultGuests,
  everyonesNights,
  formatNightly,
  nightInfo,
  quoteAmounts,
  quoteFromPlace,
  withoutStay,
} from "../../lib/stays";
import { sortPlacesToStay } from "../../components/library/placeToStayRows";
import {
  addDays,
  agendaItems,
  instantAt,
  libraryItem,
  makeRange,
  newRow,
  stayStatus,
  validateTrip,
  type TimedLeg,
  timedLegs,
  type Trip,
  type TravelerId,
} from "../../lib/model";
import {
  addTravelers,
  applyItem,
  changeNight,
  changeNights,
  deleteItem,
  mergeEdit,
  moveItem,
  saveStay,
} from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { sleepingApart } from "../trips";
import { idFor, me, traveler } from "../ids";

const day = sampleTrip.startDate;
const bare: Trip = { ...sampleTrip, stays: [] };
const people = addTravelers(bare, [traveler(bare, "Alex", me), traveler(bare, "Maya")]);

test("measures the entire overnight window on the departure clock across DST and the date line", () => {
  for (const [evening, zone, hours] of [
    ["2027-03-13", "America/New_York", 4],
    ["2027-11-06", "America/New_York", 6],
    ["2027-04-05", "Pacific/Kiritimati", 5],
  ] as const) {
    const t = structuredClone(bare);
    const [transport] = t.transport;
    t.transport = [transport!];
    const [v] = timedLegs(t) as [TimedLeg];
    const morning = addDays(evening, 1);
    const start = Date.parse(instantAt(morning, "00:00", zone));
    v.time = {
      start: { instant: new Date(start).toISOString(), zone },
      end: { instant: new Date(start + hours * 3600000).toISOString(), zone: "Pacific/Honolulu" },
    };
    expect(nightInfo(t, evening).status).toBe("In transit");
    v.time.end.instant = new Date(start + hours * 3600000 - 60000).toISOString();
    expect(nightInfo(t, evening).status).toBe("No stay yet");
    v.time.start.instant = new Date(start + 60000).toISOString();
    v.time.end.instant = new Date(start + 10 * 3600000).toISOString();
    expect(nightInfo(t, evening).status).toBe("No stay yet");
    t.transport = [];
    expect(nightInfo(t, evening).leg).toBeUndefined();
  }
});

test("stays keep the guests of separate plans, keep their own attendees, and survive cloud copy and competing edits", () => {
  const t = structuredClone(people);
  t.separatePlans.push({
    ...newRow(t),
    title: "Two plans",
    time: makeRange(day, "14:00", "20:00", t.timeZone),
    paths: t.travelers.map((p) => ({
      id: idFor("path-" + p.id),
      name: p.name,
      travelerIds: [p.id],
    })),
  });
  expect(defaultGuests(t, idFor("Maya"), day)).toEqual([idFor("Maya")]);
  expect(defaultGuests(t, idFor("Maya"), day, "21:00")).toBeUndefined();
  const first = moveItem(t, sampleTrip.stays[0].primaryActivityId!, {
    date: day,
    travelerId: me,
  });
  const s = first.stays[0];
  expect(agendaItems(first, idFor("Maya")).some((a) => a.kind === "stay")).toBeFalsy();
  expect(s.travelerIds).toEqual([me]);
  const saved = changeNight(first, addDays(day, 1), me, "No stay needed", "Staying with family");
  const changed = saveStay(first, { ...s, notes: "Updated" });
  const latest = mergeEdit(first, changed, first);
  expect(() => mergeEdit(first, moveItem(first, s.id, { date: addDays(day, 1) }), latest)).toThrow(
    /Someone else changed/,
  );
  expect(mergeEdit(first, saved, latest).stays[0].notes).toBe("Updated");
  expect(() => saveStay(first, { ...s, travelerIds: [idFor("other")] })).toThrow(/travelers/);
  expect(() => changeNight(first, day, idFor("other"), "In transit")).toThrow(/traveler/);
  expect(() => saveStay(first, { ...s, options: [{ activityId: idFor("missing") }] })).toThrow(/properties/);
});

test("reservations retain their dates and quotes while options move together", () => {
  const t = sampleTrip;
  const s = t.stays[0];
  const saved = t.activities.find((a) => a.id === s.primaryActivityId)!;
  const second = { ...libraryItem(saved), id: newRow(t).id, title: "River Inn" };
  const quote = {
    currency: "EUR",
    basis: "nightly",
    amount: 99.5,
    fees: "included",
    dates: { checkIn: s.checkIn, checkOut: s.checkOut },
  } as const;
  const compare = saveStay(
    t,
    { ...s, primaryActivityId: null, options: [...s.options, { activityId: second.id, quote }] },
    [second],
  );
  expect(() => deleteItem(compare, second.id)).toThrow(/Remove/);
  const moved = moveItem(compare, s.id, { date: addDays(day, 1) });
  validateTrip(moved);
  expect(coverage(moved)).toHaveLength(6);
  expect(stayStatus(moved.stays[0])).toBe("Comparing · 2 options");
  expect(agendaItems(moved).find((a) => a.kind === "stay")?.booked).toBeFalsy();
  const result = saveStay(moved, {
    ...moved.stays[0],
    primaryActivityId: second.id,
    checkOut: s.checkOut,
  });
  expect(coverage(result)).toHaveLength(5);
  expect(result.stays[0].bookings[0].reserved).toEqual(quote.dates);
  expect(result.stays[0].options[1].quote).toEqual(quote);
  expect(quoteAmounts(quote, result.stays[0]).total).toContain("398.00");
  expect(coverage(result)[1].status).toBe("Planned");
});

test("a stay from Friday to Sunday covers two nights, for the people on it", () => {
  const [friday, sunday] = ["2027-04-09", "2027-04-11"];
  const placeToStay = people.activities.find((a) => a.kind === "stay")!;
  const trip = saveStay(
    { ...people, endDate: sunday },
    {
      ...newRow(people),
      options: [{ activityId: placeToStay.id }],
      primaryActivityId: placeToStay.id,
      checkIn: friday,
      checkOut: sunday,
      travelerIds: [idFor("Maya")],
      bookings: [],
    },
  );
  const nights = (person: TravelerId) =>
    coverage(trip, person)
      .filter((night) => night.day >= friday)
      .map((night) => [night.day, night.status]);
  expect(nights(idFor("Maya"))).toEqual([
    [friday, "Planned"],
    ["2027-04-10", "Planned"],
  ]);
  expect(nights(me).map(([, status]) => status)).toEqual(["No stay yet", "No stay yet"]);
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

test("a night of the whole group names who has no stay and has the status of who still needs the most", () => {
  const trip = sleepingApart();
  validateTrip(trip);
  const statuses = (from: Trip) => everyonesNights(from).map((night) => night.status);
  expect(statuses(trip)).toEqual(["Planned", "Planned", "Planned", "No stay yet", "No stay yet"]);
  expect(withoutStay(trip, "2027-04-06")).toEqual([]);
  expect(withoutStay(trip, "2027-04-08").map((group) => group.ids)).toEqual([[idFor("Sam")]]);
  const settled = changeNights(trip, "2027-04-08", [idFor("Sam")], "No stay needed", "With family");
  expect(withoutStay(settled, "2027-04-08")).toMatchObject([
    { ids: [idFor("Sam")], status: "No stay needed", override: { reason: "With family" } },
  ]);
  expect(statuses(settled)[3]).toBe("Planned");
  const none = { ...settled, stays: [] };
  expect(withoutStay(none, "2027-04-08").map((group) => [group.status, group.ids])).toEqual([
    ["No stay yet", [me, idFor("Maya")]],
    ["No stay needed", [idFor("Sam")]],
  ]);
  expect(withoutStay(changeNights(none, "2027-04-08", [], "No stay needed"), "2027-04-08")).toHaveLength(2);
});

test("saved places to stay keep nightly prices, pre-fill new stays, and sort by price with missing last", () => {
  const trip = structuredClone(bare);
  const place = trip.activities.find((a) => a.kind === "stay")!;
  place.nightlyPrice = { amount: 180, currency: "EUR", fees: "extra" };
  place.cancellationPolicy = "Free until 48h before";
  const cheaper = {
    ...place,
    ...newRow(trip),
    name: "Budget Inn",
    nightlyPrice: { amount: 95, currency: "EUR", fees: "included" as const },
  };
  const unpriced = { ...place, ...newRow(trip), name: "Mystery Lodge", nightlyPrice: undefined };
  trip.activities.push(cheaper, unpriced);
  expect(formatNightly(place.nightlyPrice).replace(/\s/g, " ")).toBe("EUR 180.00");
  const dates = { checkIn: day, checkOut: addDays(day, 2) };
  expect(quoteFromPlace(place, dates)).toEqual({
    amount: 180,
    currency: "EUR",
    fees: "extra",
    basis: "nightly",
    dates,
  });
  expect(quoteFromPlace(unpriced, dates)).toBeUndefined();
  const added = applyItem(trip, {
    ...libraryItem(place),
    date: dates.checkIn,
    endDate: dates.checkOut,
    time: null,
    endTime: null,
  });
  expect(added.stays[0].options[0]).toEqual({
    activityId: place.id,
    quote: { amount: 180, currency: "EUR", fees: "extra", basis: "nightly", dates },
  });
  const rows = [place, cheaper, unpriced].map((a) => ({ a, regionName: "", stays: [] }));
  expect(sortPlacesToStay(rows, "price", false).map((r) => r.a.name)).toEqual([
    "Budget Inn",
    place.name,
    "Mystery Lodge",
  ]);
  expect(sortPlacesToStay(rows, "price", true).map((r) => r.a.name)).toEqual([
    place.name,
    "Budget Inn",
    "Mystery Lodge",
  ]);
});

test("nights without travelers or stays have no stay yet", () => {
  const nights = everyonesNights({
    ...sampleTrip,
    travelers: [],
    stays: [],
    transport: [],
    nightOverrides: [],
  });
  expect(new Set(nights.map(({ status }) => status))).toEqual(new Set(["No stay yet"]));
});
