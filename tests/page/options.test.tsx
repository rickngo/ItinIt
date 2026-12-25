import { expect, test } from "vitest";
import { agendaItems, makeRange, newRow, validateTrip } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { lisbon, plan, save } from "../trips";
import {
  button,
  card,
  change,
  click,
  dialog,
  done,
  field,
  fill,
  gone,
  line,
  newActivity,
  noPanel,
  noWindow,
  open,
  openLine,
  panel,
  read,
  reload,
  says,
  screen,
  user,
  waitFor,
  within,
} from "./app";

const [monday, tuesday] = ["2027-05-05", "2027-05-06"];
const detail = () => document.querySelector<HTMLElement>(".detail-window")!;
/** The options in the open panel, with the chosen one. */
const listed = async () => within(await panel()).getByRole("list", { name: "Options" });
const choices = async () =>
  within(await listed())
    .getAllByRole("button", { name: /^Choose / })
    .map((circle) => circle.getAttribute("aria-label")!.replace("Choose ", ""));
const chosen = async () =>
  within(await listed())
    .queryByRole("button", { pressed: true, name: /^Choose / })
    ?.getAttribute("aria-label")
    ?.replace("Choose ", "");
const openOption = async (name: string) => click(RegExp("^" + name), await listed());
const back = async () => click(/^Choosing between: /, await panel());
async function addOption(name: string) {
  await click("Add an option", await panel());
  await fill("Option", name, detail());
  await done();
  await noWindow();
}
const label = async (day: string, name: string) => (await card(day, name)).getAttribute("aria-label");

test("options can stay undecided, and choosing one keeps the others as backups", async () => {
  await open(save(lisbon("Lunch"), "activity", "Market hall", "Garden cafe", "Riverside bistro"));
  await newActivity(monday);
  await click("Add options");
  await fill("Option", "Market hall", detail());
  await fill("Name of the choice", "Group lunch", detail());
  await done();
  await noWindow();
  for (const name of ["Garden cafe", "Riverside bistro"]) await addOption(name);
  expect(await choices()).toEqual(["Market hall", "Garden cafe", "Riverside bistro"]);
  expect(await chosen()).toBeUndefined();
  await change("Day and time", { "Start time": "12:00", "End time": "13:00" });
  await openOption("Riverside bistro");
  await change("Booking", { "Confirmation number": "BISTRO-123" });
  await back();
  await click(/^Add to /, (await panel()).querySelector("footer")!);
  await noPanel();
  await reload();
  expect(await label(monday, "Group lunch")).toMatch(/12:00–1:00 PM.*Undecided · 3 options/);

  // It moves as one plan, and stays undecided.
  await user.click(await card(monday, "Group lunch"));
  await change("Day and time", { Day: tuesday });
  await click("Confirm move");
  await noWindow();
  await card(tuesday, "Group lunch");
  expect(await chosen()).toBeUndefined();

  // The circle chooses, and leaves the panel where it is.
  await click("Choose Garden cafe", await panel());
  await waitFor(async () => expect(await chosen()).toBe("Garden cafe"));
  expect(await label(tuesday, "Garden cafe")).toMatch(/Chosen · 2 backups.*Riverside bistro/);
  await click("Choose Garden cafe", await panel());
  await waitFor(async () => expect(await chosen()).toBeUndefined());

  // Only a booking asks before its option goes.
  await openOption("Riverside bistro");
  await click("Remove from options", await panel());
  const question = () => dialog(/^Remove Riverside bistro/);
  await says(question, /Booked · BISTRO-123.*Its booking details go with it/);
  await click("Remove", await question());
  await waitFor(async () => expect(await choices()).toEqual(["Market hall", "Garden cafe"]));

  // The last one left is what the visit is to.
  await openOption("Market hall");
  await click("Remove from options", await panel());
  await button("Add options", await panel());
  await reload();
  expect(await label(tuesday, "Garden cafe")).not.toMatch(/Chosen|Undecided|Booked/);
  expect((await read()).activities.map((a) => a.name)).toEqual(
    expect.arrayContaining(["Market hall", "Riverside bistro"]),
  );
});

test("a booked visit can become a choice and keeps its booking", async () => {
  const booking = { booked: true, bookingReference: "DINNER-42" };
  await open(plan(lisbon("Dinners"), "Alfama kitchen", monday, "19:00", booking));
  await user.click(await card(monday, "Alfama kitchen,"));
  await click("Add options");
  await fill("Option", "River grill", detail());
  await fill("Name of the choice", "Dinner", detail());
  await done();
  await noWindow();
  await click("Choose Alfama kitchen", await panel());
  await waitFor(async () => expect(await chosen()).toBe("Alfama kitchen"));
  await reload();
  expect(await label(monday, "Alfama kitchen,")).toMatch(/Chosen.*Booked: Alfama kitchen/);
  await user.click(await card(monday, "Alfama kitchen,"));
  await openOption("Alfama kitchen");
  await says(() => line("Booking"), /Booked.*DINNER-42/);
  await back();
  // A new option has the same details as any other activity.
  await openOption("River grill");
  await change("Address", { Address: "Rua do Ouro 1" });
  await back();
  await openOption("River grill");
  await click("Remove from options", await panel());
  await says(() => line("Booking"), /Booked.*DINNER-42/);
  await waitFor(async () => {
    const trip = await read();
    expect(trip.activities.find((a) => a.name === "River grill")?.address).toBe("Rua do Ouro 1");
    expect(trip.visits[0]!.plan.kind).toBe("activity");
    expect(trip.visits[0]!.bookings).toMatchObject([{ reference: "DINNER-42" }]);
  });
});

test("each option keeps its own confirmation", async () => {
  await open();
  await user.click(await card("2027-04-07", "Pottery studio visit"));
  await click("Add options");
  await fill("Option", "Morning coffee", detail());
  await done();
  await noWindow();
  await card("2027-04-07", "Choosing a plan");
  await openOption("Pottery studio visit");
  await change("Booking", { "Confirmation number": "STUDIO-42" });
  await noWindow();
  await back();
  await openOption("Morning coffee");
  expect((await line("Booking")).textContent).toBe("Add booking");
  await change("Booking", { "Confirmation number": "CAFE-22" });
  await noWindow();
  await waitFor(async () => {
    const trip = await read();
    const name = (id: string) => trip.activities.find((a) => a.id === id)!.name;
    const booked = trip.visits.find((v) => v.plan.kind === "choice")!.bookings;
    expect(Object.fromEntries(booked.map((b) => [name(b.activityId), b.reference]))).toEqual({
      "Pottery studio visit": "STUDIO-42",
      "Morning coffee": "CAFE-22",
    });
  });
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
  await openOption("Morning coffee");
  await openLine("Booking");
  expect((await field("Confirmation number")).value).toBe("CAFE-22");
  await user.keyboard("{Escape}");
  await noWindow();
  await back();
  await change("Notes", { Notes: "Meet after lunch" });
  await noWindow();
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
    await change("Day and time", { Day: to, "Start time": time });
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
  await noWindow();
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
