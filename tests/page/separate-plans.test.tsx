import { expect, test } from "vitest";
import { makeRange } from "../../lib/model";
import { planSeparately } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { allApart, apart, lisbon, plan } from "../trips";
import {
  button,
  change,
  click,
  closed,
  dialog,
  done,
  drag,
  failNextSave,
  field,
  fill,
  gone,
  line,
  open,
  openLine,
  panel,
  popup,
  press,
  read,
  reload,
  says,
  screen,
  select,
  user,
  viewAs,
  visitNotes,
  waitFor,
  within,
} from "./app";
import { idFor, me } from "../ids";

const wednesday = "2027-04-07";
const visits = (name: string) => screen.queryAllByRole("button", { name: RegExp("^" + name + ",") });
const visit = (name: string) =>
  waitFor(() => {
    const [found, ...others] = visits(name);
    if (!found || others.length) throw Error(`${others.length ? "Several cards" : "No card"} for ${name}`);
    return found;
  });
const absent = (name: string) => gone(() => visits(name)[0] ?? null);
const named = async (name: string) => (await visit(name)).getAttribute("aria-label");
const header = async () => (await screen.findAllByRole("button", { name: /^Separate plans for/ }))[0]!;
async function openPlans() {
  await user.click(await header());
  await click("Edit separate plans");
}
const off = async (name: string) => (await button(name, await dialog())).hasAttribute("disabled");

async function add(name: string) {
  await fill("Traveler name", name, await dialog());
  await click("Add traveler", await dialog());
}
async function start(names: string[]) {
  await click("Plan separately");
  for (const name of names) await add(name);
}
async function create(confirm: string | RegExp = "Plan separately") {
  await click(confirm, await dialog("Plan separately"));
  await click("Confirm attendance");
  await closed();
}
async function period(day: string, from: string, to: string) {
  await fill("Start date", day, await dialog());
  await fill("Start time", from, await dialog());
  await fill("End time", to, await dialog());
}
const place = async (name: string, plan: string) =>
  user.click(await screen.findByRole("radio", { name: `${name}, ${plan}` }));

test("each group sees its own day, and Everyone shows all of it without changing anything", async () => {
  const day = "2027-05-05";
  let trip = plan(lisbon("Lisbon with friends", 2), "Tile museum", day, "10:00");
  trip = plan(trip, "Riverside walk", day, "10:00");
  await open(plan(trip, "Lunch together", day, "11:30"));
  expect(await named("Tile museum")).toContain("Time conflict");
  await user.click(await visit("Tile museum"));
  await click("Plan separately", await panel());
  expect((await field("Start time", await dialog())).value).toBe("10:00");
  expect((await field("End time", await dialog())).value).toBe("11:00");
  await add("Maya");
  await add("Jonah");
  await click("Maya", await dialog());
  await click("Plan separately", await dialog());
  await closed();
  await absent("Riverside walk");
  expect(await named("Tile museum")).not.toContain("Time conflict");
  await visit("Lunch together");

  await viewAs("Everyone");
  const everyone = await screen.findByRole("region", { name: /daily agenda/ });
  for (const name of ["Tile museum", "Riverside walk", "Lunch together"])
    expect(within(everyone).getAllByRole("group", { name: RegExp(`^${name},`) })).toHaveLength(1);
  const initials = (name: string) =>
    Array.from(
      within(everyone)
        .getByRole("group", { name: RegExp(`^${name},`) })
        .querySelectorAll(".avatar"),
      (avatar) => avatar.textContent,
    ).join("");
  expect(["Tile museum", "Riverside walk", "Lunch together"].map(initials)).toEqual(["AM", "J", ""]);
  expect(everyone.querySelectorAll(".ag-add, .ag-resize, [draggable=true]")).toHaveLength(0);
  await user.keyboard("{Escape}");
  await visit("Tile museum");
  await absent("Riverside walk");

  const switchTo = async (name: string) =>
    user.click(await button(name, await screen.findByRole("group", { name: "View plan on " + day })));
  await user.click(await header());
  await switchTo("Jonah");
  await screen.findByRole("group", { name: /^Riverside walk,/ });
  await absent("Tile museum");
  await user.keyboard("{Escape}");
  await visit("Tile museum");

  await click("List");
  await switchTo("Jonah");
  await screen.findByRole("group", { name: /^Riverside walk,/ });
  await absent("Tile museum");
  await visit("Lunch together");
  await switchTo("You, Maya");
  await visit("Tile museum");
  await click("Grid");

  await openPlans();
  await click("Activities in Plan A");
  const inside = await screen.findByRole("group", { name: "Activities in Plan A" });
  expect(inside.textContent).toMatch(/Riverside walk.*10:00–11:00 AM/);
  expect(inside.textContent).not.toContain("Tile museum");
  await click("Cancel", await dialog());
  await viewAs("Jonah");
  await visit("Riverside walk");
  await absent("Tile museum");
  await visit("Lunch together");
  await reload();
  await visit("Riverside walk");
});

test("ending separate plans brings everyone and every visit back together", async () => {
  const day = "2027-05-05";
  const trip = plan(lisbon("Lisbon with friends", 2), "Tile museum", day, "10:00");
  await open(plan(trip, "Riverside walk", day, "10:00"));
  await user.click(await visit("Tile museum"));
  await click("Plan separately", await panel());
  await add("Maya");
  await click("Plan separately", await dialog());
  await closed();
  const resize = await button("Resize separate plans");
  await press(resize, "{ArrowDown}");
  await button(/^Separate plans for.*11:15 AM/);
  await press(await button("Resize separate plans"), "{ArrowUp}");
  await button(/^Separate plans for.*11:00 AM/);
  await openPlans();
  await click("End separate plans", await dialog());
  expect((await field("What happens to the visits?")).value).toBe("keep");
  await click("End separate plans", await dialog("End separate plans?"));
  await click("Keep overlap");
  await closed();
  await reload();
  for (const name of ["Tile museum", "Riverside walk"]) expect(await named(name)).toContain("Time conflict");
  expect(screen.queryByRole("button", { name: /^Separate plans for/ })).toBeNull();
});

test("a booking stays one shared visit, until somebody gets a copy without it", async () => {
  await open();
  await start(["Maya", "Jonah"]);
  await period(wednesday, "13:00", "16:00");
  const linked = /Keep and link/;
  expect((await field(linked)).checked).toBe(true);
  await select("Existing activities", "shared");
  expect(screen.queryByLabelText(linked)).toBeNull();
  await select("Existing activities", "fresh");
  await create();
  const pottery = "Pottery studio visit";
  expect(await named(pottery)).toMatch(/Booked.*3 attending/);
  await user.click(await visit(pottery));
  await change("Notes", { [visitNotes]: "Bring a bag" });
  await screen.findByText(/Updated for You, Maya, Jonah/);

  await viewAs("Maya");
  await user.click(await visit(pottery));
  await says(() => line("Notes"), "Bring a bag");
  await openLine("Attending");
  await click("Customize", await panel());
  await click("Jonah", await dialog("Customize attendance"));
  expect(await off("Make independent")).toBe(true);
  await click("Jonah", await dialog());
  await click("Make independent", await dialog());
  const copy = () => dialog("Make independent");
  await says(copy, /Maya, Jonah.*You will keep the original/);
  await says(copy, "Your booking won’t change");
  await click("Create independent visit");
  await says(() => dialog("Review confirmed bookings"), pottery);
  await click("Cancel", await dialog("Review confirmed bookings"));
  await click("Create independent visit", await copy());
  await click("Confirm attendance");
  await closed();
  expect(await named(pottery)).not.toMatch(/Booked|conflict/);
  await user.click(await visit(pottery));
  await openLine("Attending");
  await click("Customize", await panel());
  expect((await dialog("Customize attendance")).textContent).not.toContain("booking");
  await click("Cancel", await dialog());
  await viewAs("Alex (you)");
  expect(await named(pottery)).toContain("Booked");
  const copies = (await read()).visits.filter((v) => v.notes === "Bring a bag");
  expect(copies.map((v) => v.bookings.length).sort()).toEqual([0, 1]);

  await click("Manage travelers");
  await add("Priya");
  await click("Save travelers");
  await says(() => dialog("Review confirmed bookings"), "Hana House");
  await click("Confirm attendance");
  await closed();
  await viewAs("Priya");
  expect(await named(pottery)).not.toContain("Booked");
});

test("a failed save keeps every choice, and unfinished groups can't be saved", async () => {
  await open();
  await start(["Amy"]);
  await fill("Traveler name", "Lee");
  expect(await off("Plan separately")).toBe(true);
  await press(await field("Traveler name"), "{Enter}");
  await period(wednesday, "13:00", "16:00");
  await user.click(screen.getByText("Customize"));
  await select(/^Pottery studio/, "fresh");
  await select("Existing activities", "shared");
  const chosen = /Booked · Start fresh/;
  await screen.findByText(chosen);
  failNextSave("Storage full");
  await click("Plan separately", await dialog());
  await click("Confirm attendance");
  await says(async () => within(await dialog()).queryByRole("alert"), "Storage full");
  await screen.findByText(chosen);
  await create();
  await absent("Pottery studio visit");

  await openPlans();
  for (const name of ["Amy", "Lee"]) await place(name, "Plan B");
  expect(await off("Save changes")).toBe(true);
  await screen.findByText(/^Leave someone in another plan/);
  await place("Amy", "Plan A");
  expect(await off("Save changes")).toBe(false);
  failNextSave("Storage full");
  await click("Save changes", await dialog());
  await click("Confirm attendance");
  await says(async () => within(await dialog()).queryByRole("alert"), "Storage full");
  expect(screen.getByRole<HTMLInputElement>("radio", { name: "Lee, Plan B" }).checked).toBe(true);
});

test("moving separate plans asks about bookings, and carries each visit along", async () => {
  await open();
  await start(["Maya"]);
  await period(wednesday, "13:00", "16:00");
  await create();
  await openPlans();
  expect((await field("Move what’s inside along")).checked).toBe(true);
  await fill("Start date", "2027-04-09");
  await fill("Start time", "14:00");
  expect((await field("End date")).value).toBe("2027-04-09");
  expect((await field("End time")).value).toBe("17:00");
  await click("Save changes", await dialog());
  await says(() => dialog("Move a booked visit?"), /Apr 7.*Apr 9/);
  await click("Confirm move");
  await closed();
  await reload();
  expect(await named("Pottery studio visit")).toMatch(/3:00–4:30 PM.*Booked/);
});

test("another group can plan separately for days without disturbing the first", async () => {
  await open();
  await start(["Maya", "Jonah", "Alice"]);
  await fill("End date", wednesday);
  await fill("End time", "12:00");
  await click("Maya", await dialog());
  await create();
  await absent("Bamboo grove walk");
  await visit("Train,.*→ Arashiyama");
  await viewAs("Jonah");
  await openPlans();
  expect((await field("End date")).value).toBe(wednesday);
  await click("Add a plan", await dialog());
  await place("Jonah", "Plan C");
  await click("Save changes", await dialog());
  await closed();
  await absent("Bamboo grove walk");
  await viewAs("Alice");
  await visit("Bamboo grove walk");
  await visit("Pottery studio visit");
  await viewAs("Maya");
  await absent("Bamboo grove walk");
  await visit("Pottery studio visit");
});

test("an idea dropped on the calendar goes to the group on screen", async () => {
  await open();
  await start(["Maya", "Jonah"]);
  await fill("End time", "14:00");
  await click("Maya", await dialog());
  await create();
  const name = "Kyoto Railway Museum";
  const idea = await waitFor(() => {
    const found = [...document.querySelectorAll<HTMLElement>("aside .idea-card")];
    return found.find((card) => card.textContent!.includes(name))!;
  });
  await drag(idea, sampleTrip.startDate, "11:00");
  await visit(name);
  await viewAs("Jonah");
  await absent(name);
  await viewAs("Maya");
  await user.click(await visit(name));
  await openLine("Attending");
  await click("Customize", await panel());
  await click("Jonah", await dialog("Customize attendance"));
  await click("Save attendance");
  await click("Keep overlap");
  await closed();
  await viewAs("Jonah");
  await visit(name);
});

test("an empty separate plan can be filled by keyboard from List", async () => {
  const day = "2027-05-05";
  await open(lisbon("Lisbon with friends", 2));
  await start(["Maya"]);
  await click("Plan separately", await dialog());
  await closed();
  await click("List");
  const add = `New activity on ${day} at 10:00 AM`;
  await press(await button(add), "{Enter}");
  await click("More details", await popup());
  await says(() => line("Day and time"), /10:00/);
  await click("Cancel", await panel());
  await viewAs("Maya");
  await button(add);
});

test("switching travelers and sections keeps the zoom, and each window starts with yourself", async () => {
  await open();
  await click("Manage travelers");
  await add("Maya");
  await click("Save travelers");
  await click("Confirm attendance");
  await closed();
  await click("View settings");
  await select("Grid zoom", "Detailed");
  await user.keyboard("{Escape}");
  await viewAs("Maya");
  await click("Activities");
  await click("Itinerary");
  await reload();
  await button("Viewing itinerary: Maya");
  await click("View settings");
  expect((await screen.findByRole<HTMLOptionElement>("option", { name: "Detailed" })).selected).toBe(true);
  await user.keyboard("{Escape}");
  await click("Plan separately");
  await button("Create Maya’s plan");
  await user.keyboard("{Escape}");
  sessionStorage.clear();
  await reload();
  await button("Viewing itinerary: Alex");
});

test("the other plan chosen in the list doesn't stay behind in the grid", async () => {
  await open(apart);
  await click("List");
  await visit("Bamboo grove walk");
  await click("Maya", await screen.findByRole("group", { name: "View plan on 2027-04-06" }));
  await absent("Bamboo grove walk");
  await click("Grid");
  await visit("Bamboo grove walk");
});

test("a visit leaves its separate plan by dragging only after agreeing to share it", async () => {
  await open(apart);
  await drag(await visit("Bamboo grove walk"), wednesday, "18:00");
  const ask = () => dialog("Share Bamboo grove walk with everyone?");
  await click("Cancel", await ask());
  await closed();
  expect(await named("Bamboo grove walk")).toMatch(/10:00–11:30 AM/);
  await drag(await visit("Bamboo grove walk"), wednesday, "18:00");
  await click("Share", await ask());
  await closed();
  await viewAs("Maya");
  expect(await named("Bamboo grove walk")).toMatch(/6:00–7:30 PM/);
});

test("a time typed outside separate plans asks to share, and Cancel keeps what was typed", async () => {
  await open(apart);
  await user.click(await visit("Bamboo grove walk"));
  await openLine("Day and time");
  await fill("Start time", "18:00");
  await done();
  const ask = () => dialog("Share Bamboo grove walk with everyone?");
  await click("Cancel", await ask());
  expect((await field("Start time")).value).toBe("18:00");
  await done();
  await click("Share", await ask());
  await waitFor(async () => expect((await read()).visits.filter((v) => v.pathId)).toEqual([]));
  await viewAs("Maya");
  expect(await named("Bamboo grove walk")).toMatch(/6:00/);
});

test("separate plans dragged onto others stay put, and the message offers no useless Retry", async () => {
  const twice = planSeparately(apart, {
    time: makeRange(wednesday, "18:00", "20:00", apart.timeZone),
    forId: idFor("Maya"),
    joining: [idFor("Maya")],
    guests: [],
    action: "fresh",
    choices: {},
    keepBookings: true,
  });
  await open(twice);
  await drag(await header(), wednesday, "18:00");
  await screen.findByText(/^Couldn’t move the separate plans/);
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  expect((await read()).separatePlans[0]!.time).toEqual(apart.separatePlans[0]!.time);
});

test("ending separate plans can be cancelled without losing the people and plans just changed", async () => {
  await open(plan(allApart("Maya", "Kai"), "Tea ceremony", "2027-04-10", "11:30"));
  await openPlans();
  await place("Maya", "Plan A");
  await user.click(await field("Move what’s inside along"));
  await click("End separate plans", await dialog());
  await click("Cancel", await dialog("End separate plans?"));
  expect(screen.getByRole<HTMLInputElement>("radio", { name: "Maya, Plan A" }).checked).toBe(true);
  expect((await field("Move what’s inside along")).checked).toBe(false);
});

test("without moving what is inside, a new start only changes when separate plans begin", async () => {
  await open(apart);
  await openPlans();
  await user.click(await field("Move what’s inside along"));
  await fill("Start time", "09:00");
  expect((await field("End time")).value).toBe("11:30");
  await click("Save changes", await dialog());
  await closed();
  await button(/^Separate plans for.*9:00–11:30 AM/);
  expect(await named("Bamboo grove walk")).toMatch(/10:00–11:30 AM/);
});

test("a plan left without people goes away and gives everyone what it held", async () => {
  await open(allApart("Maya", "Kai"));
  await openPlans();
  await place("Maya", "Plan A");
  await screen.findByText(/^Plan B will go away/);
  await click("Save changes", await dialog());
  await closed();
  expect((await read()).separatePlans[0]!.paths.map((p) => p.travelerIds)).toEqual([
    [me, idFor("Maya")],
    [idFor("Kai")],
  ]);
});
