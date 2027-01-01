import { expect, test } from "vitest";
import { rpc } from "../cloudFixture";
import { anytimeForSome } from "../trips";
import {
  button,
  click,
  dialog,
  done,
  failNextSave,
  fill,
  line,
  open,
  openLine,
  panel,
  person,
  press,
  read,
  saved,
  says,
  screen,
  tick,
  user,
  viewAs,
  visitLink,
  waitFor,
  within,
} from "./app";
import { idFor, me } from "../ids";

const row = () => document.querySelector<HTMLElement>(".ag-anytime")!;
const chips = () => [...document.querySelectorAll(".ag-anytime [data-name]")].map((name) => name.textContent);
const peopleOf = async (name: string) => {
  const { activities, dayIdeas } = await read();
  const { id } = activities.find((activity) => activity.name === name)!;
  const { placement } = dayIdeas.find((idea) => idea.activityId === id)!;
  return placement.kind === "day" ? placement.travelerIds : undefined;
};
async function openAnytime() {
  await open(anytimeForSome());
  if ((await button("Anytime")).getAttribute("aria-expanded") === "false") await click("Anytime");
}

test("an Anytime item that isn’t for you is on a friend’s itinerary, where you can join it", async () => {
  await openAnytime();
  expect(chips()).toEqual(["Buy snacks"]);
  await viewAs("Maya");
  await waitFor(() => expect(chips()).toEqual(["Morning run", "Shopping", "Buy snacks"]));
  const run = await button("Morning run", row());
  expect(run.textContent).toContain("2");
  expect(run.getAttribute("aria-description")).toContain("Maya, Sam");
  await user.click(run);
  await says(() => line("Attending"), /Maya, Sam/);
  failNextSave("Not saved");
  await click("Join", await panel());
  await waitFor(() => expect(screen.getAllByText(/Not saved/)).not.toEqual([]));
  expect(await peopleOf("Morning run")).toEqual([idFor("Maya"), idFor("Sam")]);
  await click("Join", await panel());
  await saved();
  await says(() => line("Attending"), /Everyone/);
  expect(await peopleOf("Morning run")).toBeUndefined();
});

test("Not for me takes an item off your calendar, and the open panel can bring it back", async () => {
  await openAnytime();
  await user.click(await button("Buy snacks", row()));
  await click("Not for me", await panel());
  await waitFor(() => expect(chips()).toEqual([]));
  expect(await peopleOf("Buy snacks")).toEqual([idFor("Maya"), idFor("Sam")]);
  await click("Join", await panel());
  await waitFor(() => expect(chips()).toEqual(["Buy snacks"]));
});

test("anyone can choose who an Anytime item is for, but not nobody", async () => {
  await openAnytime();
  await user.click(await button("Buy snacks", row()));
  const window = await openLine("Attending");
  for (const name of ["Alex", "Maya", "Sam"]) await tick(name, window);
  await done();
  await within(window).findByText("Select at least one traveler.");
  await tick("Alex", window);
  await done();
  await waitFor(async () => expect(await peopleOf("Buy snacks")).toEqual([me]));
  expect(within(await panel()).queryByRole("button", { name: "Not for me" })).toBeNull();
});

test("a time for an item that is only for some asks to share it, and Cancel keeps what was typed", async () => {
  await openAnytime();
  await viewAs("Maya");
  await user.click(await button("Morning run", row()));
  await openLine("Day and time");
  await fill("Start time", "15:00");
  await done();
  await click("Cancel", await dialog("Share Morning run with everyone?"));
  expect(await peopleOf("Morning run")).toEqual([idFor("Maya"), idFor("Sam")]);
  await done();
  await click("Share", await dialog("Share Morning run with everyone?"));
  await waitFor(async () => expect((await read()).visits).toHaveLength(1));
});

test("Everyone shows every Anytime item, and the names open over it", async () => {
  await openAnytime();
  await viewAs("Everyone");
  await waitFor(() => expect(chips()).toEqual(["Morning run", "Shopping", "Buy snacks"]));
  await press(await button("Morning run", row()), "{Enter}");
  await says(() => document.querySelector(".expanding-names:popover-open"), "Morning runMMayaSSam");
});

test("the view link shows the item without saying who goes", async () => {
  await open(anytimeForSome());
  await visitLink((await rpc(person.n, "change_view_link", person.id, "create"))!);
  await waitFor(() => expect(chips()).toContain("Morning run"));
  expect(document.querySelector("[data-people], .ag-people-count")).toBeNull();
  expect(document.body.textContent).not.toMatch(/Maya|Sam/);
});
