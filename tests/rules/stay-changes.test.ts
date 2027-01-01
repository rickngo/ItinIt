import { expect, test } from "vitest";
import { type ActivityDraft, newRow, type Stay, type Trip } from "../../lib/model";
import {
  changeNight,
  changeNights,
  changePlaceToStay,
  choosePlaceToStay,
  compareWith,
  dropPlaceToStay,
  optionOf,
  saveStay,
} from "../../lib/planning";
import { blankItem } from "../../components/ui/items";
import { idFor, me } from "../ids";
import { lisbon, save, sleepingApart } from "../trips";

const trip = save(lisbon("Stays"), "stay", "Casa Azul", "Pensão Lua", "Hotel Sol");
const [azul, lua, sol] = trip.activities.map((a) => a.id);
const dates = { checkIn: "2027-05-05", checkOut: "2027-05-07" };
const quote = { amount: 90, currency: "EUR", fees: "included", basis: "nightly", dates } as const;
const booked = { activityId: azul, reference: "AZUL" };
const stay: Stay = {
  ...newRow(trip),
  ...dates,
  options: [{ activityId: azul }, { activityId: lua }],
  primaryActivityId: azul,
  bookings: [booked],
};

test("a change to one place to stay leaves the others, and keeps the booking unless it is given", () => {
  const priced = changePlaceToStay(stay, lua, { quote });
  expect(priced.options).toEqual([{ activityId: azul }, { activityId: lua, quote }]);
  expect(priced.bookings).toEqual([booked]);
  expect(optionOf(priced, lua).quote).toEqual(quote);
  expect(optionOf(priced, azul).quote).toBeUndefined();
  expect(changePlaceToStay(stay, azul, { booking: null }).bookings).toEqual([]);
});

test("another place to stay joins with its price, or without one", () => {
  expect(compareWith(stay, sol, quote).options.at(-1)).toEqual({ activityId: sol, quote });
  expect(compareWith(stay, sol).options.at(-1)).toEqual({ activityId: sol });
  expect(compareWith(stay, sol).options).toHaveLength(3);
});

test("dropping a place to stay drops its booking, and the last one left is chosen", () => {
  const three = compareWith(stay, sol);
  expect(dropPlaceToStay(three, lua)).toEqual({
    ...stay,
    options: [{ activityId: azul }, { activityId: sol }],
  });
  const undecided = dropPlaceToStay(three, azul);
  expect(undecided).toMatchObject({ primaryActivityId: null, bookings: [], checkIn: dates.checkIn });
  expect(dropPlaceToStay(choosePlaceToStay(three), lua).primaryActivityId).toBeNull();
  expect(dropPlaceToStay(undecided, sol)).toMatchObject({
    options: [{ activityId: lua }],
    primaryActivityId: lua,
  });
});

test("each booking remembers the dates it was made for", () => {
  const moved = { checkIn: "2027-05-06", checkOut: "2027-05-08" };
  const first = saveStay(trip, { ...stay, primaryActivityId: null });
  expect(first.stays[0].bookings[0].reserved).toEqual(dates);
  const both = saveStay(first, {
    ...first.stays[0],
    ...moved,
    bookings: [...first.stays[0].bookings, { activityId: lua }],
  });
  expect(both.stays[0].bookings.map((b) => b.reserved)).toEqual([dates, moved]);
  const second: Stay = { ...stay, ...newRow(trip), checkIn: "2027-05-07", checkOut: "2027-05-08" };
  const other = saveStay(first, second);
  expect(other.stays.map((s) => s.id)).toEqual([stay.id, second.id]);
  expect(saveStay(other, { ...other.stays[1], notes: "Late" }).stays.map((s) => s.notes)).toEqual([
    undefined,
    "Late",
  ]);
  const old = structuredClone(first);
  delete old.stays[0].bookings[0].reserved;
  expect(saveStay(old, { ...old.stays[0], ...moved }).stays[0].bookings[0].reserved).toEqual(dates);
});

test("a new place to stay needs a name", () => {
  const unnamed = { ...blankItem("2027-05-05", null, "stay"), title: "  " } as ActivityDraft;
  const at = { ...stay, options: [{ activityId: unnamed.id }], primaryActivityId: unnamed.id, bookings: [] };
  expect(() => saveStay(trip, at, [unnamed])).toThrow("Enter a place to stay or choose a saved one.");
  expect(saveStay(trip, at, [{ ...unnamed, title: " Casa Nova " }]).activities.at(-1)!.name).toBe(
    "Casa Nova",
  );
});

test("a night keeps one status for each traveler and one for everyone", () => {
  const day = "2027-04-08";
  const shown = (t: Trip) => t.nightOverrides.map((n) => [n.day, n.travelerId, n.status, n.reason]);
  const everyone = changeNights(sleepingApart(), day, [], "No stay needed", "  Night train ");
  expect(shown(everyone)).toEqual([[day, undefined, "No stay needed", "Night train"]]);
  const mine = changeNight(everyone, day, me, "No stay needed", " ");
  const next = changeNight(mine, "2027-04-09", me, "No stay needed");
  expect(shown(next)).toEqual([
    [day, undefined, "No stay needed", "Night train"],
    [day, me, "No stay needed", undefined],
    ["2027-04-09", me, "No stay needed", undefined],
  ]);
  const again = changeNight(next, day, me, "No stay needed", "Camping");
  expect(shown(again).filter(([, who]) => who === me)).toHaveLength(2);
  expect(again.nightOverrides.find((n) => n.reason === "Camping")!.id).toBe(next.nightOverrides[1].id);
  expect(shown(changeNight(again, day, me))).toEqual([
    [day, undefined, "No stay needed", "Night train"],
    ["2027-04-09", me, "No stay needed", undefined],
  ]);
  expect(changeNights(everyone, day, [me, idFor("Sam")], "No stay needed").nightOverrides).toHaveLength(3);
});
