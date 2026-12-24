import { expect } from "@playwright/test";
import { open, test } from "./app";
import { makeRange, newRow } from "../lib/model";
import { addTravelers, changeNight, planSeparately, saveJourney } from "../lib/planning";
import { sampleTrip } from "../lib/sampleTrip";

const travelers = ["local-traveler", "Amy", "Kai", "Rin"].map((id) => ({
  ...newRow(sampleTrip, id),
  name: id === "local-traveler" ? "You" : id,
}));
function plans() {
  const base = addTravelers(sampleTrip, travelers);
  const trip = planSeparately(base, {
    time: makeRange(base.startDate, "10:00", "14:00", base.timeZone),
    forId: "Amy",
    joining: ["Amy"],
    guests: [],
    choices: {},
    action: "take",
    keepBookings: false,
  });
  const [_, temple, lunch] = trip.visits;
  if (temple.plan.kind !== "activity" || lunch.plan.kind !== "activity") throw Error();
  temple.bookings = [{ activityId: temple.plan.activityId, reference: "TEMPLE" }];
  lunch.bookings = [{ activityId: lunch.plan.activityId, reference: "LUNCH" }];
  lunch.attendance = { include: ["Kai"], exclude: [] };
  const stay = trip.stays[0];
  stay.travelerIds = ["Amy", "Rin"];
  stay.bookings[0].reference = "HOTEL";
  trip.stays.push({
    ...stay,
    ...newRow(trip, "only-amy"),
    travelerIds: ["Amy"],
    bookings: [{ activityId: stay.activityId, reference: "ROOM" }],
  });
  const night = changeNight(trip, trip.startDate, "Amy", "No accommodation needed", "Personal note");
  const mode = trip.activities.find((a) => a.kind === "transport")!;
  const common = {
    mode,
    booked: true,
    departureZone: trip.timeZone,
    arrivalZone: trip.timeZone,
    date: trip.startDate,
    arrivalDate: trip.startDate,
  };
  return saveJourney(night, undefined, [
    {
      ...common,
      id: "one",
      time: makeRange(trip.startDate, "17:00", "18:00", trip.timeZone),
      travelerIds: ["Amy"],
      route: { from: "East", to: "Central" },
      reference: "ONE",
    },
    {
      ...common,
      id: "two",
      time: makeRange(trip.startDate, "18:30", "19:30", trip.timeZone),
      travelerIds: ["Amy", "Kai"],
      route: { from: "Central", to: "West" },
      reference: "TWO",
    },
    {
      ...common,
      id: "three",
      travelerIds: ["Amy"],
      route: { from: "West", to: "North" },
      reference: "THREE",
    },
    { ...common, id: "four", travelerIds: ["Rin"], route: { from: "North", to: "Kyoto" }, reference: "FOUR" },
  ]);
}

test("a stale deletion review in another tab refreshes the roster before allowing a new decision", async ({
  page,
  context,
}) => {
  await open(page, plans());
  const second = await context.newPage();
  await second.goto("/");
  for (const p of [second, page]) {
    await p.bringToFront();
    await p.getByRole("button", { name: "Manage travelers" }).click();
    await p
      .getByRole("group", { name: "Amy", exact: true })
      .getByRole("button", { name: "Delete traveler" })
      .click();
    const dialog = p.getByRole("dialog");
    await expect(dialog).toContainText("THREE");
    await expect(dialog).toContainText("HOTEL");
    await expect(dialog).not.toContainText("FOUR");
    await dialog.getByRole("checkbox").check();
  }
  await page.getByRole("button", { name: "Delete permanently" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await second.bringToFront();
  await second.getByRole("button", { name: "Delete permanently" }).click();
  await expect(second.getByRole("dialog").getByRole("alert")).toContainText("changed");
  await expect(second.getByRole("group", { name: "Amy", exact: true })).toHaveCount(0);
  await second.keyboard.press("Escape");
  await second.reload();
  await expect(second.locator(".board-heading .pill-choices button")).toHaveCount(4);
});
