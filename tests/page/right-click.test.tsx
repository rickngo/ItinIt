import { expect, test } from "vitest";
import { plan } from "../trips";
import { sampleTrip } from "../../lib/sampleTrip";
import { rpc } from "../cloudFixture";
import {
  button,
  card,
  click,
  closed,
  copyTrip,
  dialog,
  failNextSave,
  fireEvent,
  focused,
  gone,
  noPanel,
  open,
  panel,
  person,
  popup,
  read,
  row,
  screen,
  user,
  visitLink,
  waitFor,
  within,
} from "./app";

const monday = "2027-04-05";
const wednesday = "2027-04-07";
const kiyomizu = "Kiyomizu-dera";
const menu = () => document.querySelector<HTMLElement>(".context-menu");
const noMenu = () => gone(menu);

async function rightClick(target: HTMLElement, more = {}) {
  await waitFor(() => expect(target.closest("[inert]")).toBeNull());
  fireEvent.contextMenu(target, { button: 2, clientX: 5, clientY: 5, ...more });
}
async function openMenu(target: HTMLElement) {
  await rightClick(target);
  return waitFor(() => menu()!);
}
const words = () =>
  within(menu()!)
    .getAllByRole("button")
    .map((choice) => choice.textContent);
const choose = async (name: string) => click(name, await waitFor(() => menu()!));

test("each kind of plan offers what its panel can do", async () => {
  let trip = plan(copyTrip(sampleTrip), "Walk", wednesday, "16:30", { itineraryOnly: true });
  trip = plan(trip, "Old town", wednesday, "18:00", { holds: true });
  await open(trip);
  const short = ["Edit", "Move to day", "Duplicate"];
  const offered: [HTMLElement, string[]][] = [
    [await card(monday, kiyomizu), [...short, "Plan separately", "Add options", "Remove from itinerary"]],
    [await button(/^Walk, Quick item/), [...short, "Save as activity", "Delete"]],
    [await button(/^Old town, Parent activity/), [...short, "Remove from itinerary"]],
    [await button(/^Browse the bookshops/), [...short, "Add options", "Remove from itinerary"]],
    [await button("Check in Hana House"), [...short, "Remove from itinerary"]],
    [await button(/Kyoto Station (→|to) Arashiyama/), [...short, "Remove from itinerary"]],
  ];
  for (const [target, choices] of offered) {
    await openMenu(target);
    expect(words()).toEqual(choices);
    await user.keyboard("{Escape}");
    await noMenu();
  }
  expect(document.querySelector(".activity-panel")).toBeNull();
});

test("Edit opens the panel, and Add options its window", async () => {
  await open();
  await openMenu(await card(monday, kiyomizu));
  await choose("Edit");
  expect((await panel()).getAttribute("aria-label")).toBe("Kiyomizu-dera");
  await noMenu();
  await click("Close panel");
  await noPanel();
  await openMenu(await card(monday, kiyomizu));
  await choose("Add options");
  await waitFor(() => expect(document.querySelector(".detail-window")).not.toBeNull());
});

test("removing from the menu asks first, keeps the saved activity and returns after a failed save", async () => {
  await open();
  await openMenu(await card(monday, kiyomizu));
  await choose("Remove from itinerary");
  await click("Cancel", await dialog("Remove Kiyomizu-dera?"));
  await closed();
  await openMenu(await card(monday, kiyomizu));
  await choose("Remove from itinerary");
  failNextSave("Nope");
  await click("Remove", await dialog("Remove Kiyomizu-dera?"));
  await click("Retry");
  await waitFor(async () => {
    const trip = await read();
    const saved = trip.activities.find((a) => a.name === "Kiyomizu-dera")!;
    const planned = trip.visits.some((v) => v.plan.kind === "activity" && v.plan.activityId === saved.id);
    expect(planned).toBe(false);
  });
});

test("Move to day from the menu changes only that plan, without selecting", async () => {
  await open();
  await openMenu(await card(monday, kiyomizu));
  await choose("Move to day");
  const review = await dialog("Move to day · 1 item");
  expect((await button("Select")).getAttribute("aria-pressed")).toBe("false");
  fireEvent.change(within(review).getByLabelText("First day"), { target: { value: "2027-04-09" } });
  await click(/^(Apply changes|Keep overlap)$/, review);
  await closed();
  await card("2027-04-09", kiyomizu);
  await card(monday, "Morning coffee");
});

test("the menu of a selected plan acts on all that are selected", async () => {
  await open();
  await click("Select");
  await user.click(await card(monday, kiyomizu));
  await user.click(await card(monday, "Morning coffee"));
  await openMenu(await card(monday, kiyomizu));
  expect(menu()!.getAttribute("aria-label")).toBe("2 selected");
  expect(words()).toEqual(["Move to day", "Duplicate", "Remove"]);
  await choose("Duplicate");
  await dialog("Duplicate · 2 items");
});

test("free time offers what can be added there", async () => {
  await open();
  const gap = await button(/^Choose activity on 2027-04-05 at 9:00 AM/);
  await openMenu(gap);
  expect(words()).toEqual(["New activity", "Quick item", "Add transport"]);
  await choose("New activity");
  await within(await popup()).findByLabelText("Name");
  await user.keyboard("{Escape}");
  await openMenu(gap);
  await choose("Add transport");
  await within(await popup()).findByLabelText(/^From/);
});

test("the menu works by keyboard, and gives the focus back", async () => {
  await open();
  const visit = await card(monday, kiyomizu);
  visit.focus();
  await openMenu(visit);
  await focused(await button("Edit", menu()!));
  await user.keyboard("{ArrowUp}");
  await focused(await button("Remove from itinerary", menu()!));
  await user.keyboard("{ArrowDown}{ArrowDown}");
  await focused(await button("Move to day", menu()!));
  await user.keyboard("{Escape}");
  await noMenu();
  await focused(visit);
});

test("a finger held on a card opens no menu", async () => {
  await open();
  const touch = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
  Object.assign(touch, { pointerType: "touch" });
  fireEvent(await card(monday, kiyomizu), touch);
  expect(menu()).toBeNull();
  expect(screen.queryByRole("group", { name: "Kiyomizu-dera" })).toBeNull();
});

test("a view link has no menu", async () => {
  await open();
  await visitLink((await rpc(person.n, "change_view_link", person.id, "create"))!);
  const visit = await screen.findByRole("group", { name: /^Kiyomizu-dera/ });
  expect(fireEvent.contextMenu(visit, { button: 2 })).toBe(true);
  expect(menu()).toBeNull();
});

const sidebarRow = (name: string) =>
  waitFor(() => {
    const names = [...document.querySelectorAll<HTMLElement>("#planning-sidebar .library-name strong")];
    return names.find((each) => each.textContent!.includes(name))!.closest<HTMLElement>("button")!;
  });
const inList = (kind: "activity" | "stay" | "transport") =>
  waitFor(() => {
    const place = `.collection-view [data-${kind}]`;
    const found = document.querySelector<HTMLElement>(`${place} button:enabled, ${place}:enabled`);
    if (!found) throw Error("No " + kind);
    return found;
  });
const planned = ["Edit", "Move to day", "Duplicate"];

test("a saved activity offers the same in the sidebar and on its page", async () => {
  await open();
  await openMenu(await sidebarRow("Kyoto Railway Museum"));
  expect(words()).toEqual(["Edit", "Schedule", "Delete from library"]);
  await user.keyboard("{Escape}");
  await openMenu(await sidebarRow("Browse the bookshops"));
  expect(words()).toEqual([...planned, "Add options", "Remove from itinerary"]);
  await user.keyboard("{Escape}");
  await click("Activities");
  await openMenu(await row(kiyomizu));
  expect(menu()!.getAttribute("aria-label")).toBe(kiyomizu);
  expect(words()).toEqual(["Edit", "Add another visit", "Delete from library"]);
  await choose("Delete from library");
  const planning = await dialog("Delete Kiyomizu-dera?");
  within(planning).getByText("Remove its visits first.");
  expect(within(planning).getByRole<HTMLButtonElement>("button", { name: "Delete" }).disabled).toBe(true);
  await click("Cancel", planning);
  await closed();
  await openMenu(await row("Kyoto Railway Museum"));
  await choose("Edit");
  expect((await panel()).getAttribute("aria-label")).toBe("Kyoto Railway Museum");
  await openMenu(await row("Kyoto Railway Museum"));
  await choose("Delete from library");
  await click("Delete", await dialog("Delete Kyoto Railway Museum?"));
  await closed();
  await noPanel();
  expect((await read()).activities.some((a) => a.name === "Kyoto Railway Museum")).toBe(false);
});

test("a deletion that can’t be saved keeps the question open", async () => {
  await open();
  await click("Activities");
  await openMenu(await row("Kyoto Railway Museum"));
  await choose("Delete from library");
  failNextSave("Nope");
  const question = await dialog("Delete Kyoto Railway Museum?");
  await click("Delete", question);
  await within(question).findByRole("alert");
  await click("Delete", question);
  await closed();
});

test("stays and transport offer the same on their pages as on the itinerary, and the way there", async () => {
  await open();
  const everything = [...planned, "View on itinerary", "Remove from itinerary"];
  await click("Stays");
  await openMenu(await inList("activity"));
  expect(words()).toEqual(["Edit", "Add stay", "Delete from library"]);
  await user.keyboard("{Escape}");
  await openMenu(await inList("stay"));
  expect(words()).toEqual(everything);
  await choose("Move to day");
  await click("Cancel", await dialog("Move to day · 1 item"));
  await closed();
  await click("Transport");
  await openMenu(await inList("transport"));
  expect(words()).toEqual(everything);
  await choose("Remove from itinerary");
  const before = (await read()).transport.length;
  await click("Remove", await dialog(/^Remove .*Arashiyama/));
  await waitFor(async () => expect((await read()).transport).toHaveLength(before - 1));
});

test("View on itinerary leaves the list for the calendar", async () => {
  await open();
  await click("Stays");
  await openMenu(await inList("stay"));
  await choose("View on itinerary");
  await button("Check in Hana House");
});

test("the browser keeps its own menu in fields and while selecting", async () => {
  await open();
  await click("Activities");
  await row(kiyomizu);
  expect(fireEvent.contextMenu(document.querySelector(".collection-view input")!, { button: 2 })).toBe(true);
  await click("Select");
  expect(fireEvent.contextMenu(await row(kiyomizu), { button: 2 })).toBe(true);
  expect(menu()).toBeNull();
});
