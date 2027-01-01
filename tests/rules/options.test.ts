import { expect, test } from "vitest";
import { agendaItems, type ItemDraft, type ActivityId } from "../../lib/model";
import {
  addOption,
  applyItem,
  bookingFor,
  changePlaceToStay,
  chooseOption,
  compareWith,
  dropOption,
  optionBookings,
} from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { editableItems, save } from "../trips";
import { idFor } from "../ids";

const trip = save(sampleTrip, "food", "Ramen", "Sushi");
const [ramen, sushi] = trip.activities.slice(-2).map((a) => ({ id: a.id, title: a.name }));
const coffee = agendaItems(trip).find((item) => item.title === "Morning coffee")! as ItemDraft;
const choice: ItemDraft = {
  ...addOption(addOption({ ...coffee, booked: true }, ramen!), sushi!),
  bookedActivityId: ramen!.id,
  bookingReference: "RAMEN",
  useTicketTime: true,
  optionBookings: [{ activityId: sushi!.id, reference: "SUSHI" }],
};

test("a booked plan keeps its booking on its own option when it gets others", () => {
  const start = addOption({ ...coffee, booked: true }, ramen!);
  expect(start).toMatchObject({ booked: true, bookedActivityId: coffee.activityId });
  expect(start.options).toHaveLength(2);
  expect(addOption({ ...coffee, booked: false }, ramen!)).toMatchObject({ booked: false });
  expect(addOption({ ...coffee, booked: true, activityId: undefined }, ramen!).booked).toBe(false);
});

test("each option shows its own booking, and only the opened one can take the ticket's time", () => {
  expect(bookingFor(choice, ramen!.id)).toMatchObject({ bookingReference: "RAMEN", useTicketTime: true });
  expect(bookingFor(choice, sushi!.id)).toMatchObject({ bookingReference: "SUSHI", useTicketTime: false });
  expect(bookingFor({ ...choice, useTicketTime: false }, ramen!.id).useTicketTime).toBe(false);
});

test("removing an option removes its booking and no other", () => {
  const withoutRamen = dropOption(trip, choice, ramen!.id);
  expect(withoutRamen).toMatchObject({ booked: false, bookedActivityId: undefined, useTicketTime: false });
  expect(optionBookings(withoutRamen)).toEqual([{ activityId: sushi!.id, reference: "SUSHI" }]);
  const withoutSushi = dropOption(trip, choice, sushi!.id);
  expect(withoutSushi).toMatchObject({ booked: true, bookedActivityId: ramen!.id });
  expect(optionBookings(withoutSushi).map((b) => b.reference)).toEqual(["RAMEN"]);
});

test("the last option left becomes the plan, with its own details", () => {
  const last = dropOption(trip, dropOption(trip, choice, coffee.activityId!), sushi!.id);
  expect(last).toMatchObject({
    title: "Ramen",
    activityId: ramen!.id,
    category: "food",
    booked: true,
    bookingReference: "RAMEN",
    options: undefined,
  });
});

test("a new option is saved as an activity, and a saved one isn't added twice", () => {
  const fresh = { id: idFor("udon"), title: " Udon " };
  const next = applyItem(trip, addOption(addOption({ ...coffee, booked: false }, ramen!), fresh));
  expect(next.activities).toHaveLength(trip.activities.length + 1);
  expect(next.activities.at(-1)).toMatchObject({ id: idFor("udon"), name: "Udon" });
});

test("a choice shows the chosen option's details, or the first one's until then", () => {
  const next = applyItem(trip, addOption({ ...coffee, booked: false }, ramen!));
  const shown = (primaryActivityId: ActivityId | null) => {
    const t = structuredClone(next);
    const visit = t.visits.find((v) => v.id === coffee.id)!;
    if (visit.plan.kind !== "choice") throw Error();
    visit.plan.primaryActivityId = primaryActivityId;
    return editableItems(t).find((item) => item.id === coffee.id)!;
  };
  expect(shown(null).location).toBe("Higashiyama");
  expect(shown(ramen!.id).location).toBe("");
});

test("a new reservation replaces only the one for the same place to stay", () => {
  const stay = compareWith(trip.stays[0]!, idFor("inn"));
  const both = changePlaceToStay(stay, idFor("inn"), {
    booking: { activityId: idFor("inn"), reference: "INN" },
  });
  expect(both.bookings).toEqual([...stay.bookings, { activityId: idFor("inn"), reference: "INN" }]);
  const renewed = changePlaceToStay(both, idFor("inn"), {
    booking: { activityId: idFor("inn"), reference: "NEW" },
  });
  expect(renewed.bookings.map((b) => b.reference)).toEqual([undefined, "NEW"]);
  expect(changePlaceToStay(both, idFor("inn"), { booking: null }).bookings).toEqual(stay.bookings);
  expect(both.options).toHaveLength(2);
});

test("an idea becomes a choice at nine, and a visit keeps its time", () => {
  const idea = { ...coffee, kind: "idea" as const, time: null, endTime: null };
  expect(addOption(idea as unknown as ItemDraft, ramen!)).toMatchObject({
    kind: "visit",
    time: "09:00",
    endTime: "10:00",
    primaryOptionId: null,
  });
  const two = addOption(coffee, ramen!);
  expect(two).toMatchObject({ time: coffee.time, endTime: coffee.endTime });
  expect(two.options!.map((o) => o.title)).toEqual(["Morning coffee", "Ramen"]);
  expect(addOption({ ...coffee, activityId: undefined }, ramen!).options).toEqual([ramen]);
  expect(addOption(two, sushi!).options).toEqual([...two.options!, sushi]);
});

test("an option can be chosen, and its choice goes with it", () => {
  expect(chooseOption(choice, sushi!.id).primaryOptionId).toBe(sushi!.id);
  expect(chooseOption(choice).primaryOptionId).toBeNull();
  const chosen = chooseOption(choice, sushi!.id);
  expect(chosen.options).toBe(choice.options);
  expect(dropOption(trip, chosen, ramen!.id).primaryOptionId).toBe(sushi!.id);
  expect(dropOption(trip, chosen, sushi!.id).primaryOptionId).toBeNull();
});

test("the booking of an option keeps its own zone, and is listed once", () => {
  const ticketTime = { ...coffee.ticketTime!, ...trip.visits[0]!.time };
  const chosen = { ...choice, ticketTime, ticketZoneChosen: true as const };
  const [first, ...others] = optionBookings(chosen);
  expect(first).toEqual({ activityId: ramen!.id, reference: "RAMEN", ticketTime, zoneChosen: true });
  expect(others).toHaveLength(1);
  expect(optionBookings({ ...choice, optionBookings: optionBookings(choice) })).toHaveLength(2);
  expect(optionBookings({ ...choice, optionBookings: undefined })).toHaveLength(1);
  expect(optionBookings(choice)[0]!.zoneChosen).toBeUndefined();
  const opened = bookingFor(chosen, sushi!.id);
  expect(opened).toMatchObject({ booked: true, bookedActivityId: sushi!.id });
  expect(opened.optionBookings!.map((b) => b.reference)).toEqual(["RAMEN"]);
  const back = bookingFor(opened, ramen!.id);
  expect(back).toMatchObject({ ticketTime, ticketZoneChosen: true });
  expect(back.optionBookings!.map((b) => b.reference)).toEqual(["SUSHI"]);
  const none = bookingFor(choice, coffee.activityId!);
  expect(none).toMatchObject({ booked: false, bookedActivityId: undefined, bookingReference: undefined });
  expect(none.optionBookings!.map((b) => b.reference)).toEqual(["RAMEN", "SUSHI"]);
});

test("the last option left is booked only when it was the booked one", () => {
  const two = addOption({ ...coffee, booked: true }, ramen!);
  expect(dropOption(trip, two, coffee.activityId!)).toMatchObject({
    title: "Ramen",
    category: "food",
    booked: false,
  });
  const fresh = { id: idFor("udon"), title: "Udon" };
  const unsaved = dropOption(trip, addOption(coffee, fresh), coffee.activityId!);
  expect(unsaved).toMatchObject({ title: "Udon", activityId: undefined, category: coffee.category });
  expect(unsaved.subcategory).toBeUndefined();
  expect(dropOption(trip, addOption({ ...coffee, booked: false }, ramen!), ramen!.id)).toMatchObject({
    title: "Morning coffee",
    subcategory: "Café",
    booked: false,
  });
  const nothing = dropOption(trip, { ...coffee, booked: false, options: [ramen!] }, ramen!.id);
  expect(nothing).toMatchObject({ title: "Morning coffee", booked: false, activityId: undefined });
});
