import { expect, test } from "vitest";
import { type Trip, travelerNames } from "../../lib/model";
import { rpc } from "../cloudFixture";
import { flyingTogether } from "../trips";
import {
  button,
  click,
  dialog,
  failNextSave,
  fill,
  gone,
  noAddWindow,
  open,
  person,
  popup,
  read,
  screen,
  visitLink,
  waitFor,
} from "./app";

const routes = (trip: Trip) =>
  trip.transport
    .flatMap(({ legs }) => legs)
    .map(({ route, travelerIds }) => [
      route.from,
      travelerIds ? travelerNames(trip, travelerIds) : "Everyone",
    ]);
const edges = () => screen.queryAllByRole("button", { name: /^Separate plans for/ });
const flights = (from: string) =>
  [...document.querySelectorAll(".ag-leg")].filter((card) => card.textContent.includes(`${from} → HND`));

async function flyFromVancouver() {
  await click("Add transport");
  await click("Flight", await popup());
  await fill("From airport", "YVR");
  await fill("To airport", "HND");
  await fill("Depart", "12:30");
  await fill("Arrive", "15:20");
  await fill("Arrival day", "2027-05-06");
  await click("Add transport", await popup());
}

test("adding your own flight makes separate plans that show the others’, and one Undo takes back both", async () => {
  await open(flyingTogether());
  failNextSave("Service is busy");
  await flyFromVancouver();
  await screen.findByText("Service is busy");
  expect(edges()).toHaveLength(0);
  await button("Traveling: Alex, Traveling");
  await click("Add to Wednesday");
  await noAddWindow();
  await screen.findByText("YVR → HND · May 5 · Separate plans");
  const apart = await read();
  expect(routes(apart)).toEqual([
    ["YEG", "Maya, Sam"],
    ["YVR", "Alex"],
  ]);
  expect(apart.separatePlans).toHaveLength(1);
  expect(edges().map((edge) => edge.getAttribute("aria-label"))).toEqual([
    "Separate plans for You · until May 6 · 3:20 PM",
    "Separate plans for You · 12:00 AM–3:20 PM",
  ]);
  expect(edges().every((edge) => edge.draggable)).toBe(false);
  expect(screen.queryByRole("button", { name: "Resize separate plans" })).toBeNull();
  expect(flights("YEG")).toHaveLength(0);
  await click(/^Separate plans for You · until/);
  await click("Maya, Sam");
  expect(flights("YEG")).not.toHaveLength(0);
  expect(flights("YVR")).toHaveLength(0);
  await click("Edit separate plans");
  const edit = await dialog("Separate plans");
  await fill("End · Tokyo time", "16:00", edit);
  await click("Save changes", edit);
  await button(/^Separate plans for .*12:00 AM–4:00 PM/);
  await click(/^Undo/);
  await button(/^Separate plans for .*12:00 AM–3:20 PM/);
  await click(/^Undo/);
  await gone(() => edges()[0] ?? null);
  await waitFor(async () => {
    const back = await read();
    expect(routes(back)).toEqual([["YEG", "Everyone"]]);
    expect(back.separatePlans).toEqual([]);
  });
});

test("the view link shows each group its own flight", async () => {
  await open(flyingTogether());
  await flyFromVancouver();
  await noAddWindow();
  await visitLink((await rpc(person.n, "change_view_link", person.id, "create"))!);
  await waitFor(() => expect(flights("YEG")).not.toHaveLength(0));
  expect(flights("YVR")).toHaveLength(0);
  await click(/^Separate plans for Group A · until/);
  await click("Group B");
  await waitFor(() => expect(flights("YVR")).not.toHaveLength(0));
  expect(flights("YEG")).toHaveLength(0);
  expect(document.body.textContent).not.toMatch(/Maya|Sam/);
});
