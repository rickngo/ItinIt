import { expect, test } from "vitest";
import {
  type AgendaItem,
  agendaItem,
  agendaItems,
  itemTitle,
  newRow,
  planName,
  type Trip,
} from "../../lib/model";
import { saveStay } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { everyDetail } from "../everyDetail";
import { idFor, me } from "../ids";

const shown = (change: (trip: Trip) => void = () => {}) => {
  const trip = everyDetail();
  change(trip);
  const items = new Map<string, AgendaItem>(agendaItems(trip).map((item) => [item.id, item]));
  return (name: string) => items.get(idFor(name));
};
const ticket = (day: string, start: string, end: string) => ({
  start: { instant: `2027-04-${day}T${start}:00Z`, zone: "Asia/Tokyo" },
  end: { instant: `2027-04-${day}T${end}:00Z`, zone: "Asia/Tokyo" },
});

test("the itinerary shows transport with its own notes, its kind and its booking", () => {
  const item = shown();
  expect(item("l1")).toMatchObject({
    kind: "leg",
    category: "transport",
    title: "Train",
    activityNotes: "",
    url: "",
    notes: "ln",
    booked: true,
    bookingReference: "B",
    unusualAttendance: true,
    attendeeIds: [idFor("bob"), idFor("ann")],
    mismatchedBookings: [],
  });
  expect(item("l3")).toMatchObject({
    title: "Jet",
    notes: "",
    booked: true,
    bookingReference: "",
    unusualAttendance: false,
    landing: { zone: "Asia/Seoul" },
  });
  const scooter = shown((trip) => {
    const leg = trip.transport.flatMap((j) => j.legs).find((l) => l.id === idFor("l2"))!;
    Object.assign(leg, { pending: undefined, time: ticket("08", "03:00", "04:00"), booking: undefined });
  });
  expect(scooter("l2")).toMatchObject({
    activityNotes: "k",
    url: "https://m.test",
    booked: false,
    ticketTime: undefined,
    mismatchedBookings: [],
  });
});

test("transport whose ticket says another time carries that ticket", () => {
  const time = ticket("08", "01:00", "03:00");
  const item = shown((trip) => {
    trip.transport.flatMap((j) => j.legs).find((l) => l.id === idFor("l1"))!.booking!.ticketTime = time;
  });
  expect(item("l1")).toMatchObject({
    ticketTime: time,
    mismatchedBookings: [{ reference: "B", ticketTime: time }],
  });
});

test("the itinerary shows a stay with its booking, and a comparison without a place", () => {
  const item = shown();
  expect(item("st1")).toMatchObject({
    title: "Hotel A",
    activityId: idFor("h1"),
    notes: "s",
    booked: true,
    bookingReference: "H",
    comparing: false,
    reservedStay: { checkIn: "2027-04-02", checkOut: "2027-04-03" },
  });
  expect(item("st2")).toMatchObject({
    title: "Comparing · 2 options",
    activityId: undefined,
    location: "",
    url: "",
    region: "",
    notes: "",
    booked: false,
    comparing: true,
  });
  const other = shown((trip) => {
    trip.stays.find((s) => s.id === idFor("st1"))!.bookings[0].activityId = idFor("h2");
  });
  expect(other("st1")).toMatchObject({ booked: false, bookingReference: undefined });
});

test("the itinerary shows each option of a choice and the bookings made for them", () => {
  const item = shown();
  expect(item("v3")).toMatchObject({
    title: "Eat",
    options: [
      { id: idFor("a2"), title: "Lunch" },
      { id: idFor("a1"), title: "Museum" },
    ],
    primaryOptionId: idFor("a1"),
    booked: true,
    bookedActivityId: idFor("a2"),
    optionBookings: [{ activityId: idFor("a2") }, { activityId: idFor("a1") }],
  });
  expect(itemTitle(item("v3")!)).toBe("Museum");
  expect(itemTitle(item("v4")!)).toBe("Either");
  expect(itemTitle(item("st1")!)).toBe("Hotel A");
  expect(item("v1")).not.toHaveProperty("options");
});

test("a visit carries its ticket when that says another time", () => {
  const item = shown();
  expect(item("v1")).toMatchObject({
    notes: "vn",
    ticketZoneChosen: true,
    ticketTime: { end: { instant: "2027-04-02T05:00:00Z" } },
    mismatchedBookings: [
      { activityId: idFor("a1"), ticketTime: { end: { instant: "2027-04-02T05:00:00Z" } } },
    ],
  });
  expect(item("v2")).toMatchObject({ notes: "", mismatchedBookings: [], parentId: idFor("v1") });
  expect(item("v2")).toMatchObject({ ticketTime: undefined, ticketZoneChosen: undefined });
});

test("only a visit that someone joins or skips, or that leaves its separate plans, is marked", () => {
  const item = shown();
  expect(item("v3")).toMatchObject({ unusualAttendance: true, crossing: false });
  expect(item("v4")).toMatchObject({ unusualAttendance: true, crossing: true });
  expect(item("v1")).toMatchObject({ unusualAttendance: false, crossing: false });
});

test("Anytime items come in their order, on their day or with their parent activity", () => {
  const item = shown();
  expect(item("i1")).toMatchObject({
    notes: "x",
    date: "2027-04-03",
    agendaZone: "Asia/Tokyo",
    parentId: undefined,
    attendeeIds: [idFor("cy"), idFor("ann")],
  });
  expect(item("i2")).toMatchObject({ date: "2027-04-02", parentId: idFor("v1"), notes: "" });
  expect(item("i2")).not.toHaveProperty("agendaZone");
  const trip = everyDetail();
  const ideas = (person?: typeof me) =>
    agendaItems(trip, person).flatMap((i) => (i.kind === "idea" ? [i.id] : []));
  expect(ideas()).toEqual([idFor("i1"), idFor("i2")]);
  expect(ideas(idFor("ann"))).toEqual([idFor("i1"), idFor("i2")]);
  expect(ideas(idFor("bob"))).toEqual([idFor("i2")]);
  for (const idea of trip.dayIdeas) idea.order = 1 - idea.order;
  expect(ideas()).toEqual([idFor("i2"), idFor("i1")]);
});

test("every kind of plan has the name that travelers know it by", () => {
  const trip = everyDetail();
  const name = (id: string) => planName(trip, idFor(id));
  expect(name("st1")).toBe("Hotel A");
  expect(name("st2")).toBe("Comparing · 2 options");
  expect(name("v1")).toBe("Museum");
  expect(name("v2")).toBe("Quick");
  expect(name("v3")).toBe("Eat");
  expect(name("i2")).toBe("Lunch");
  expect(name("gone")).toBeUndefined();
});

test("a stay that is still being compared shows nothing of its first option", () => {
  const [first, second] = [idFor("a stay"), idFor("another stay")];
  const place = {
    kind: "stay",
    region: "Higashiyama",
    subRegion: "Gion",
    policyIn: "15:00",
    notes: "Ask",
  } as const;
  const activities = [first, second].map((id) => ({ ...newRow(sampleTrip, id), ...place, name: id }));
  const { stays } = saveStay(
    { ...sampleTrip, stays: [], activities: [...sampleTrip.activities, ...activities] },
    {
      ...newRow(sampleTrip, idFor("undecided")),
      options: [{ activityId: first }, { activityId: second }],
      primaryActivityId: null,
      checkIn: "2027-04-05",
      checkOut: "2027-04-06",
      bookings: [],
    },
  );
  const trip = { ...sampleTrip, stays, activities: [...sampleTrip.activities, ...activities] };
  const shown = agendaItem(trip, idFor("undecided"));
  expect(shown).toMatchObject({
    title: "Comparing · 2 options",
    comparing: true,
    region: "",
    activityNotes: "",
  });
  for (const field of ["subRegion", "policyIn", "subcategory"]) expect(shown).not.toHaveProperty(field);
});
