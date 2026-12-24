import { expect, test } from "vitest";
import { agendaItems, makeRange, newRow, validateTrip } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { lisbon, plan, save } from "../trips";
import {
  button,
  card,
  click,
  dialog,
  field,
  fill,
  gone,
  newActivity,
  noPanel,
  open,
  panel,
  read,
  reload,
  says,
  screen,
  select,
  user,
  waitFor,
  within,
} from "./app";

const [monday, tuesday] = ["2027-05-05", "2027-05-06"];
const chosen = async () => {
  const input = (await field("Chosen", await panel())) as unknown as HTMLSelectElement;
  return input.selectedOptions[0].text;
};
const choices = async () => {
  const input = (await field("Chosen", await panel())) as unknown as HTMLSelectElement;
  return [...input.options].map((option) => option.text);
};
const label = async (day: string, name: string) => (await card(day, name)).getAttribute("aria-label");

test("options can stay undecided, and choosing one asks what happens to each of the others", async () => {
  await open(save(lisbon("Lunch"), "activity", "Market hall", "Garden cafe", "Riverside bistro"));
  await newActivity(monday);
  await click("More options");
  const form = await dialog("Add to itinerary");
  await fill("Name", "Group lunch", form);
  await select("Type", "Options", form);
  await fill("Start time", "12:00", form);
  await fill("End time", "13:00", form);
  for (const name of ["Market hall", "Garden cafe", "Riverside bistro"])
    await select("Add a saved activity", name, form);
  expect(await chosen()).toBe("Undecided");
  await select("Booked option", "Riverside bistro", form);
  await fill("Booking reference", "BISTRO-123", form);
  await click("Add to itinerary", form);
  await noPanel();
  await reload();
  expect(await label(monday, "Group lunch")).toMatch(/12:00–1:00 PM.*Undecided · 3 options/);

  // It moves as one plan, and stays undecided.
  await user.click(await card(monday, "Group lunch"));
  await fill("Day", tuesday, await panel());
  await click("Save changes");
  await click("Confirm move");
  await noPanel();
  await user.click(await card(tuesday, "Group lunch"));
  expect(await chosen()).toBe("Undecided");

  const review = () => dialog("Review backups");
  const choose = async () => {
    await select("Chosen", "Garden cafe", await panel());
    const kept = await field("Backup decision for Market hall", await review());
    expect((kept as unknown as HTMLSelectElement).selectedOptions[0].text).toBe("Keep as backup");
    await select("Backup decision for Riverside bistro", "Remove", await review());
    await says(review, /Booked · BISTRO-123.*Its booking details go with it/);
  };
  await choose();
  await click("Cancel", await review());
  expect(await chosen()).toBe("Undecided");
  await choose();
  await click("Confirm choice");
  await click("Save changes");
  await noPanel();
  await reload();
  expect(await label(tuesday, "Garden cafe")).toMatch(/Chosen · 1 backup/);
  await user.click(await card(tuesday, "Garden cafe"));
  expect(await choices()).toEqual(expect.arrayContaining(["Market hall", "Garden cafe"]));
  expect(await choices()).not.toContain("Riverside bistro");
  expect(within(await panel()).queryByLabelText("Booking reference")).toBeNull();
  // The one that lost is still a saved idea.
  expect((await read()).activities.map((a) => a.name)).toContain("Riverside bistro");
});

test("a booked visit can become a choice, and a new option that is declined stays saved", async () => {
  const booking = { booked: true, bookingReference: "DINNER-42" };
  await open(plan(lisbon("Dinners"), "Alfama kitchen", monday, "19:00", booking));
  await user.click(await card(monday, "Alfama kitchen,"));
  await click("Add options");
  await fill("Name", "Dinner", await panel());
  await click("Add a new option");
  await fill("Option 2", "River grill", await panel());
  await select("Chosen", "Alfama kitchen", await panel());
  await select("Backup decision for River grill", "remove", await dialog("Review backups"));
  await click("Confirm choice");
  await click("Save changes");
  await noPanel();
  await reload();
  expect(await label(monday, "Alfama kitchen,")).toMatch(/Chosen.*Booked: Alfama kitchen/);
  await user.click(await card(monday, "Alfama kitchen,"));
  expect((await field("Booking reference", await panel())).value).toBe("DINNER-42");
  expect(await choices()).toHaveLength(2);
  expect((await read()).activities.map((a) => a.name)).toContain("River grill");
});

test("a reference stays with its own option while weighing another booking", async () => {
  await open();
  await user.click(await card("2027-04-07", "Pottery studio visit"));
  await click("Add options");
  await select("Add a saved activity", "Morning coffee", await panel());
  await fill("Booking reference", "STUDIO-42", await panel());
  await select("Booked option", "Morning coffee", await panel());
  expect((await field("Booking reference")).value).toBe("");
  await select("Booked option", "Pottery studio visit", await panel());
  expect((await field("Booking reference")).value).toBe("STUDIO-42");
  await click("Save changes");
  await noPanel();
  const trip = await read();
  const booked = trip.visits.flatMap((v) => v.bookings).find((b) => b.reference === "STUDIO-42");
  expect(booked?.activityId).toBe(trip.activities.find((a) => a.name === "Pottery studio visit")!.id);
});

test("looking at another confirmation keeps both, and the calendar names what is booked", async () => {
  const trip = structuredClone(sampleTrip);
  const id = (name: string) => trip.activities.find((a) => a.name === name)!.id;
  const [studio, coffee] = [id("Pottery studio visit"), id("Morning coffee")];
  const visit = trip.visits.find((v) => v.bookings.some((b) => b.activityId === studio))!;
  visit.plan = {
    kind: "choice",
    label: "Birthday outing",
    primaryActivityId: null,
    candidateActivityIds: [studio, coffee],
  };
  visit.bookings = [
    { activityId: studio, reference: "STUDIO-42", ticketTime: visit.time },
    { activityId: coffee, reference: "CAFE-22", ticketTime: visit.time },
  ];
  validateTrip(trip);
  await open(trip);
  expect(await label("2027-04-07", "Birthday outing")).toMatch(/Booked/);
  await user.click(await card("2027-04-07", "Birthday outing"));
  await select("Booked option", "Morning coffee", await panel());
  expect((await field("Booking reference")).value).toBe("CAFE-22");
  await select("Booked option", "Pottery studio visit", await panel());
  await fill("Visit notes", "Meet after lunch");
  await click("Save changes");
  await noPanel();
  const saved = (await read()).visits.find((v) => v.id === visit.id)!;
  expect(saved.notes).toBe("Meet after lunch");
  expect(saved.bookings).toEqual(visit.bookings);
});

/** A parent activity with a booked workshop at 2 PM and a stop without a time. */
function parent() {
  const trip = lisbon("Explore Alfama");
  trip.regions.push({ ...newRow(trip, "alfama"), name: "Alfama" });
  const time = makeRange(monday, "13:00", "16:00", trip.timeZone);
  trip.activities.push({
    ...newRow(trip, "alfama-day"),
    name: "Alfama day",
    kind: "activity",
    regionId: "alfama",
  });
  trip.visits.push({
    ...newRow(trip, "parent"),
    holds: true,
    plan: { kind: "activity", activityId: "alfama-day" },
    time,
    bookings: [],
  });
  const workshop = { endTime: "14:45", parentId: "parent", booked: true };
  return plan(trip, "Tile workshop", monday, "14:00", workshop);
}

test("the question before moving a parent activity can be turned off, but never for its bookings", async () => {
  let trip = parent();
  trip = plan(trip, "Gallery tour", tuesday, "10:00");
  await open(trip);
  const move = async (from: string, to: string, time: string) => {
    await user.click(await card(from, "Alfama day"));
    const form = await dialog();
    await fill("Day", to, form);
    await fill("Start time", time, form);
    await click("Save changes", form);
    expect(await card(from, "Tile workshop,")).toBeTruthy();
  };
  await move(monday, tuesday, "14:00");
  const question = () => dialog(/parent activity/i);
  await says(question, /1 (timed )?visit/i);
  await says(question, /book/i);
  await user.click(await screen.findByLabelText(/Don.t warn me again/i));
  await click("Move");
  expect(await label(tuesday, "Tile workshop,")).toMatch(/3:00–3:45 PM/);

  await reload();
  await move(tuesday, monday, "13:00");
  await screen.findByText(/Reserved for/);
  await click("Move");
  await card(monday, "Tile workshop,");
  await noPanel();
  const booked = agendaItems(await read()).find((item) => item.title === "Tile workshop")!;
  expect(booked).toMatchObject({ date: monday, time: "14:00", parentId: "parent" });
});

test("possible stops close with Escape, a click elsewhere and their own button", async () => {
  await open();
  const toggle = await button(/suggestions for Explore Gion/i);
  const expanded = (open: boolean) =>
    waitFor(() => expect(toggle.getAttribute("aria-expanded")).toBe(String(open)));
  for (const close of [
    () => user.keyboard("{Escape}"),
    () => user.click(screen.getByRole("heading", { name: sampleTrip.title })),
    () => click("Close possible stops"),
  ]) {
    await user.click(toggle);
    await expanded(true);
    await close();
    await expanded(false);
  }
  await gone(() => screen.queryByRole("button", { name: "Close possible stops" }));
});
