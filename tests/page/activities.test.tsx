import { expect, test } from "vitest";
import { sampleTrip } from "../../lib/sampleTrip";
import {
  button,
  card,
  click,
  dialog,
  failNextSave,
  field,
  fill,
  focused,
  gone,
  newActivity,
  noPanel,
  open,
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
  user,
  waitFor,
  within,
} from "./app";

const state = () => document.querySelector(".save-state");
const visits = async () =>
  [...(await panel()).querySelectorAll(".visit-line")].map((visit) => visit.textContent);
test("an idea found on another day keeps its details when it is planned, moved and planned again", async () => {
  await open();
  await click("Activities");
  await fill("Search activities", "studio");
  await quick("Textile studio");
  await click("Add to itinerary");
  await fill("Day", "2027-04-06", await panel());
  await fill("Start time", "16:30", await panel());
  // Without a usual duration, a visit lasts an hour.
  expect((await field("End time", await panel())).value).toBe("17:30");
  await click("Add visit");
  await user.click(await card("2027-04-06", "Textile studio,"));
  await fill("Day", "2027-04-09", await panel());
  await click("Save changes");
  await card("2027-04-09", "Textile studio,");
  // Typing its name again finds the saved activity instead of making another.
  await newActivity("2027-04-09");
  const form = await dialog();
  await fill("Activity", "textile studio", form);
  await within(form).findByText("From your saved activities");
  await click("Add to Friday", form);
  await gone(() => screen.queryByRole("dialog"));
  await click("Activities");
  expect((await field("Search activities")).value).toBe("studio");
  await user.click(await within(await row("Textile studio")).findByText("2 visits"));
  await waitFor(async () =>
    expect(await visits()).toEqual([
      expect.stringMatching(/Apr 9.*4:30 PM/),
      expect.stringMatching(/Apr 9.*Anytime/),
    ]),
  );
  expect((await read()).activities.filter((a) => a.name === "Textile studio")).toHaveLength(1);
});

test("typing another name for a visit leaves the saved idea alone", async () => {
  await open();
  await newActivity("2027-04-05");
  const form = await dialog();
  await fill("Activity", "Kyoto Railway Museum", form);
  await within(form).findByText("From your saved activities");
  await fill("Activity", "Garden visit", form);
  await click("Add to Monday", form);
  await gone(() => screen.queryByRole("dialog"));
  const names = (await read()).activities.map((a) => a.name);
  expect(names).toEqual(expect.arrayContaining(["Kyoto Railway Museum", "Garden visit"]));
});

test("a failed field stays available when switching rows, and retries what was typed last", async () => {
  await open();
  await click("Activities");
  await openRow("Kiyomizu");
  const notes = "Notes · shared across visits";
  failNextSave("Could not write to device");
  await fill(notes, "Meet at the entrance");
  await says(() => within(screen.getByRole("main")).findByRole("alert"), /Could not write/);
  await says(state, /^Not saved$/);
  await openRow("Morning coffee");
  await click("Review edits");
  expect((await field(notes)).value).toBe("Meet at the entrance");
  await click("Retry");
  await screen.findByText("Notes saved");
  await reload();
  await click("Activities");
  await openRow("Kiyomizu");
  expect((await field(notes)).value).toBe("Meet at the entrance");
});

test("two visits to one activity keep their own dates, notes, bookings and times", async () => {
  await open();
  await click("Activities");
  await click("Add another visit to Pottery studio visit");
  await fill("Day", "2027-04-09");
  await fill("Start time", "17:00");
  await fill("Visit notes", "Second visit");
  // Another row opens, and the unfinished visit waits.
  await openRow("Morning coffee");
  await click("Resume");
  expect((await field("Visit notes")).value).toBe("Second visit");
  await click("Add visit");
  await screen.findByRole("button", { name: /Pottery studio visit.*5:00–6:00 PM/ });
  await click("Activities");
  await says(() => row("Pottery studio visit"), /1 booked.*2 visits|2 visits.*1 booked/);
  await openRow("Pottery studio visit");
  await fill("Usual duration (min)", "90", await panel());
  await fill("Notes · shared across visits", "Research", await panel());
  await within(await panel()).findByText(/saved$/);
  // The new usual duration changes no visit that is there already.
  const both = [/Apr 7.*2:00 PM–3:30 PM.*Booked/, /Apr 9.*5:00 PM–6:00 PM/];
  expect(await visits()).toEqual(both.map((text) => expect.stringMatching(text)));

  await click(/^Edit visit · .*Apr 7/, await panel());
  await fill("Day", "2027-04-08");
  await fill("Visit notes", "First visit");
  await click("Save changes");
  const review = () => document.querySelector<HTMLElement>(".booking-decision");
  await says(review, /Reserved for Apr 7.*New plan.*Apr 8/);
  await click("Cancel", review()!);
  expect((await field("Day")).value).toBe("2027-04-08");
  await click("Save changes");
  await click("Confirm move");
  await gone(review);

  await reload();
  await click("Activities");
  await openRow("Pottery studio visit");
  expect((await field("Notes · shared across visits")).value).toBe("Research");
  both[0] = /Apr 8.*2:00 PM–3:30 PM.*Booked/;
  expect(await visits()).toEqual(both.map((text) => expect.stringMatching(text)));
  await click(/^Edit visit · .*Apr 9/, await panel());
  expect((await field("Visit notes")).value).toBe("Second visit");
  await click("Activity details");
  await click(/^Edit visit · .*Apr 8/, await panel());
  expect((await field("Visit notes")).value).toBe("First visit");
  // The ticket still says when it was booked for.
  await says(panel, /Starts · Apr 7/);
  await click("Activity details");
  await click("Add to itinerary");
  await fill("Start time", "09:00");
  expect((await field("End time")).value).toBe("10:30");
});

test("a usual duration can be cleared, and new visits last an hour again", async () => {
  await open();
  await click("Activities");
  await openRow("Kyoto Railway Museum");
  await fill("Usual duration (min)", "45", await panel());
  await screen.findByText("Usual duration saved");
  await fill("Usual duration (min)", "", await panel());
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
  await fill("Visit notes", "Bring sketchbook");
  failNextSave("Device full");
  await click("Add visit");
  await says(async () => within(await panel()).findByRole("alert"), /^Device full$/);
  await says(state, /^Not saved$/);
  expect((await field("Visit notes")).value).toBe("Bring sketchbook");
  const save = await button("Add visit");
  await focused(save);
  await user.keyboard("{Enter}");
  await waitFor(async () => expect((await read()).dayIdeas).toHaveLength(ideas + 1));
  await click("Undo");
  await waitFor(async () => expect((await read()).dayIdeas).toHaveLength(ideas));
  expect((await read()).activities).toEqual(sampleTrip.activities);
});

test("a reusable activity makes a new visit every time, and its changes move none of them", async () => {
  await open();
  await user.click(await screen.findByText(/^Reusable/, { selector: "summary *, summary" }));
  const reusable = await screen.findByRole("group", { name: "Reusable activities" });
  expect(
    within(reusable)
      .getAllByRole("button")
      .map((each) => each.textContent),
  ).toEqual([
    expect.stringMatching(/Break\s*30 min/),
    expect.stringMatching(/Freshen Up\s*30 min/),
    expect.stringMatching(/Check In\s*15 min/),
    expect.stringMatching(/Check Out\s*15 min/),
    "Manage",
  ]);
  await click("Manage");
  await fill("Name", "Rest", (await panel()).querySelector<HTMLElement>(".fields")!);
  await fill("Usual duration (min)", "40", (await panel()).querySelector<HTMLElement>(".fields")!);
  await screen.findByText(/Usual duration saved/);
  await click("Close panel");
  const before = await read();
  for (const time of ["09:00", "12:00"]) {
    await click(/Rest.*40 min/);
    await fill("Start time", time);
    await waitFor(async () => expect((await field("End time")).value).toBe(time.slice(0, 2) + ":40"));
    await click("Add visit");
    if (time === "12:00") await click("Keep overlap");
    await noPanel();
  }
  const after = await read();
  expect(after.visits).toHaveLength(before.visits.length + 2);
  expect(after.visits.slice(0, before.visits.length)).toEqual(before.visits);
});

test("an activity can be named and canceled, and deleting it asks first", async () => {
  await open();
  await click("Activities");
  await click("New activity");
  await user.keyboard("Garden tour");
  await click("Cancel");
  expect(document.querySelector(".activity-collection")!.textContent).not.toContain("Garden tour");
  await quick("Garden tour");
  await fill("Name", "", await panel());
  await says(async () => within(await panel()).findByRole("alert"), /Enter an activity name/);
  await fill("Name", "Garden tour", await panel());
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

test("hotels are saved by name, open their details and are deleted after a question", async () => {
  await open();
  await click("Stays");
  const listed = () => document.querySelector(".ideas.full")!.textContent;
  for (const button of ["Cancel", "Save hotel"]) {
    await click("New hotel");
    await fill("Name", "City inn", await dialog("Save a hotel"));
    await click(button, await dialog("Save a hotel"));
    await gone(() => screen.queryByRole("dialog"));
    expect(listed()!.includes("City inn")).toBe(button !== "Cancel");
  }
  await user.click(await screen.findByText("City inn"));
  const details = await dialog("Hotel details");
  await button("Add to itinerary", details);
  await click("Delete from library", details);
  await click("Delete", await dialog(/^Delete /));
  await waitFor(() => expect(listed()).not.toContain("City inn"));
  // A saved hotel isn't a plan.
  expect((await read()).stays).toHaveLength(1);
});

test("wrong input puts the cursor in the field at fault and keeps what was typed", async () => {
  await open();
  await user.click(await card("2027-04-05", "Morning coffee,"));
  const fails = async (save: string, name: string, error: RegExp) => {
    await click(save, await panel());
    await says(async () => within(await panel()).findByRole("alert"), error);
    const input = (await panel()).querySelector(`[data-field="${name}"]`)!;
    await focused(input);
    expect(document.getElementById(input.getAttribute("aria-describedby")!)!.textContent).toMatch(error);
  };
  await fill("Visit notes", "Window seat");
  const planned = (await field("Day")).value;
  await fill("Day", "2030-01-01");
  await fails("Save changes", "date", /Choose a day within this trip/);
  await fill("Day", planned);
  await fill("End time", "");
  await fails("Save changes", "endTime", /Enter both a start and an end time/);
  expect((await field("Day")).getAttribute("aria-describedby")).toBeNull();
  await tick("Use dates and times from booking");
  await fill("Booking start time zone", "Nowhere");
  await fails("Save changes", "ticketStartZone", /valid time zone/);
  expect((await field("Visit notes")).value).toBe("Window seat");
});

test("an overlap is named before saving, and Adjust time returns to the same draft", async () => {
  await open();
  await newActivity("2027-04-05");
  await click("More options");
  const form = await dialog("Add to itinerary");
  await fill("Name", "Market tasting", form);
  await click("Timed", form);
  await fill("Start time", "13:15", form);
  await fill("End time", "15:15", form);
  await click("Add to itinerary", form);
  const overlaps = async () =>
    within(await dialog(/overlaps$/))
      .getAllByRole("listitem")
      .map((item) => item.textContent);
  expect(await overlaps()).toEqual([
    expect.stringContaining("Lunch at Nishiki Market"),
    expect.stringContaining("Explore Gion"),
  ]);
  await click("Adjust time");
  expect((await field("Name", form)).value).toBe("Market tasting");
  expect((await field("Start time", form)).value).toBe("13:15");
  await fill("Start time", "15:00", form);
  await fill("End time", "15:25", form);
  await click("Add to itinerary", form);
  await waitFor(async () => expect(await overlaps()).toEqual([expect.stringContaining("Explore Gion")]));
  await click("Keep overlap");
  await gone(() => screen.queryByRole("dialog"));
  await reload();
  await screen.findByRole("button", { name: /Market tasting.*Time conflict/ });
});

test("a day's plus and free time both offer saved activities, and plan the chosen one there", async () => {
  await open();
  const planned = async (from: string, name: string) => {
    await click(from);
    const choices = await popup();
    await fill("Search saved activities", name, choices);
    // The match, then New activity.
    expect(within(choices).getAllByRole("button")).toHaveLength(2);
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
  await open();
  const gap = await button("Choose activity on 2027-04-05 at 11:30 AM · 1h gap");
  await press(gap, "{Enter}");
  const search = await field("Search saved activities");
  await focused(search);
  const areas = within(await popup()).getAllByRole("heading");
  expect([areas[0].textContent, areas.at(-1)!.textContent]).toEqual(["Higashiyama", "Reusable"]);
  await user.keyboard("{Escape}");
  await focused(gap);
  await click("New activity on 2027-04-05 at 11:30 AM");
  expect((await field("Start time")).value).toBe("11:30");
});

test("transport in free time suggests the places before and after it, and they can be changed", async () => {
  await open();
  await click("List");
  await click("Add transport on 2027-04-05 at 11:30 AM");
  const form = await dialog("Add transport");
  expect((await field("Departure time", form)).value).toBe("11:30");
  expect((await field("From", form)).value).toBe("Higashiyama");
  expect((await field("To", form)).value).toBe("Downtown Kyoto");
  await select("Transport mode", "Walk", form);
  await fill("To", "Market entrance", form);
  await fill("Duration (min)", "50", form);
  await click("Add transport", form);
  // Ten minutes are left, which still can be planned.
  await button("Choose activity on 2027-04-05 at 12:20 PM · 10m gap");
  await card("2027-04-05", "Walk, .*Higashiyama → Market entrance");
});

test("website links open from the activity and its visits", async () => {
  await open();
  await click("Activities");
  await openRow("Kiyomizu");
  await fill("Website", "https://example.com/temple", await panel());
  await screen.findByText("Website saved");
  const link = async () =>
    (await within(await panel()).findByRole("link", { name: /website/i })).getAttribute("href");
  expect(await link()).toBe("https://example.com/temple");
  await click(/^Edit visit/, await panel());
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
  for (const name of ["Kyoto Railway Museum", "Hana House", "Train to Arashiyama"]) {
    await look(name);
    await within(library).findByText(name);
  }
  await look("Nonexistent");
  await within(library).findByText("No matching items.");
  await user.clear(search);
  const create = await button("New", library);
  await user.click(create);
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("button", { name: "New hotel" })).toBeNull();
  await user.click(create);
  await click("New hotel", library);
  await field("Name", await dialog());
  await click("Cancel", await dialog());
  await select("Library type", "transport");
  await click("Add transport", library);
  await dialog("Add transport");
});

test("groups in the Library open and close on their own", async () => {
  await open();
  const group = (name: string) =>
    [...document.querySelectorAll<HTMLDetailsElement>("#planning-sidebar details")].find((d) =>
      d.querySelector("summary")!.textContent!.startsWith(name),
    )!;
  const states = () => ["Unplanned", "Scheduled", "Reusable"].map((name) => group(name).open);
  expect(states()).toEqual([true, false, false]);
  await user.click(group("Scheduled").querySelector("summary")!);
  await user.click(group("Unplanned").querySelector("summary")!);
  expect(states()).toEqual([false, true, false]);
  within(group("Scheduled")).getByText("Kiyomizu-dera");
});

test("the plus schedules the activity that was clicked, also when another has its name", async () => {
  await open();
  for (let i = 0; i < 2; i++) {
    await quick("Print studio");
    await click("Close panel");
  }
  const twins = (await read()).activities.filter((a) => a.name === "Print studio");
  expect(twins).toHaveLength(2);
  for (const twin of twins.toReversed()) {
    const entry = document.querySelector<HTMLElement>(`#planning-sidebar [data-activity="${twin.id}"]`)!;
    await click("Schedule Print studio", entry);
    await fill("Day", "2027-04-06");
    await fill("Visit notes", twin.id);
    await click("Add visit");
    await noPanel();
  }
  const ideas = (await read()).dayIdeas.filter((idea) => idea.notes);
  expect(ideas.map((idea) => idea.activityId)).toEqual(ideas.map((idea) => idea.notes));
  expect(new Set(ideas.map((idea) => idea.activityId)).size).toBe(2);
});

test("a visit moves by keyboard, with its fields", async () => {
  await open();
  await press(await card("2027-04-05", "Morning coffee,"), "{Enter}");
  await fill("Day", "2027-04-07");
  await fill("Start time", "17:00");
  expect((await field("End time")).value).toBe("18:00");
  await press(await button("Save changes"), "{Enter}");
  const moved = await card("2027-04-07", "Morning coffee,");
  expect(moved.getAttribute("aria-label")).toMatch(/5:00–6:00 PM/);
  expect((await read()).visits).toHaveLength(sampleTrip.visits.length);
});

test("a wrong value stays in its field while looking at other tabs, and isn't saved", async () => {
  await open();
  await quick("Kyoto evening market");
  await focused(await field("Name", await panel()));
  await fill("Usual duration (min)", "0", await panel());
  await within(await panel()).findByText(/Usual duration must be/);
  await click("Stays");
  await click("Review edits");
  const duration = await field("Usual duration (min)", await panel());
  await focused(duration);
  expect(duration.value).toBe("0");
  await fill("Usual duration (min)", "75", await panel());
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
  await fill("Day", "2027-04-08");
  await click("Save changes");
  await click("Confirm move");
  await focused(await title());
  await says(() => document.querySelector(".saved-feedback"), /Apr 8.*Reserved for Apr 7/);
  const changed = /Check booking.*Apr 7.*2:00 PM.*3:30 PM/;
  expect((await title()).getAttribute("aria-label")).toMatch(changed);
  await click("List");
  expect((await title()).getAttribute("aria-label")).toMatch(changed);
  await click("Activities");
  await says(() => row("Pottery studio visit"), /Apr 8.*Check booking/);
});
