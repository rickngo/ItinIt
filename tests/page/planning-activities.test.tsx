import { expect, test } from "vitest";
import { sampleTrip } from "../../lib/sampleTrip";
import { lisbon, manyRegions } from "../trips";
import {
  button,
  card,
  change,
  click,
  field,
  fill,
  focused,
  line,
  noPanel,
  open,
  moreDetails,
  openRow,
  panel,
  popup,
  press,
  quick,
  read,
  says,
  screen,
  select,
  travelBy,
  user,
  visitNotes,
  waitFor,
  within,
} from "./app";

test("a day's plus and free time both offer saved activities, and plan the chosen one there", async () => {
  await open();
  const planned = async (from: string, name: string) => {
    await click(from);
    const choices = await popup();
    await fill("Search saved activities", name, choices);
    expect(within(choices).getAllByRole("button")).toHaveLength(3);
    await click(RegExp("^" + name), choices);
    await waitFor(() => expect(choices.isConnected).toBe(false));
  };
  await planned("Add an activity on 2027-04-07", "Kyoto Railway Museum");
  await planned("Choose activity on 2027-04-05 at 11:30 AM · 1h gap", "Evening on the Kamo River");
  const { activities, dayIdeas, visits } = await read();
  const id = (name: string) => activities.find((a) => a.name === name)!.id;
  const idea = dayIdeas.find((i) => i.activityId === id("Kyoto Railway Museum"));
  expect(idea?.placement).toEqual({ kind: "day", date: "2027-04-07" });
  const visit = visits.find(
    (v) => "activityId" in v.plan && v.plan.activityId === id("Evening on the Kamo River"),
  );
  expect(visit?.time.start.instant).toBe("2027-04-05T02:30:00Z");
});

test("free time opens by keyboard, nearby areas first, and Escape gives the cursor back", async () => {
  await open(manyRegions(sampleTrip));
  const gap = await button("Choose activity on 2027-04-05 at 11:30 AM · 1h gap");
  await press(gap, "{Enter}");
  await focused(await button("New activity", await popup()));
  await user.keyboard("{ArrowDown}");
  await focused(await field("Search saved activities"));
  const areas = within(await popup()).getAllByRole("heading");
  expect(areas[0].textContent).toBe("Higashiyama");
  await user.keyboard("{Escape}");
  await focused(gap);
  await click("New activity on 2027-04-05 at 11:30 AM");
  await click("More details", await popup());
  await says(() => line("Day and time"), /11:30 AM/);
});

test("transport in free time suggests the places before and after it, and they can be changed", async () => {
  await open();
  await click("List");
  await click("Add transport on 2027-04-05 at 11:30 AM");
  await moreDetails();
  await says(() => line("Day and time"), /11:30 AM/);
  await says(() => line("From and to"), /Higashiyama.*Downtown Kyoto/);
  await travelBy("Walk");
  await change("From and to", { To: "Market entrance" });
  await change("Day and time", { "Duration (min)": "50" });
  await click("Add to Monday");
  await button("Choose activity on 2027-04-05 at 12:20 PM · 10m gap");
  await card("2027-04-05", "Walk, .*Higashiyama → Market entrance");
});

test("website links open from the activity and its visits", async () => {
  await open();
  await click("Activities");
  await openRow("Kiyomizu");
  await change("Website", { Website: "https://example.com/temple" });
  const link = async () =>
    (await within(await panel()).findByRole("link", { name: /website/i })).getAttribute("href");
  expect(await link()).toBe("https://example.com/temple");
  await click(/^Open visit/, await panel());
  expect(await link()).toBe("https://example.com/temple");
});

test("the Library searches across types and offers what each type can create", async () => {
  await open();
  const library = screen.getByRole("complementary", { name: "Planning sidebar" });
  await select("Library type", "all");
  const search = within(library).getByRole("textbox");
  const look = async (text: string) => {
    await user.clear(search);
    await user.type(search, text);
  };
  for (const name of ["Kyoto Railway Museum", "Hana House", "Kyoto Station → Arashiyama"]) {
    await look(name);
    await within(library).findByText(name);
  }
  await look("Nonexistent");
  await within(library).findByText("No matching items.");
  await user.clear(search);
  const create = await button("New", library);
  await user.click(create);
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("button", { name: "New place to stay" })).toBeNull();
  await user.click(create);
  await click("New place to stay", library);
  await field("Name", await popup());
  await user.keyboard("{Escape}");
  await select("Library type", "transport");
  await click("Add transport", library);
  await field("From", await popup());
});

test("groups in the Library open and close on their own", async () => {
  await open();
  const group = (name: string) =>
    [...document.querySelectorAll<HTMLDetailsElement>("#planning-sidebar details")].find((d) =>
      d.querySelector("summary")!.textContent!.startsWith(name),
    )!;
  const states = () => ["Unplanned", "Anytime", "Scheduled"].map((name) => group(name).open);
  expect(states()).toEqual([true, false, false]);
  await user.click(group("Scheduled").querySelector("summary")!);
  await user.click(group("Unplanned").querySelector("summary")!);
  await user.click(group("Anytime").querySelector("summary")!);
  expect(states()).toEqual([false, true, true]);
  within(group("Scheduled")).getByText("Kiyomizu-dera");
  await user.click(group("Anytime").querySelector("summary")!);
  await user.type(screen.getByRole("textbox", { name: "Search activities" }), "a");
  expect(group("Anytime").open).toBe(true);
});

test("the plus schedules the activity that was clicked, also when another has its name", async () => {
  await open();
  await quick("Print studio");
  await quick("Print studio");
  const twins = (await read()).activities.filter((a) => a.name === "Print studio");
  expect(twins).toHaveLength(2);
  for (const twin of twins.toReversed()) {
    const entry = document.querySelector<HTMLElement>(`#planning-sidebar [data-activity="${twin.id}"]`)!;
    await click("Schedule Print studio", entry);
    await fill("Day", "2027-04-06");
    await user.click(await panel());
    await change("Notes", { [visitNotes]: twin.id });
    await click("Add to Tuesday");
    await noPanel();
  }
  const ideas = (await read()).dayIdeas.filter((idea) => idea.notes);
  expect(ideas.map((idea) => idea.activityId)).toEqual(ideas.map((idea) => idea.notes));
  expect(new Set(ideas.map((idea) => idea.activityId)).size).toBe(2);
});

test("a visit moves by keyboard, with its fields", async () => {
  await open();
  await press(await card("2027-04-05", "Morning coffee,"), "{Enter}");
  await press(await line("Day and time"), "{Enter}");
  await fill("Day", "2027-04-07");
  await fill("Start time", "17:00");
  expect((await field("End time")).value).toBe("18:00");
  await user.keyboard("{Enter}");
  const moved = await card("2027-04-07", "Morning coffee,");
  expect(moved.getAttribute("aria-label")).toMatch(/5:00–6:00 PM/);
  expect((await read()).visits).toHaveLength(sampleTrip.visits.length);
});

test("the plus keeps a new activity apart from the saved ones, and what was typed isn't lost", async () => {
  await open();
  await click("Add an activity on 2027-04-07");
  const window = await popup();
  await fill("Search saved activities", "Kiyo", window);
  await button(/^Kiyomizu-dera/, window);
  await click("New activity", window);
  expect((await field("Name", window)).value).toBe("Kiyo");
  await fill("Name", "Lantern walk", window);
  await click("Saved activities", window);
  await button(/^Kiyomizu-dera/, window);
  await click("New activity", window);
  expect((await field("Name", window)).value).toBe("Lantern walk");
  await user.keyboard("{Escape}");
  await click("Resume");
  expect((await field("Name", await panel())).value).toBe("Lantern walk");
});

test("the plus goes straight to a new activity when nothing is saved, and asks for a name", async () => {
  await open(lisbon("Lisbon with friends"));
  await click("Add an activity on 2027-05-05");
  const window = await popup();
  await focused(await field("Name", window));
  await click("Add to Wednesday", window);
  await says(async () => within(window).findByRole("alert"), "Enter a name.");
  expect((await read()).activities).toHaveLength(0);
});
