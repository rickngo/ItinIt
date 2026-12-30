import { expect, test } from "vitest";
import { sampleTrip } from "../../lib/sampleTrip";
import { lisbon, manyRegions } from "../trips";
import {
  fireEvent,
  button,
  card,
  change,
  chooseType,
  click,
  closed,
  dialog,
  done,
  failNextSave,
  field,
  fill,
  focused,
  line,
  newActivity,
  noPanel,
  noWindow,
  open,
  moreDetails,
  openLine,
  openRow,
  panel,
  popup,
  press,
  quick,
  read,
  reload,
  row,
  says,
  screen,
  select,
  tick,
  travelBy,
  user,
  visitNotes,
  waitFor,
  within,
  pickType,
} from "./app";

const state = () => document.querySelector(".save-state");
const visits = async () =>
  [...(await panel()).querySelectorAll(".detail-entry")].map((visit) => visit.getAttribute("aria-label"));

test("an idea found on another day keeps its details when it is planned, moved and planned again", async () => {
  await open();
  await click("Activities");
  await fill("Search activities", "studio");
  await quick("Textile studio");
  await openRow("Textile studio");
  await click("Add to itinerary");
  await fill("Day", "2027-04-06", await panel());
  await fill("Start time", "16:30", await panel());
  expect((await field("End time", await panel())).value).toBe("17:30");
  await click("Add to Tuesday");
  await noPanel();
  await user.click(await card("2027-04-06", "Textile studio,"));
  await change("Day and time", { Day: "2027-04-09" });
  await card("2027-04-09", "Textile studio,");
  await newActivity("2027-04-09");
  await fill("Name", "textile studio", await panel());
  await within(await panel()).findByText("Textile studio");
  await click("Add to Friday");
  await noPanel();
  await click("Activities");
  expect((await field("Search activities")).value).toBe("studio");
  await user.click(await within(await row("Textile studio")).findByText("2 visits"));
  await waitFor(async () =>
    expect(await visits()).toEqual([
      expect.stringMatching(/Apr 9.*4:30–5:30 PM/),
      expect.stringMatching(/Apr 9.*Anytime/),
    ]),
  );
  expect((await read()).activities.filter((a) => a.name === "Textile studio")).toHaveLength(1);
});

test("typing another name for a visit leaves the saved idea alone", async () => {
  await open();
  await newActivity("2027-04-05");
  await fill("Name", "Kyoto Railway Museum", await panel());
  await within(await panel()).findByText("Kyoto Railway Museum");
  await fill("Name", "Garden visit", await panel());
  await pickType();
  await click("Add to Monday");
  await noPanel();
  const names = (await read()).activities.map((a) => a.name);
  expect(names).toEqual(expect.arrayContaining(["Kyoto Railway Museum", "Garden visit"]));
});

test("a failed field stays available when switching rows, and retries what was typed last", async () => {
  await open();
  await click("Activities");
  await openRow("Kiyomizu");
  const notes = () => line("Notes");
  failNextSave("Could not write to device");
  await change("Notes", { Notes: "Meet at the entrance" });
  await says(() => within(screen.getByRole("main")).findByRole("alert"), /Could not write/);
  await says(state, /^Not saved$/);
  await openRow("Morning coffee");
  await click("Review edits");
  await says(notes, "Meet at the entrance");
  await click("Retry");
  await says(state, /^Saved$/);
  await reload();
  await click("Activities");
  await openRow("Kiyomizu");
  await says(notes, "Meet at the entrance");
});

test("a new activity suggests a type from its name until one is picked, and is saved by its button", async () => {
  await open();
  const before = (await read()).activities.length;
  await click("Activities");
  await click("New activity");
  const window = await popup();
  const name = await field("Name", window);
  const chosen = (type: string) =>
    waitFor(async () => expect((await button(type, window)).getAttribute("aria-pressed")).toBe("true"));
  await fill("Name", "Morning at the museum", window);
  await chosen("Museum");
  await fill("Name", "Ramen by the museum", window);
  await chosen("Ramen");
  await click("Activity", window);
  await click("Sports", window);
  await fill("Name", "Morning surf lesson and ramen", window);
  await chosen("Sports");
  expect((await read()).activities).toHaveLength(before);
  await press(name, "{Enter}");
  await waitFor(() => expect(window.isConnected).toBe(false));
  await row("Morning surf lesson and ramen");
  expect((await read()).activities.find((a) => a.name === "Morning surf lesson and ramen")).toMatchObject({
    kind: "activity",
    subcategory: "Sports",
  });
});

test("a subcategory somebody adds can be chosen for everything else in its category", async () => {
  await open();
  const saved = async (name: string) => (await read()).activities.find((a) => a.name === name);
  await click("Activities");
  await click("New activity");
  const window = await popup();
  await fill("Name", "Ramen on the corner", window);
  const food = await screen.findByRole("group", { name: "Food & drink" });
  await click("Add your own", food);
  await user.keyboard("Nothing{Escape}");
  await focused(await button("Add your own", food));
  expect(window.isConnected).toBe(true);
  await click("Add your own", food);
  await user.keyboard("Okonomiyaki{Enter}");
  await focused(await button("Okonomiyaki", food));
  await click("Save activity", window);
  await row("Ramen on the corner");
  expect(await saved("Ramen on the corner")).toMatchObject({ kind: "food", subcategory: "Okonomiyaki" });

  await openRow("Morning coffee");
  await chooseType("Okonomiyaki", "Food & drink");
  await waitFor(async () =>
    expect(await saved("Morning coffee")).toMatchObject({ subcategory: "Okonomiyaki" }),
  );

  fireEvent.click((await row("Riverside soba")).querySelector(".activity-title")!, { metaKey: true });
  await click("Edit activities");
  const edit = await dialog();
  await select("Subcategory", "Add your own…", edit);
  await user.keyboard("Handmade noodles");
  await click("Apply changes", edit);
  await closed();
  expect(await saved("Riverside soba")).toMatchObject({ subcategory: "Handmade noodles" });
});

test("something new is General unless another type is chosen, the same way as on the itinerary", async () => {
  await open();
  const saved = async (name: string) => (await read()).activities.find((a) => a.name === name);
  await newActivity("2027-04-05");
  await fill("Name", "Lantern walk", await panel());
  await click("Add to Monday");
  await noPanel();
  expect(await saved("Lantern walk")).toMatchObject({ kind: "activity" });
  await user.click(await card("2027-04-05", "Morning coffee,"));
  await chooseType("Dessert", "Food & drink");
  await says(() => line("Type"), "Dessert");
  await waitFor(async () =>
    expect(await saved("Morning coffee")).toMatchObject({ kind: "food", subcategory: "Dessert" }),
  );
});

test("a panel says Saved, and never while its change is pending or failed", async () => {
  await open();
  await user.click(await card("2027-04-05", "Morning coffee,"));
  const status = async () => (await panel()).querySelector(".panel-status");
  const marked = () =>
    [...document.querySelectorAll(".detail-line:has(.detail-saved)")].map((line) => line.textContent);
  await says(status, /^Saved$/);
  await openLine("Notes");
  await user.keyboard("{Escape}");
  failNextSave("Device full");
  await change("Notes", { [visitNotes]: "Window seat" });
  await says(status, /^Not saved$/);
  expect(marked()).toEqual([]);
  await click("Retry");
  await says(status, /^Saved$/);
  await waitFor(() => expect(marked()).toEqual([expect.stringMatching(/Window seat/)]));
});

test("two visits to one activity keep their own dates, notes, bookings and times", async () => {
  await open();
  await click("Activities");
  await click("Add another visit to Pottery studio visit");
  await fill("Day", "2027-04-09");
  await fill("Start time", "17:00");
  await user.click(await panel());
  await change("Notes", { [visitNotes]: "Second visit" });
  await openRow("Morning coffee");
  await click("Resume");
  await says(() => line("Notes"), "Second visit");
  await click("Add to Friday");
  await screen.findByRole("button", { name: /Pottery studio visit.*5:00–6:00 PM/ });
  await click("Activities");
  await says(() => row("Pottery studio visit"), /1 booked.*2 visits|2 visits.*1 booked/);
  await openRow("Pottery studio visit");
  await change("Type", { "Usual duration (min)": "90" });
  await change("Notes", { Notes: "Research" });
  const both = [/Apr 7.*2:00.*3:30 PM.*Booked/, /Apr 9.*5:00.*6:00 PM/];
  expect(await visits()).toEqual(both.map((text) => expect.stringMatching(text)));

  await click(/^Open visit · .*Apr 7/, await panel());
  await change("Notes", { [visitNotes]: "First visit" });
  await noWindow();
  await change("Day and time", { Day: "2027-04-08" });
  const review = () => dialog("Move a booked visit?");
  await says(review, /Reserved for Apr 7.*New plan.*Apr 8/);
  await click("Cancel", await review());
  expect((await field("Day")).value).toBe("2027-04-08");
  await done();
  await click("Confirm move");
  await closed();

  await reload();
  await click("Activities");
  await openRow("Pottery studio visit");
  await says(() => line("Notes"), "Research");
  both[0] = /Apr 8.*2:00.*3:30 PM.*Booked/;
  expect(await visits()).toEqual(both.map((text) => expect.stringMatching(text)));
  await click(/^Open visit · .*Apr 9/, await panel());
  await says(() => line("Notes"), /Research\s*Second visit/);
  await openRow("Pottery studio visit");
  await click(/^Open visit · .*Apr 8/, await panel());
  await says(() => line("Notes"), /Research\s*First visit/);
  expect((await openLine("Booking")).textContent).toMatch(/Starts · Apr 7/);
  await user.keyboard("{Escape}");
  await openRow("Pottery studio visit");
  await click("Add to itinerary");
  await fill("Start time", "09:00");
  expect((await field("End time")).value).toBe("10:30");
});

test("a usual duration can be cleared, and new visits last an hour again", async () => {
  await open();
  await click("Activities");
  await openRow("Kyoto Railway Museum");
  await change("Type", { "Usual duration (min)": "45" });
  await change("Type", { "Usual duration (min)": "" });
  await waitFor(async () =>
    expect(
      (await read()).activities.find((a) => a.name === "Kyoto Railway Museum")!.suggestedDuration,
    ).toBeUndefined(),
  );
  await click("Add to itinerary");
  await fill("Start time", "09:00");
  expect((await field("End time")).value).toBe("10:00");
});

test("a visit that fails to save keeps its form, and Undo takes back only that visit", async () => {
  await open();
  const ideas = sampleTrip.dayIdeas.length;
  await click("Schedule Kyoto Railway Museum");
  expect((await field("Start time")).value).toBe("");
  await user.keyboard("{Escape}");
  await change("Notes", { [visitNotes]: "Bring sketchbook" });
  failNextSave("Device full");
  await click(/^Add to /);
  await says(async () => within(await panel()).findByRole("alert"), /^Device full$/);
  await says(state, /^Not saved$/);
  await says(() => line("Notes"), "Bring sketchbook");
  const save = await button(/^Add to /);
  await focused(save);
  await user.keyboard("{Enter}");
  await waitFor(async () => expect((await read()).dayIdeas).toHaveLength(ideas + 1));
  await click("Undo");
  await waitFor(async () => expect((await read()).dayIdeas).toHaveLength(ideas));
  expect((await read()).activities).toEqual(sampleTrip.activities);
});

test("an activity can be named and canceled, and deleting it asks first", async () => {
  await open();
  await click("Activities");
  await click("New activity");
  await fill("Name", "Garden tour", await popup());
  await click("More details", await popup());
  await click("Cancel", await panel());
  expect(document.querySelector(".activity-collection")!.textContent).not.toContain("Garden tour");
  await quick("Garden tour");
  await openRow("Garden tour");
  await rename("");
  await says(async () => within(await panel()).findByRole("alert"), /Enter an activity name/);
  await rename("Garden tour");
  await click("Delete from library");
  await click("Cancel", await dialog());
  await row("Garden tour");
  await click("Delete from library");
  await click("Delete", await dialog());
  await waitFor(() =>
    expect(document.querySelector(".activity-collection")!.textContent).not.toContain("Garden tour"),
  );
  expect((await read()).activities.some((a) => a.name === "Garden tour")).toBe(false);
});

async function rename(name: string) {
  await click("Edit name", await panel());
  await fill("Name", name, await panel());
  await user.keyboard("{Enter}");
}

test("places to stay are saved by name, open their details and are deleted after a question", async () => {
  await open();
  await click("Stays");
  const listed = () => document.querySelector(".ideas.full")!.textContent;
  for (const button of ["Cancel", "Save place to stay"]) {
    await click("New place to stay");
    await moreDetails();
    await fill("Name", "City inn", await panel());
    await pickType("General", "Stay");
    await change("Address", { Address: "Main street 1" });
    await click(button, await panel());
    await noPanel();
    expect(listed()!.includes("City inn")).toBe(button !== "Cancel");
  }
  await user.click(await screen.findByText("City inn"));
  const details = await panel();
  await button("Add to itinerary", details);
  await click("Delete from library", details);
  await click("Delete", await dialog(/^Delete /));
  await waitFor(() => expect(listed()).not.toContain("City inn"));
  expect((await read()).stays).toHaveLength(1);
});

test("a saved place to stay needs only a name, and its type is suggested", async () => {
  await open();
  await click("Stays");
  await click("New place to stay");
  await click("Save place to stay", await popup());
  await says(popup, /Enter a name/);
  await fill("Name", "Harbor hostel");
  await user.keyboard("{Enter}");
  await screen.findByText("Harbor hostel");
  expect((await read()).activities.at(-1)).toMatchObject({ kind: "stay", subcategory: "Guesthouse" });
});

test("wrong input puts the cursor in the field at fault and keeps what was typed", async () => {
  await open();
  await user.click(await card("2027-04-05", "Morning coffee,"));
  const fails = async (name: string, error: RegExp) => {
    await done();
    await says(async () => within(await panel()).findByRole("alert"), error);
    const input = (await panel()).querySelector(`[data-field="${name}"]`)!;
    await focused(input);
    expect(document.getElementById(input.getAttribute("aria-describedby")!)!.textContent).toMatch(error);
  };
  await openLine("Day and time");
  const planned = (await field("Day")).value;
  await fill("Day", "2030-01-01");
  await fails("date", /Choose a day within this trip/);
  await fill("Day", planned);
  await fill("End time", "");
  await fails("endTime", /Enter both a start and an end time/);
  expect((await field("Day")).getAttribute("aria-describedby")).toBeNull();
  await user.keyboard("{Escape}");
  await openLine("Booking");
  await fill("Confirmation number", "SEAT-1");
  await tick("The booking has other times");
  await fill("Booking start time zone", "Nowhere");
  await fails("ticketStartZone", /valid time zone/);
  expect((await field("Confirmation number")).value).toBe("SEAT-1");
});

test("an overlap is named before saving, and Adjust time returns to the same draft", async () => {
  await open();
  await newActivity("2027-04-05");
  await fill("Name", "Market tasting", await panel());
  await pickType();
  await change("Day and time", { "Start time": "13:15", "End time": "15:15" });
  await click("Add to Monday");
  const overlaps = async () =>
    within(await dialog(/overlaps$/))
      .getAllByRole("listitem")
      .map((item) => item.textContent);
  expect(await overlaps()).toEqual([
    expect.stringContaining("Lunch at Nishiki Market"),
    expect.stringContaining("Explore Gion"),
  ]);
  await click("Adjust time");
  expect((await field("Name", await panel())).value).toBe("Market tasting");
  expect((await field("Start time")).value).toBe("13:15");
  await fill("Start time", "15:00");
  await fill("End time", "15:25");
  await done();
  await click("Add to Monday");
  await waitFor(async () => expect(await overlaps()).toEqual([expect.stringContaining("Explore Gion")]));
  await click("Keep overlap");
  await noPanel();
  await reload();
  await screen.findByRole("button", { name: /Market tasting.*Time conflict/ });
});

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

test("a wrong value stays in its field while looking at other tabs, and isn't saved", async () => {
  await open();
  await quick("Kyoto evening market");
  await user.click(
    await within(document.querySelector<HTMLElement>("#planning-sidebar")!).findByText(
      "Kyoto evening market",
    ),
  );
  await openLine("Type");
  await fill("Usual duration (min)", "0");
  await done();
  await within(await panel()).findByText(/Usual duration must be/);
  await click("Stays");
  await click("Review edits");
  const duration = await field("Usual duration (min)", await panel());
  await focused(duration);
  expect(duration.value).toBe("0");
  await fill("Usual duration (min)", "75", await panel());
  await done();
  await waitFor(async () =>
    expect((await read()).activities.find((a) => a.name === "Kyoto evening market")).toMatchObject({
      suggestedDuration: 75,
    }),
  );
});

test("a moved booking is marked everywhere the visit shows", async () => {
  await open();
  const title = () => card("2027-04-08", "Pottery studio visit");
  await user.click(await card("2027-04-07", "Pottery studio visit"));
  await change("Day and time", { Day: "2027-04-08" });
  await click("Confirm move");
  await title();
  await says(() => document.querySelector(".saved-feedback"), /Apr 8.*Reserved for Apr 7/);
  const changed = /Check booking.*Apr 7.*2:00–3:30 PM/;
  expect((await title()).getAttribute("aria-label")).toMatch(changed);
  await click("List");
  expect((await title()).getAttribute("aria-label")).toMatch(changed);
  await click("Activities");
  await says(() => row("Pottery studio visit"), /Apr 8.*Check booking/);
});

test("a new booking starts ticked, and only Done keeps it", async () => {
  await open();
  await user.click(await card("2027-04-05", "Morning coffee,"));
  const booked = async () =>
    (await read()).visits.some((v) => v.id === visit && v.bookings.some((b) => b.reference === undefined));
  const visit = (await panel()).dataset.entry!;
  await openLine("Booking");
  expect(((await field("Booked")) as HTMLInputElement).checked).toBe(true);
  await user.click((await panel()).querySelector("h2")!);
  await noWindow();
  expect((await line("Booking")).textContent).toBe("Add booking");
  await openLine("Booking");
  await user.click(await field("Booked"));
  await fill("Confirmation number", "x");
  expect(((await field("Booked")) as HTMLInputElement).checked).toBe(true);
  await fill("Confirmation number", "");
  await done();
  await noWindow();
  await says(() => line("Booking"), /^Booked$/);
  await waitFor(async () => expect(await booked()).toBe(true));
});

test("changing a value in the list leaves the panel closed, and pressing the name opens it", async () => {
  await open();
  await click("Activities");
  const name = "Kyoto Railway Museum";
  await click("Edit category for " + name);
  expect(document.querySelector(".editing-cell")).toBeTruthy();
  expect(document.querySelector(".activity-panel")).toBeNull();
  await user.keyboard("{Escape}");
  await user.click(document.querySelector(".activity-title")!);
  await panel();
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
