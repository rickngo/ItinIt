import { expect, test } from "vitest";
import { agendaItems, type ItemDraft, type ActivityId } from "../../lib/model";
import {
  addOption,
  applyItem,
  bookingFor,
  changePlaceToStay,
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
