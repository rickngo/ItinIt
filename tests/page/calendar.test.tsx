import { expect, test, vi } from "vitest";
import { agendaItems, newRow, ticketEndpoint, validateTrip } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { manyRegions, sleepingApart, exploreGion } from "../trips";
import {
  act,
  button,
  card,
  change,
  click,
  closed,
  dialog,
  done,
  drag,
  field,
  fill,
  gone,
  line,
  newActivity,
  noPanel,
  noWindow,
  open,
  moreDetails,
  openLine,
  panel,
  press,
  read,
  reload,
  saved,
  says,
  screen,
  select,
  tick,
  travelBy,
  user,
  waitFor,
  within,
  pickType,
} from "./app";
import { idFor } from "../ids";

const [monday, tuesday, wednesday] = ["2027-04-05", "2027-04-06", "2027-04-07"];
const [friday, saturday] = ["2027-04-09", "2027-04-10"];
const column = (day: string) => document.querySelector<HTMLElement>(`[data-ag-day="${day}"]`)!;
const label = async (day: string, name: string) => (await card(day, name)).getAttribute("aria-label");
const hours = () => [...document.querySelectorAll(".ag-tick")].map((line) => line.textContent);
const idea = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("aside .idea-card")].find((e) => e.textContent!.includes(name))!;
const setting = async (change: () => Promise<void>) => {
  await click("View settings");
  await change();
  await user.keyboard("{Escape}");
};
const dayWindow = () => document.querySelector<HTMLElement>(".day-places:popover-open");
const areas = (day: string) =>
  waitFor(() => {
    const found = document.querySelector<HTMLElement>(`[data-ag-header="${day}"] button.ag-place`);
    if (!found) throw Error("The day has no areas");
    return found;
  });

test("a tool dropped on the calendar starts its form at that time, and saves only when complete", async () => {
  await open();
  await drag(await button("Add transport"), tuesday, "07:15");
  await moreDetails();
  const form = panel;
  await says(() => line("Day and time"), /Apr 6.*7:15–8:15 AM/);
  await travelBy("Walk");
  await change("From and to", { From: "North gate" });
  await click("Add to Tuesday");
  await says(form, "Enter both the departure and arrival locations.");
  await fill("To", "Garden gate");
  await done();
  await noWindow();
  await click("Add to Tuesday");
  await noPanel();
  expect(await label(tuesday, ".*North gate → Garden gate")).toContain("7:15");

  await drag(await button("Plan separately"), wednesday, "18:00");
  expect((await field("Start date", await dialog())).value).toBe(wednesday);
  expect((await field("Start time", await dialog())).value).toBe("18:00");
  expect((await field("End time", await dialog())).value).toBe("19:00");
  expect((await button("Plan separately", await dialog())).hasAttribute("disabled")).toBe(true);
});

test("a drop on other plans names them, and can become a form with that time", async () => {
  await open();
  await drag(idea("Kyoto Railway Museum"), monday, "10:00");
  const warning = await dialog(/overlaps$/);
  expect(
    within(warning)
      .getAllByRole("listitem")
      .map((li) => li.textContent)
      .join(),
  ).toMatch(/Kiyomizu-dera/);
  await click("Adjust time");
  expect((await field("Start time", await panel())).value).toBe("10:00");
  await fill("Start time", "11:30", await panel());
  await fill("End time", "12:30", await panel());
  await click("Add to Monday");
  await noPanel();
  expect(await label(monday, "Kyoto Railway Museum")).toMatch(/11:30 AM–12:30 PM/);
});

test("early trains and late visits show in both views, whatever the planning hours", async () => {
  await open();
  await setting(async () => {
    await select("Start", "9:00 AM");
    await select("End", "8:00 PM");
  });
  await waitFor(() => expect([hours().at(0), hours().at(-1)]).toEqual(["12 AM", "7 PM"]));
  await click("Add transport");
  await moreDetails();
  await change("From and to", { From: "Kyoto", To: "Nara" });
  await change("Day and time", { Depart: "05:00", Arrive: "06:00" });
  await click("Add to Monday");
  await noPanel();
  await newActivity(monday);
  await fill("Name", "Midnight lantern walk", await panel());
  await pickType();
  await openLine("Day and time");
  await fill("Start time", "00:30");
  await fill("End time", "00:45");
  await tick("Starts after midnight");
  await done();
  await click("Add to Monday");
  await noPanel();
  expect(await label(monday, "Midnight lantern walk")).toMatch(/12:30 AM \+1.*12:45 AM \+1/);
  expect(hours().at(-1)).toContain("+1 day");
  await reload();
  for (const view of ["List", "Grid"]) {
    await click(view);
    await card(monday, ".*Kyoto → Nara");
    await card(monday, "Midnight lantern walk");
    expect(column(tuesday).textContent).not.toContain("Midnight lantern walk");
  }
});

test("overnight transport shows on both days, and opens from either", async () => {
  await open();
  await click("Add transport");
  await moreDetails();
  await travelBy("Walk");
  await change("From and to", { From: "North station", To: "South station" });
  await change("Day and time", { Day: friday, Depart: "23:00", "Duration (min)": "180" });
  await click("Add to Friday");
  await noPanel();
  await reload();
  const part = (day: string, which: string) =>
    column(day).querySelector<HTMLElement>(`[data-leg-segment="${which}"] button`)!;
  expect(part(friday, "first").getAttribute("aria-label")).toMatch(
    /North station → South station.*11:00 PM.*2:00 AM.*3h/,
  );
  await user.click(part(saturday, "last"));
  await says(() => line("From and to"), "North station");
});

test("Now shows the destination's time, and never scrolls the calendar while planning", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-04-09T13:32:00Z") });
  await open();
  const now = () => column(friday).querySelector(".ag-now");
  await says(now, "Now · 10:32 PM");
  const grid = await screen.findByLabelText("Scroll through trip days and hours");
  grid.scrollTop = 120;
  const jump = vi.spyOn(Element.prototype, "scrollTo");
  const reveal = vi.spyOn(Element.prototype, "scrollIntoView");
  vi.setSystemTime(new Date("2027-04-09T13:33:00Z"));
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  await says(now, "Now · 10:33 PM");
  expect(grid.scrollTop).toBe(120);
  expect(jump).not.toHaveBeenCalled();
  expect(reveal).not.toHaveBeenCalled();
  await click("List");
  await says(now, "10:33 PM");
});

test("resizing by keyboard shows an overlap, and asks before it changes a booking", async () => {
  await open();
  const coffee = () => label(monday, "Morning coffee,");
  const resize = async (name: string, key: string) => press(await button("Resize " + name), key);
  await user.click(await card(monday, "Morning coffee,"));
  await change("Day and time", { "End time": "10:00" });
  await noWindow();
  expect(await coffee()).not.toContain("Time conflict");
  await resize("Morning coffee", "{ArrowDown}");
  await click("Keep overlap");
  await waitFor(async () => expect(await coffee()).toMatch(/10:15 AM.*Time conflict/));
  await resize("Morning coffee", "{ArrowUp}");
  await waitFor(async () => expect(await coffee()).not.toContain("Time conflict"));
  await saved();
  await resize("Pottery studio visit", "{ArrowDown}");
  const review = () => dialog("Move a booked visit?");
  await says(review, /Reserved for.*3:30 PM.*New plan.*3:45 PM/);
  await click("Cancel", await review());
  await closed();
  expect(await label(wednesday, "Pottery studio visit,")).toContain("3:30 PM");
});

test("closed Anytime names one plan a day, counts the rest and stays closed", async () => {
  const trip = structuredClone(sampleTrip);
  for (const name of ["Morning coffee", "Matcha parfait"])
    trip.dayIdeas.push({
      ...newRow(trip, idFor("any-" + name)),
      activityId: trip.activities.find((a) => a.name === name)!.id,
      placement: { kind: "day", date: friday },
      order: trip.dayIdeas.length,
    });
  validateTrip(trip);
  await open(trip);
  const cell = () => document.querySelectorAll<HTMLElement>(".ag-anytime .ag-strip-cell")[4]!;
  const names = () => cell().querySelectorAll(".ag-chip").length;
  await button("Anytime");
  const all = names();
  expect(all).toBeGreaterThan(1);
  await click("Anytime");
  await waitFor(() => expect(names()).toBe(1));
  await reload();
  expect((await button("Anytime")).getAttribute("aria-expanded")).toBe("false");
  await click(RegExp(`^Show ${all - 1} more on`), cell());
  await waitFor(() => expect(names()).toBe(all));
});

test("closed Stay names where you sleep tonight, counts the rest and stays closed", async () => {
  await open(sleepingApart());
  const cell = (day: string) => document.querySelector<HTMLElement>(`[data-ag-overnight="${day}"]`)!;
  const shown = (day: string) =>
    [...cell(day).querySelectorAll("button")].map(
      (e) => e.getAttribute("aria-label") ?? e.textContent.trim(),
    );
  const all = ["Check out Shared House", "Check in Quiet Guesthouse"];
  await button("Stay");
  expect(shown(tuesday)).toEqual(all);
  await click("Stay");
  await waitFor(() => expect(shown(tuesday)).toEqual([all[1], "Show 1 more on Apr 6"]));
  expect(shown(wednesday)).toEqual(["Quiet Guesthouse"]);
  expect(shown(saturday)).toEqual(["Check out Quiet Guesthouse"]);
  await reload();
  expect((await button("Stay")).getAttribute("aria-expanded")).toBe("false");
  await click(/^Show 1 more on/, cell(tuesday));
  await waitFor(() => expect(shown(tuesday)).toEqual(all));
});

test("a day's window lists its areas, grows into its plans and works by keyboard", async () => {
  await open(manyRegions(sampleTrip));
  const top = await areas(monday);
  await user.hover(top);
  await waitFor(() => expect(dayWindow()).not.toBeNull());
  expect([...dayWindow()!.querySelectorAll("li > span")].map((e) => e.textContent)).toEqual([
    "Higashiyama",
    "Downtown",
    "Gion",
  ]);
  await user.unhover(top);
  await gone(dayWindow);
  await press(top, "{Enter}");
  expect(top.getAttribute("aria-expanded")).toBe("true");
  await user.tab();
  expect(dayWindow()!.contains(document.activeElement)).toBe(true);
  await user.keyboard("{Escape}");
  await gone(dayWindow);
  expect(document.activeElement).toBe(top);
  await user.click(top);
  await click(/Kiyomizu-dera/, dayWindow()!);
  await gone(dayWindow);
  await says(panel, "Kiyomizu-dera");
  await click("Close panel");
  await click("Select");
  expect(document.querySelector(`[data-ag-header="${monday}"] button.ag-place`)).toBeNull();
});

test("a day's plans say which option is booked, also when another one is chosen", async () => {
  const trip = structuredClone(sampleTrip);
  const idOf = (name: string) => trip.activities.find((a) => a.name === name)!.id;
  const [studio, coffee] = [idOf("Pottery studio visit"), idOf("Morning coffee")];
  const visit = trip.visits.find((v) => v.bookings.some((b) => b.activityId === studio))!;
  visit.plan = {
    kind: "choice",
    label: "Birthday outing",
    primaryActivityId: coffee,
    candidateActivityIds: [studio, coffee],
  };
  validateTrip(trip);
  await open(trip);
  await user.click(await areas(wednesday));
  const row = await button(/Morning coffee/, dayWindow()!);
  expect(row.textContent).toContain("Booked: Pottery studio visit");
});

test("the way the calendar is shown belongs to one trip, and the card style to all of them", async () => {
  await open();
  const shown = async () =>
    (await card(wednesday, "Pottery studio visit,")).closest<HTMLElement>("[data-style]")!;
  const style = async (choice: string, action: string, ...fields: string[]) => {
    await click("View settings");
    await click("Card style");
    await click(choice);
    for (const name of fields) await tick(name);
    await click(action);
  };
  await style("Outline", "Cancel");
  expect((await shown()).dataset.style).toBe("Essentials");
  await user.keyboard("{Escape}");
  await style("Custom", "Apply", "Activity icon", "Time range", "Duration", "Category name", "Region");
  await waitFor(async () => expect((await shown()).dataset.style).toBe("Custom"));
  expect((await shown()).textContent).toMatch(/1h 30m.*Activity.*Higashiyama/);
  within(await shown()).getByLabelText("Booked");
  expect(await label(wednesday, "Pottery studio visit,")).toMatch(/2:00–3:30 PM.*Booked/);
  await setting(() => select("Visible days", "1 day"));
  await click("List");
  await click("Collapse sidebar");

  await click(sampleTrip.title + " · My trips");
  await click("Create trip");
  await fill("Trip name", "Porto weekend");
  await fill("Destination", "Porto");
  await fill("Start date", "2027-06-07");
  await fill("End date", "2027-06-09");
  await click("Next");
  await fill("Main time zone", "Europe/Lisbon");
  await click("Create trip", await dialog());
  await screen.findByRole("heading", { name: "Porto weekend" });
  expect((await button("Grid")).getAttribute("aria-pressed")).toBe("true");
  await click("View settings");
  expect((await field("Visible days")).value).toBe("Auto");
  await says(() => button("Card style"), "Custom");
  await user.keyboard("{Escape}");
  await click("Porto weekend · My trips");
  await click(/Kyoto in Spring/, await dialog());
  await reload();
  expect((await button("List")).getAttribute("aria-pressed")).toBe("true");
  await button("Show sidebar");
  await click("View settings");
  expect((await field("Visible days")).value).toBe("1");
});

test("a custom card can say who is interested, and that nobody is yet", async () => {
  await open();
  await click("View settings");
  await click("Card style");
  await click("Custom");
  await tick("Traveler interest");
  await click("Apply");
  await user.keyboard("{Escape}");
  const coffee = () => card(monday, "Morning coffee");
  await says(coffee, "No interest yet");
  await user.click(await coffee());
  await click("Interested", await panel());
  await waitFor(async () => expect((await coffee()).textContent).not.toContain("No interest yet"));
  await says(coffee, "Alex");
});

test("focus mode leaves only the calendar, and Escape brings the Library back", async () => {
  await open();
  const library = () => screen.queryByRole("complementary", { name: "Planning sidebar" });
  expect(library()).not.toBeNull();
  await click("Focus mode");
  await gone(library);
  await user.keyboard("{Escape}");
  await button("Focus mode");
  expect(library()).not.toBeNull();
});

test("a new parent activity appears on the calendar at its time, without a region", async () => {
  await open();
  await newActivity(tuesday);
  await fill("Name", "Tea fields", await panel());
  await pickType();
  await click("Parent activity", await panel());
  await change("Day and time", { "Start time": "18:00", "End time": "20:00" });
  await click(/^Add/, (await panel()).querySelector("footer")!);
  await noPanel();
  const parent = (await read()).visits.find((v) => v.holds && v.id !== exploreGion.id)!;
  expect(column(tuesday).querySelector(`.ag-region[data-ag-item="${parent.id}"]`)).not.toBeNull();
});

test("something inside a parent activity isn't offered to be a parent itself", async () => {
  await open();
  await user.click(await card(monday, "Walk through Gion"));
  await line("Part of");
  expect(within(await panel()).queryByRole("group", { name: "Single or parent" })).toBeNull();
  await change("Part of", { "Part of": "" });
  await within(await panel()).findByRole("group", { name: "Single or parent" });
});

test("switching back to a single activity asks where the activities inside go", async () => {
  await open();
  const inside = async () =>
    agendaItems(await read())
      .filter((item) => ["Walk through Gion", "Matcha parfait"].includes(item.title))
      .map((item) => [item.title, "parentId" in item && item.parentId]);
  const single = async () => {
    await user.click(await card(monday, "Explore Gion"));
    await click("Single activity", await panel());
  };
  await single();
  await click("Close dialog", await dialog("What about the activities inside?"));
  expect(await inside()).toHaveLength(2);
  await click("Single activity", await panel());
  await click("Keep on calendar");
  await closed();
  expect((await inside()).map(([, parent]) => parent)).toEqual([undefined, undefined]);
  await click(/^Undo/);
  await waitFor(async () => expect((await inside()).every(([, parent]) => parent)).toBe(true));
  await single();
  await click("Move to Unplanned");
  await closed();
  expect(await inside()).toEqual([]);
});

test("two flights in a row show each landing by its own local clock", async () => {
  const trip = structuredClone(sampleTrip);
  trip.endDate = "2027-04-18";
  const [tokyo, la, ny] = ["Asia/Tokyo", "America/Los_Angeles", "America/New_York"];
  for (const [from, to, startDay, start, zone, endDay, end, arrival] of [
    ["HND", "LAX", "2027-04-16", "00:30", tokyo, "2027-04-15", "18:30", la],
    ["LAX", "JFK", "2027-04-15", "22:30", la, "2027-04-16", "06:45", ny],
  ] as const) {
    const time = {
      start: ticketEndpoint(startDay, start, zone!),
      end: ticketEndpoint(endDay, end, arrival!),
    };
    trip.transport.push({
      ...newRow(trip),
      legs: [{ id: idFor(from), type: "Flight", route: { from, to }, time }],
    });
  }
  validateTrip(trip);
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-04-16T04:00:00Z") });
  await open(trip);
  for (const view of ["List", "Grid"]) {
    await click(view);
    const landing = "2027-04-15@America/Los_Angeles";
    await says(() => column(landing).querySelector(".ag-now"), "Now · 9:00 PM");
    expect(column(landing).textContent).toContain("Lands at LAX");
    expect(column("2027-04-15").querySelector(".ag-now")).toBeNull();
    expect(column("2027-04-16").textContent).toContain("Lands at JFK");
  }
});

test("a finger’s first tap in free time only shows the controls, and the next one uses them", async () => {
  await open();
  const tap = (target: Element, y: number) =>
    user.pointer({ keys: "[TouchA]", target, coords: { clientX: 0, clientY: y } });
  const choose = await button(/^Choose activity on 2027-04-05 at 11:30 AM/);
  const gap = choose.closest<HTMLElement>(".ag-gap")!;
  const add = within(gap).getByRole("button", { name: /^New activity/ });
  const choices = () => choose.getAttribute("aria-expanded");
  await tap(add, 10);
  expect(gap.dataset.shown).toBe("true");
  await noPanel();
  await tap(choose, 60);
  expect(choices()).toBe("false");
  await tap(document.body, 0);
  expect(gap.dataset.shown).toBe("false");
  await tap(choose, 60);
  expect(choices()).toBe("false");
  await tap(choose, 65);
  expect(choices()).toBe("true");
});
