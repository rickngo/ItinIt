import { expect, test } from "vitest";
import { regionNames } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { lisbon, manyRegions, save } from "../trips";
import {
  button,
  change,
  choose,
  click,
  dialog,
  done,
  field,
  fill,
  fireEvent,
  focused,
  gone,
  intercept,
  line,
  noPanel,
  open,
  openLine,
  openRow,
  panel,
  popup,
  quick,
  read,
  reload,
  row,
  says,
  screen,
  select,
  user,
  waitFor,
  within,
} from "./app";

const rows = () => [...document.querySelectorAll<HTMLElement>(".activity-row")];
const names = () => rows().map((r) => r.querySelector(".activity-title strong")!.textContent);
const groups = () => [...document.querySelectorAll<HTMLElement>(".activity-group button")];
const search = (text: string) => fill("Search activities", text);
const sorted = (name: string) => button("Sort by " + name);
const shows = (name: string) =>
  waitFor(async () => void (await within(await panel()).findByRole("heading", { name })));
const selected = () => rows().filter((r) => r.dataset.selected === "true").length;
async function start(trip = sampleTrip) {
  await open(trip);
  await click("Activities");
}
async function foldAll(action: "Expand all" | "Collapse all") {
  await click(/^Group/);
  await click(action);
  await user.keyboard("{Escape}");
}
async function filter(facet: string, ...choices: string[]) {
  await click(/^Filter/);
  await user.click(await within(await popup()).findByRole("tab", { name: RegExp("^" + facet) }));
  for (const name of choices) await user.click(await within(await popup()).findByRole("checkbox", { name }));
  await user.keyboard("{Escape}");
}

test("groups, folds and search show the matching activities, and the grouping is remembered", async () => {
  await start(manyRegions(sampleTrip));
  await choose("Group", "Region");
  expect(groups()[0].textContent).toBe("Arashiyama 3");
  expect(groups().at(-1)!.textContent).toMatch(/Unassigned/);
  await sorted("Subregion");
  await foldAll("Collapse all");
  expect(rows()).toHaveLength(0);
  await search("Higashiyama");
  await waitFor(() => expect(rows()).toHaveLength(3));
  expect(groups()).toHaveLength(0);
  await search("");
  await waitFor(() => expect(rows()).toHaveLength(0));
  await foldAll("Expand all");
  await click("Card view");
  expect(rows()).toHaveLength(18);
  await choose("Group", "Category");
  await click("Stays");
  await click("Activities");
  await button("Group: Category");
  await reload();
  await click("Activities");
  await button("Group: Category");
});

test("one region offers no grouping by region, and leaves the saved choice for other trips", async () => {
  const trip = structuredClone(sampleTrip);
  for (const a of trip.activities) if (["activity", "food"].includes(a.kind)) a.region = "Kyoto";
  localStorage.setItem("itinit.group.activities.device", "region");
  await start(trip);
  await click("Group");
  expect(within(await popup()).queryByRole("radio", { name: "Region" })).toBeNull();
  expect(groups()).toHaveLength(0);
  expect(localStorage.getItem("itinit.group.activities.device")).toBe("region");
});

test("Select all takes only the rows that are shown", async () => {
  await start(manyRegions(sampleTrip));
  await choose("Group", "Region");
  await foldAll("Collapse all");
  await user.click(groups()[0]);
  await click("Select", document.querySelector<HTMLElement>(".activity-collection")!);
  await click("Select all shown");
  await screen.findByText("3 selected");
  await user.click(groups()[0]);
  expect(await button("Edit activities")).toHaveProperty("disabled", true);
  await user.click(groups()[1]);
  await click("Select all shown");
  await click("Edit activities");
  await fill("Usual duration (min)", "47", await dialog());
  await click("Apply changes");
  await gone(() => screen.queryByRole("dialog"));
  await waitFor(async () => {
    const changed = (await read()).activities.filter((a) => a.suggestedDuration === 47);
    expect(changed.map((a) => a.region)).toEqual(Array(3).fill("Downtown"));
  });
  expect((await read()).visits).toEqual(sampleTrip.visits);
});

test("only what a search shows counts as selected, and is all that gets edited", async () => {
  await start();
  const collection = document.querySelector<HTMLElement>(".activity-collection")!;
  await click("Select", collection);
  await click("Select all shown");
  await screen.findByText(names().length + " selected");
  await search("Kamo");
  await screen.findByText("1 selected");
  await click("Edit activities");
  await fill("Usual duration (min)", "47", await dialog());
  await click("Apply changes");
  await gone(() => screen.queryByRole("dialog"));
  await waitFor(async () => {
    const changed = (await read()).activities.filter((a) => a.suggestedDuration === 47);
    expect(changed.map((a) => a.name)).toEqual(["Evening on the Kamo River"]);
  });
});

test("filters say how many are chosen, and clearing them keeps the grouping", async () => {
  await start();
  await choose("Group", "Category");
  await filter("Status", "Planned");
  await filter("Category", "Food & drink");
  expect(groups()).toHaveLength(1);
  expect(groups()[0].textContent).toContain("Food & drink");
  await click("Filter · 2");
  const tab = await within(await popup()).findByRole("tab", { name: /^Category/ });
  expect(tab.textContent).toBe("Category1");
  await click("Clear all");
  await user.keyboard("{Escape}");
  expect(groups()).toHaveLength(2);
  await button("Group: Category");
});

test("filters by interest and status, and columns can be shown and hidden", async () => {
  await start();
  await click("Interested in Kyoto Railway Museum");
  await waitFor(async () =>
    expect((await button("Interested in Kyoto Railway Museum")).getAttribute("aria-pressed")).toBe("true"),
  );
  await filter("Interested travelers", "My interest");
  await filter("Status", "Unplanned");
  await filter("Interest count", "1 interested");
  expect(names()).toEqual(["Kyoto Railway Museum"]);
  await button("Filter · 3");
  const duration = () => document.querySelector(".activity-row .activity-col-duration");
  expect(duration()).toBeNull();
  await click("Columns");
  await user.click(await within(await popup()).findByRole("checkbox", { name: "Usual duration" }));
  expect(duration()!.textContent).toBe("—");
  await click("Reset columns");
  expect(duration()).toBeNull();
});

test("chosen columns and their widths are remembered", async () => {
  await start();
  // The narrowest that names can get. A simulated page has no widths of its own to start from.
  const wide = () => !!document.querySelector('[style*="160px"]');
  expect(wide()).toBe(false);
  (await button("Resize Activity")).focus();
  await user.keyboard("{ArrowRight}");
  await waitFor(() => expect(wide()).toBe(true));
  await click("Columns");
  await user.click(await within(await popup()).findByRole("checkbox", { name: "Usual duration" }));
  await reload();
  await click("Activities");
  expect(wide()).toBe(true);
  await button("Sort by Usual duration");
  await click("Columns");
  await click("Reset columns");
  expect(wide()).toBe(false);
  expect(screen.queryByRole("button", { name: "Sort by Usual duration" })).toBeNull();
});

test("rows are picked by keyboard, and a click beside the name opens the details", async () => {
  await start();
  const title = async (name: string) => (await row(name)).querySelector<HTMLElement>(".activity-title")!;
  const all = names();
  (await title(all[0]!)).focus();
  await user.keyboard("{Control>} {/Control}");
  await waitFor(() => expect(selected()).toBe(1));
  (await title(all[2]!)).focus();
  await user.keyboard("{Shift>}{Enter}{/Shift}");
  await waitFor(() => expect(selected()).toBe(3));
  await user.keyboard("{Escape}");
  await waitFor(() => expect(selected()).toBe(0));
  await user.click(await row(all[1]!));
  await shows(all[1]!);
});

test("a new activity stays on top until dismissed, even when it matches nothing", async () => {
  await start();
  await search("Kamo");
  await filter("Subcategory", "Outdoors");
  await click("Sort by Activity");
  await quick("Pottery lesson");
  await quick("Tea ceremony");
  expect(names()).toEqual(["Tea ceremony", "Pottery lesson", "Evening on the Kamo River"]);
  expect(screen.getAllByText("Outside current filters")).toHaveLength(2);
  await click("Select", document.querySelector<HTMLElement>(".activity-collection")!);
  await click("Select all shown");
  await screen.findByText("1 selected");
  expect((await row("Tea ceremony")).dataset.selected).toBe("false");
  await click("Cancel", document.querySelector<HTMLElement>(".selection-bar")!);
  expect(selected()).toBe(0);
  await click("Dismiss");
  expect(names()).toEqual(["Evening on the Kamo River"]);
  expect((await field("Search activities")).value).toBe("Kamo");
  await button("Filter · 1");
});

test("arrow keys move between rows, each with its own details", async () => {
  await start();
  await quick("Pottery lesson");
  await quick("Tea ceremony");
  const titles = () => [...document.querySelectorAll<HTMLElement>(".activity-title")];
  titles()[0].focus();
  await user.keyboard("{ArrowDown}");
  await shows("Pottery lesson");
  await change("Address", { Address: "Near the river" });
  titles()[1].focus();
  await user.keyboard("{ArrowUp}");
  await shows("Tea ceremony");
  await change("Address", { Address: "By the park", Region: "Gion", Subregion: "Shirakawa" });
  await says(() => line("Address"), /By the park\s*Gion · Shirakawa/);
  await waitFor(async () => {
    const saved = (await read()).activities;
    const address = (name: string) => saved.find((a) => a.name === name)!.address;
    expect([address("Pottery lesson"), address("Tea ceremony")]).toEqual(["Near the river", "By the park"]);
  });
});

test("a name changes in its row, and Undo brings it back", async () => {
  await start();
  await click("Rename Kyoto Railway Museum");
  await fill("Name for Kyoto Railway Museum", "Railway museum");
  await user.keyboard("{Enter}");
  await row("Railway museum");
  await click("Undo");
  await row("Kyoto Railway Museum");
});

test("a choice that can't be stored stays for the visit and can be retried, without touching the trip", async () => {
  await start(manyRegions(sampleTrip));
  const before = await read();
  const write = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (!key.startsWith("itinit.group.")) return write.call(this, key, value);
    Storage.prototype.setItem = write;
    throw Error("Device full");
  };
  await choose("Group", "Region");
  const alert = () =>
    within(document.querySelector<HTMLElement>(".activity-collection")!).queryByRole("alert");
  await says(alert, /save grouping/);
  expect(groups()[0].textContent).toBe("Arashiyama 3");
  await click("Retry");
  await gone(alert);
  await reload();
  await click("Activities");
  await button("Group: Region");
  expect(await read()).toEqual(before);
});

test("the plus names its area, and schedules the right one of two with the same name", async () => {
  const trip = manyRegions(sampleTrip);
  const [first, second] = ["Kyoto Railway Museum", "Evening on the Kamo River"].map((name) =>
    trip.activities.find((a) => a.name === name)!,
  );
  first.name = second.name = "Print studio";
  await start(trip);
  await choose("Group", "Region");
  await click("Card view");
  const schedule = await button(
    "Schedule Print studio",
    document.querySelector<HTMLElement>(`.activity-row[data-activity="${second.id}"]`)!,
  );
  expect(schedule.getAttribute("aria-description")).toMatch(/Downtown/);
  await user.click(schedule);
  await click(/^Add to /, await panel());
  await noPanel();
  const added = (await read()).dayIdeas.filter((i) => !trip.dayIdeas.some((old) => old.id === i.id));
  expect(added.map((i) => i.activityId)).toEqual([second.id]);
});

test("the line under a name says region and subregion, and nothing without them", async () => {
  const trip = structuredClone(sampleTrip);
  const at = (name: string) => trip.activities.find((a) => a.name === name)!;
  delete at("Matcha parfait").subRegion;
  Object.assign(at("Kyoto Railway Museum"), { region: undefined, subRegion: undefined });
  await open(trip);
  const line = (name: string) =>
    [...document.querySelectorAll("#planning-sidebar .idea-card")]
      .find((entry) => entry.textContent!.includes(name))!
      .querySelector("small")?.textContent;
  expect(line("Matcha parfait")).toBe("Kyoto");
  expect(line("Evening on the Kamo River")).toBe("Kyoto · Downtown");
  expect(line("Kyoto Railway Museum")).toBeUndefined();
});

test("each tab shares its search with the Library, and keeps it while switching", async () => {
  await open();
  const library = screen.getByRole("complementary", { name: "Planning sidebar" });
  for (const [tab, text] of [
    ["Activities", "Kamo"],
    ["Stays", "Hana"],
    ["Transport", "Train"],
  ]) {
    await select("Library type", tab);
    await user.clear(within(library).getByRole("textbox"));
    await user.type(within(library).getByRole("textbox"), text);
    await click(tab);
    const page = document.querySelector<HTMLElement>(".ideas.full")!;
    expect(within(page).getByRole<HTMLInputElement>("textbox").value).toBe(text);
    if (tab === "Activities") await filter("Subcategory", "Outdoors");
    await click("Itinerary");
    expect(within(library).getByRole<HTMLInputElement>("textbox").value).toBe(text);
  }
  await select("Library type", "Activities");
  await button("Filter · 1");
  await within(library).findByText("Evening on the Kamo River");
});

test("interest shows the same hearts and names in the row and the panel, and survives a reload", async () => {
  await start(save(lisbon("Lisbon interests"), "activity", "Tile museum"));
  const heart = () => button("Interested in Tile museum");
  const pressed = async (find: () => Promise<HTMLElement>, on: boolean) =>
    waitFor(async () => expect((await find()).getAttribute("aria-pressed")).toBe(String(on)));
  const described = async (find: () => Promise<HTMLElement>) =>
    document.getElementById((await find()).getAttribute("aria-describedby")!)?.textContent;
  await pressed(heart, false);
  await user.click(await heart());
  await pressed(heart, true);
  expect(await described(heart)).toContain("You");
  await openRow("Tile museum");
  const inPanel = async () => button("Interested", await panel());
  await pressed(inPanel, true);
  expect(await described(inPanel)).toContain("You");
  await reload();
  await click("Activities");
  await pressed(heart, true);
  await openRow("Tile museum");
  await user.click(await inPanel());
  await pressed(inPanel, false);
  await pressed(heart, false);
  await reload();
  await click("Activities");
  await pressed(heart, false);
});

test("a failed heart says so on every tab, until the interest is loaded again", async () => {
  await open();
  await click("Activities");
  const heart = () => button("Interested in Kyoto Railway Museum");
  intercept((path) => {
    if (!path.endsWith("itinit_set_activity_interest")) return;
    intercept();
    return Promise.resolve(Response.json({ message: "The server is full" }, { status: 500 }));
  });
  await waitFor(async () => expect(await heart()).toHaveProperty("disabled", false));
  await user.click(await heart());
  const alert = () => within(screen.getByRole("main")).queryByRole("alert");
  await says(alert, /Something went wrong. Please try again./);
  await click("Transport");
  await says(() => document.querySelector(".save-state"), "Check activity interest");
  await click("Reload interest");
  await gone(alert);
  await click("Activities");
  expect((await heart()).getAttribute("aria-pressed")).toBe("false");
});

test("Escape in the filter window gives the cursor back to its button", async () => {
  await start();
  const menu = await button("Group");
  menu.focus();
  await user.keyboard("{Enter}");
  await popup();
  await user.keyboard("{Escape}");
  await focused(menu);
  expect(document.querySelector(".view-menu:popover-open")).toBeNull();
});

const suggestions = () => screen.queryAllByRole("option").map((o) => o.textContent);

test("Region lists every region, and Subregion only those of the chosen one", async () => {
  await start();
  await openRow("Evening on the Kamo River");
  await openLine("Address");
  const region = await field("Region");
  await user.click(region);
  expect(suggestions()).toEqual(["Kyoto", "Uji"]);
  await user.clear(region);
  await user.type(region, "uj");
  expect(suggestions()).toEqual(["Uji"]);
  await user.click(screen.getByRole("option", { name: "Uji" }));
  const subRegion = await field("Subregion");
  expect(subRegion.value).toBe("");
  await user.click(subRegion);
  expect(suggestions()).toEqual([]);
  await fill("Region", "");
  expect(await field("Subregion")).toHaveProperty("disabled", true);
  await user.click(await field("Region"));
  await user.click(screen.getByRole("option", { name: "Kyoto" }));
  await user.click(await field("Subregion"));
  expect(suggestions()).toEqual([
    "Arashiyama",
    "Downtown",
    "Fushimi",
    "Gion",
    "Higashiyama",
    "Sakyo",
    "Shimogyo",
  ]);
  await user.click(screen.getByRole("option", { name: "Sakyo" }));
  await done();
  await says(() => line("Address"), /Kyoto · Sakyo/);
});

test("another region clears the subregion in the same step, and half a name is never saved", async () => {
  await start();
  const kamo = async () => {
    const a = (await read()).activities.find((a) => a.name === "Evening on the Kamo River")!;
    return [a.region, a.subRegion];
  };
  await click("Edit region for Evening on the Kamo River");
  const region = await field("Region for Evening on the Kamo River");
  await user.clear(region);
  await user.type(region, "Osa");
  await new Promise((resolve) => setTimeout(resolve, 900));
  expect(await kamo()).toEqual(["Kyoto", "Downtown"]);
  await user.type(region, "ka{Enter}");
  await waitFor(async () => expect(await kamo()).toEqual(["Osaka", undefined]));
  expect(regionNames(await read())).toEqual(["Kyoto", "Osaka", "Uji"]);
  await click("Undo");
  await waitFor(async () => expect(await kamo()).toEqual(["Kyoto", "Downtown"]));
  expect(await button("Edit subregion for Evening on the Kamo River")).toHaveProperty("disabled", false);
});

test("a subregion saved without a region stays, and moves along to the first region it gets", async () => {
  const trip = structuredClone(sampleTrip);
  const kamo = trip.activities.find((a) => a.name === "Evening on the Kamo River")!;
  Object.assign(kamo, { region: undefined, subRegion: "Riverside" });
  await start(trip);
  expect(await button("Edit subregion for " + kamo.name)).toHaveProperty("disabled", true);
  await openRow(kamo.name);
  await change("Address", { Region: "Kyoto" });
  await says(() => line("Address"), /Kyoto · Riverside/);
});

test("an empty region or subregion says what to add, in the list, the panel and Stays", async () => {
  const trip = structuredClone(sampleTrip);
  const at = (name: string) => trip.activities.find((a) => a.name === name)!;
  delete at("Matcha parfait").subRegion;
  for (const name of ["Kyoto Railway Museum", "Hana House"])
    Object.assign(at(name), { region: undefined, subRegion: undefined });
  await start(trip);
  const cell = async (name: string) => (await button("Edit " + name)).textContent;
  expect(await cell("region for Kyoto Railway Museum")).toBe("Add region");
  expect(await cell("subregion for Kyoto Railway Museum")).toBe("");
  expect(await cell("subregion for Matcha parfait")).toBe("Add subregion");
  await openRow("Matcha parfait");
  await says(() => line("Address"), /Kyoto · Add subregion/);
  await click("Stays");
  await click("Add region to Hana House");
  const region = await field("Region");
  await waitFor(() => expect(document.activeElement).toBe(region));
  await fill("Region", "Kyoto");
  await done();
  await button("Add subregion to Hana House");
  await says(() => line("Address"), /Kyoto · Add subregion/);
});

test("several activities get a subregion only within one region", async () => {
  await start();
  for (const name of ["Uji tea houses", "Kiyomizu-dera"])
    fireEvent.click((await row(name)).querySelector(".activity-title")!, { metaKey: true });
  await click("Edit activities");
  const subRegion = async () => field("Subregion", await dialog());
  expect(await subRegion()).toHaveProperty("disabled", true);
  await fill("Region", "Kyoto", await dialog());
  expect(await subRegion()).toHaveProperty("disabled", false);
  await fill("Subregion", "Gion", await dialog());
  await click("Apply changes");
  await gone(() => screen.queryByRole("dialog"));
  await waitFor(async () => {
    const changed = (await read()).activities.filter((a) => /^(Uji tea|Kiyomizu)/.test(a.name));
    expect(changed.map((a) => [a.region, a.subRegion])).toEqual(Array(2).fill(["Kyoto", "Gion"]));
  });
});

test("a value in the list says what it is, not only that it can be changed", async () => {
  await start();
  const type = async () =>
    (await button("Edit subcategory for Evening on the Kamo River")).getAttribute("aria-description");
  expect(await type()).toBe("Outdoors");
  await click("Edit subcategory for Evening on the Kamo River");
  await select("Subcategory for Evening on the Kamo River", "Museum");
  await user.keyboard("{Enter}");
  await waitFor(async () => {
    expect(await type()).toBe("Museum");
    const saved = (await read()).activities.find((a) => a.name === "Evening on the Kamo River")!;
    expect(saved.subcategory).toBe("Museum");
  });
});
