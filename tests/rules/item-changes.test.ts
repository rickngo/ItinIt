import { expect, test } from "vitest";
import {
  agendaItem,
  agendaItems,
  clockFields,
  type ItemDraft,
  makeRange,
  type Trip,
  type VisitItem,
} from "../../lib/model";
import { applyItem } from "../../lib/planning";
import { blankItem } from "../../components/ui/items";
import { everyDetail } from "../everyDetail";
import { idFor, me } from "../ids";
import { lisbon, plan, save } from "../trips";

const draftOf = (trip: Trip, id: string): ItemDraft => {
  const item = agendaItems(trip).find((i) => i.id === idFor(id))!;
  if (item.kind === "leg") throw Error("A leg has no draft.");
  return item;
};
const edited = (trip: Trip, id: string, fields: Partial<ItemDraft>) =>
  applyItem(trip, { ...draftOf(trip, id), ...fields });
const visit = (trip: Trip, id: string) => trip.visits.find((v) => v.id === idFor(id))!;

test("an edit that can’t be planned says why", () => {
  const trip = everyDetail();
  const edit = (id: string, fields: Partial<ItemDraft>) => () => edited(trip, id, fields);
  expect(edit("v1", { time: null })).toThrow("Give a parent activity a start and an end.");
  expect(edit("v4", { holds: true })).toThrow(
    "Share this visit with everyone before making it a parent activity.",
  );
  expect(edit("v3", { time: null })).toThrow("Keep a time for this booking or remove the booking first.");
  expect(edit("st1", {})).toThrow("Open the stay to edit its dates and reservations.");
  expect(edit("v3", { options: [{ id: idFor("new"), title: " " }] })).toThrow("Name each option.");
});

test("an edit keeps what it doesn’t change: the plan, who goes and every booking", () => {
  const trip = everyDetail();
  for (const id of ["v1", "v3", "v4"]) {
    const saved = visit(edited(trip, id, { notes: "New" }), id);
    const old = visit(trip, id);
    expect(saved.pathId).toBe(old.pathId);
    expect(saved).toMatchObject({
      attendance: old.attendance,
      time: old.time,
      plan: old.plan,
      notes: "New",
    });
    expect(saved.bookings.map((b) => b.activityId)).toEqual(old.bookings.map((b) => b.activityId));
  }
  const shared = visit(edited(trip, "v3", { pathId: null }), "v3");
  expect(shared.pathId).toBeUndefined();
  expect(shared.attendance).toBeUndefined();
  const other = visit(edited(trip, "v3", { pathId: idFor("p2") }), "v3");
  expect(other).toMatchObject({ pathId: idFor("p2") });
  expect(other.attendance).toBeUndefined();
});

test("a booking keeps the time on its ticket when the visit moves", () => {
  const trip = everyDetail();
  const moved = visit(edited(trip, "v1", { time: "10:00", endTime: "16:00" }), "v1");
  expect(clockFields(moved.time)).toMatchObject({ time: "10:00", endTime: "16:00" });
  expect(moved.bookings).toMatchObject([
    { reference: "R1", zoneChosen: true, ticketTime: visit(trip, "v1").bookings[0].ticketTime },
  ]);
  const eat = visit(edited(trip, "v3", { time: "14:00", endTime: "15:00" }), "v3");
  expect(eat.bookings.map((b) => b.ticketTime)).toEqual([visit(trip, "v3").time, visit(trip, "v3").time]);
  const fewer = visit(
    edited(trip, "v3", { optionBookings: [{ activityId: idFor("gone") }, { activityId: idFor("a1") }] }),
    "v3",
  );
  expect(fewer.bookings.map((b) => b.activityId)).toEqual([idFor("a2"), idFor("a1")]);
});

test("a visit can follow the time on its ticket", () => {
  const trip = everyDetail();
  const ticketTime = makeRange("2027-04-02", "12:00", "13:00", "Asia/Tokyo");
  const followed = visit(edited(trip, "v1", { useTicketTime: true, ticketTime }), "v1");
  expect(followed.time).toMatchObject({ start: ticketTime.start, end: ticketTime.end });
  expect(followed.bookings[0].ticketTime).toMatchObject({ start: ticketTime.start });
});

test("a parent activity takes what it holds along, and lets go of it when it ends", () => {
  const trip = everyDetail();
  const later = edited(trip, "v1", { time: "10:00", endTime: "16:00" });
  expect(clockFields(visit(later, "v2").time).time).toBe("11:00");
  const keep = edited(trip, "v1", { holds: undefined });
  expect(visit(keep, "v2").parentId).toBeUndefined();
  expect(keep.dayIdeas.find((i) => i.id === idFor("i2"))!.placement).toMatchObject({
    kind: "day",
    date: "2027-04-02",
  });
  expect(keep.dayIdeas.find((i) => i.id === idFor("i1"))).toEqual(
    trip.dayIdeas.find((i) => i.id === idFor("i1")),
  );
  const unplan = edited(trip, "v1", { holds: undefined, inside: "unplan" });
  expect(unplan.visits.map((v) => v.id).toSorted()).toEqual(trip.visits.map((v) => v.id).toSorted());
  expect(unplan.dayIdeas.map((i) => i.id)).toEqual([idFor("i1")]);
});

test("new options are saved as activities of the same type and region", () => {
  const base = plan(save(lisbon("Choices"), "food", "Cafe"), "Lunch", "2027-05-05", "12:00", {
    category: "food",
    region: "Alfama",
    options: [
      { id: idFor("fish"), title: " Fish " },
      { id: idFor("rice"), title: "Rice" },
    ],
    primaryOptionId: idFor("rice"),
  });
  expect(base.activities.map((a) => a.name)).toEqual(["Cafe", "Fish", "Rice"]);
  expect(base.activities[1]).toMatchObject({ kind: "food", region: "Alfama" });
  expect(base.visits[0].plan).toMatchObject({ label: "Lunch", primaryActivityId: idFor("rice") });
});

test("a stay added as booked has a booking, and an Anytime item knows who it is for", () => {
  const trip = lisbon("Stay");
  const hotel = { ...blankItem("2027-05-05", null, "stay"), title: "Inn" };
  const booked = applyItem(trip, { ...hotel, booked: true, bookingReference: "X9" });
  expect(booked.stays[0].bookings).toEqual([
    {
      activityId: booked.stays[0].primaryActivityId,
      reference: "X9",
      reserved: { checkIn: "2027-05-05", checkOut: "2027-05-06" },
    },
  ]);
  expect(applyItem(trip, hotel).stays[0]).toMatchObject({ bookings: [], checkOut: "2027-05-06" });
  const people = everyDetail();
  const draft = { ...blankItem("2027-04-03", null, "activity"), title: "Swim", attendeeIds: [me] };
  const placed = (fields: Partial<ItemDraft>) =>
    applyItem(people, { ...draft, ...fields }).dayIdeas.at(-1)!.placement;
  expect(placed({})).toMatchObject({ travelerIds: [me] });
  expect(placed({ pathId: null })).toMatchObject({ travelerIds: undefined });
  expect(placed({ attendeeIds: people.travelers.map((t) => t.id) })).toMatchObject({
    travelerIds: undefined,
  });
});

test("a new visit during separate plans joins the plan of the traveler it is added for", () => {
  const trip = everyDetail();
  const add = (fields: Partial<ItemDraft>, person = me) => {
    const draft = { ...blankItem("2027-04-05", "13:00", "activity"), title: "Tea", ...fields };
    return applyItem(trip, draft, person).visits.at(-1)!.pathId;
  };
  expect(add({})).toBe(idFor("p1"));
  expect(add({}, idFor("bob"))).toBe(idFor("p2"));
  expect(add({ pathId: null })).toBeUndefined();
  expect(add({ holds: true })).toBeUndefined();
  expect(() => add({ pathId: idFor("gone") })).toThrow("This path is no longer available.");
});

test("a visit with options keeps every booking that an edit doesn’t mention", () => {
  const trip = everyDetail();
  const bookings = [{ activityId: idFor("a1"), reference: "ONE" }, { activityId: idFor("a2") }];
  visit(trip, "v4").bookings = bookings;
  const { optionBookings: _, bookedActivityId: __, ...rest } = agendaItem(trip, idFor("v4")) as VisitItem;
  const next = applyItem(trip, { ...rest, notes: "Changed" });
  const ids = (t: Trip) => t.visits.find((v) => v.id === idFor("v4"))!.bookings.map((b) => b.activityId);
  expect(ids(next).toSorted()).toEqual(ids(trip).toSorted());
});
