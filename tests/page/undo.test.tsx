import { expect, test } from "vitest";
import { agendaItems, emptyTrip, makeRange, newId, newRow, type Trip } from "../../lib/model";
import { addTravelers, applyItem, planSeparately } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { rpc } from "../cloudFixture";
import { apart } from "../trips";
import {
  button,
  card,
  click,
  closed,
  dialog,
  drag,
  failNextSave,
  field,
  fill,
  fireEvent,
  focused,
  open,
  person,
  press,
  read,
  reload,
  row,
  saved,
  says,
  screen,
  select,
  user,
  viewAs,
  waitFor,
  within,
  write,
} from "./app";

const [monday, wednesday] = ["2027-04-05", "2027-04-07"];
const [coffee, temple, lunch] = sampleTrip.visits;
const pottery = sampleTrip.visits.find((v) => v.bookings.length)!;
const at = (trip: Trip, id: string) => agendaItems(trip).find((i) => i.id === id)!;
const time = async (id: string) => at(await read(), id).time;
const alert = async () => within(await dialog()).queryByRole("alert");

const enabled = (name: string, on = true) =>
  waitFor(async () => expect((await button(name)).hasAttribute("disabled")).toBe(!on));
const disabled = (name: string) => enabled(name, false);
async function undo(name: "Undo" | "Redo" = "Undo") {
  await enabled(name);
  await click(name);
}
async function shift(name: string, minutes = "15") {
  fireEvent.click(await card(monday, name), { ctrlKey: true });
  await click("Shift time");
  await fill("Minutes", minutes, await dialog());
  await click("Apply changes");
  await closed();
}
async function moved(id: string, time: string, endTime: string) {
  const trip = await read();
  await write(applyItem(trip, { ...at(trip, id), time, endTime }));
}

test("a plan dropped where it was says nothing, so its Undo can't take back an earlier edit", async () => {
  await open(apart);
  const message = () => document.querySelector(".saved-feedback")?.textContent ?? "";
  await drag(await card(monday, "Morning coffee,"), wednesday, "06:00");
  await waitFor(() => expect(message()).toMatch("Morning coffee"));
  await saved();
  await drag(await card("2027-04-06", "Riverside soba,"), "2027-04-06", "12:00");
  await saved();
  expect(message()).toMatch("Morning coffee");
  await drag(await button(/^Separate plans for/), "2027-04-06", "10:00");
  await saved();
  expect(message()).toMatch("Morning coffee");
  await undo();
  await card(monday, "Morning coffee,");
});

test("edits unwind in order, by button and by keyboard, and text fields keep their own Undo", async () => {
  await open();
  await disabled("Undo");
  await shift("Morning coffee");
  await shift("Morning coffee");
  expect(await time(coffee!.id)).toBe("08:30");
  await click("Activities");
  await press(await field("Search activities"), "river{Control>}z{/Control}");
  expect(await time(coffee!.id)).toBe("08:30");
  await undo();
  await enabled("Redo");
  expect(await time(coffee!.id)).toBe("08:15");
  await user.tab();
  (document.activeElement as HTMLElement).blur();
  await user.keyboard("{Control>}z{/Control}");
  await disabled("Undo");
  expect(await time(coffee!.id)).toBe("08:00");
  await user.keyboard("{Meta>}{Shift>}z{/Shift}{/Meta}");
  await enabled("Undo");
  await user.keyboard("{Control>}y{/Control}");
  await disabled("Redo");
  expect(await time(coffee!.id)).toBe("08:30");
  await undo();
  await enabled("Redo");
  await click("Itinerary");
  await shift("Kiyomizu");
  await disabled("Redo");
});

test("Undo leaves a friend's work alone, and a step it blocks can be skipped", async () => {
  await open();
  await shift("Morning coffee");
  await moved(temple!.id, "10:15", "11:45");
  await card(monday, "Kiyomizu-dera,.*10:15");
  await undo();
  await enabled("Redo");
  expect(await time(coffee!.id)).toBe("08:00");
  expect(await time(temple!.id)).toBe("10:15");
  await undo("Redo");
  await disabled("Redo");
  await moved(coffee!.id, "08:20", "09:20");
  await card(monday, "Morning coffee,.*8:20");
  await undo();
  await says(() => dialog(), "newer work");
  await click("Skip this step");
  await disabled("Undo");
  expect(await time(coffee!.id)).toBe("08:20");
});

test("history belongs to one trip, and starts empty after a reload", async () => {
  await open();
  const second = emptyTrip({ ...sampleTrip, id: newId(), title: "Second trip" });
  await rpc(person.n, "save_trip", second, null);
  await reload();
  await shift("Morning coffee");
  await click(sampleTrip.title + " · My trips");
  await user.click(await within(await dialog()).findByText("Second trip"));
  await disabled("Undo");
  await click("Second trip · My trips");
  await user.click(await within(await dialog()).findByText(sampleTrip.title));
  await enabled("Undo");
  await reload();
  await disabled("Undo");
  await card(monday, "Morning coffee,.*8:15");
});

test("a selection shows its bookings before it moves, and is one step to undo", async () => {
  await open();
  await press(await button("Select"), "{Enter}");
  await press(await card(monday, "Morning coffee"), " ");
  await press(await card(wednesday, "Pottery studio"), "{Enter}");
  await click("List");
  await screen.findByText("2 selected");
  await click("Shift time");
  const agree = async () => user.click(await within(await dialog()).findByRole("checkbox"));
  const off = async () => (await button("Apply changes")).hasAttribute("disabled");
  await says(() => dialog(), "Reserved for");
  expect(await off()).toBe(true);
  await click("Cancel", await dialog());
  await click("Shift time");
  await agree();
  await fill("Minutes", "45", await dialog());
  expect(await off()).toBe(true);
  await agree();
  await click("Apply changes");
  await closed();
  expect(await time(coffee!.id)).toBe("08:45");
  expect(at(await read(), pottery.id)).toMatchObject({ time: "14:45", ticketTime: pottery.time });
  await undo();
  await agree();
  await click("Undo change");
  await closed();
  expect([await time(coffee!.id), await time(pottery.id)]).toEqual(["08:00", "14:00"]);
  await undo("Redo");
  await agree();
  await click("Redo change");
  await closed();
  expect(await time(pottery.id)).toBe("14:45");
});

test("Shift-click takes everything between, overlaps are shown first, and copies leave the original", async () => {
  await open();
  fireEvent.click(await card(monday, "Morning coffee"), { ctrlKey: true });
  fireEvent.click(await card(monday, "Kiyomizu"), { shiftKey: true });
  await screen.findByText("2 selected");
  await click("Move to day");
  await says(() => dialog(), "Bamboo grove walk");
  await click("Keep overlap");
  await closed();
  let trip = await read();
  expect([coffee, temple, lunch].map((v) => at(trip, v!.id).date)).toEqual([
    "2027-04-06",
    "2027-04-06",
    monday,
  ]);
  await undo();
  await enabled("Redo");
  fireEvent.click(await card(monday, "Morning coffee"), { ctrlKey: true });
  await click("Duplicate");
  await fill("First day of copies", "2027-04-09");
  await click("Duplicate plans");
  await closed();
  fireEvent.click(await card("2027-04-09", "Morning coffee"), { ctrlKey: true });
  await click("Remove");
  await click("Remove from itinerary");
  await closed();
  trip = await read();
  expect(trip.activities).toEqual(sampleTrip.activities);
  const plans = (t: Trip) => t.visits.map((v) => [v.id, v.time]);
  expect(plans(trip)).toEqual(plans(sampleTrip));
});

test("a selection that fails to save keeps its inputs, and is one step once it works", async () => {
  await open();
  await click("Select");
  await user.click(await card(monday, "Morning coffee"));
  await user.click(await card(monday, "Kiyomizu"));
  await click("Shift time");
  await fill("Minutes", "20");
  failNextSave("Storage full");
  await click("Apply changes");
  await waitFor(async () => expect(await alert()).not.toBeNull());
  await says(() => document.querySelector(".save-state"), "Not saved");
  expect((await read()).visits).toEqual(sampleTrip.visits);
  expect((await field("Minutes")).value).toBe("20");
  await fill("Minutes", "-1");
  await says(alert, "whole minutes");
  await fill("Minutes", "20");
  await click("Apply changes");
  await closed();
  await focused(await button("Select"));
  await undo();
  await enabled("Redo");
  await disabled("Undo");
  expect([await time(coffee!.id), await time(temple!.id)]).toEqual(["08:00", "10:00"]);
});

test("a friend's edit to a selected plan during the review stops the whole change", async () => {
  await open();
  await click("Select");
  await user.click(await card(monday, "Morning coffee"));
  await user.click(await card(monday, "Kiyomizu"));
  await click("Shift time");
  await moved(temple!.id, "10:15", "11:45");
  await click("Apply changes");
  await says(alert, "Another traveler");
  expect((await button("Apply changes")).hasAttribute("disabled")).toBe(true);
  await click("Cancel", await dialog());
  await card(monday, "Kiyomizu-dera,.*10:15");
  await disabled("Undo");
  expect([await time(coffee!.id), await time(temple!.id)]).toEqual(["08:00", "10:15"]);
});

test("selecting separate plans takes every group's visits, and says so", async () => {
  const people = ["Alex", "Emi", "Leo"].map((name, i) => ({
    ...newRow(sampleTrip, i ? name : "local-traveler"),
    name,
  }));
  await open(
    planSeparately(addTravelers(sampleTrip, people), {
      time: makeRange(monday, "09:30", "14:30", sampleTrip.timeZone),
      forId: "local-traveler",
      joining: ["local-traveler"],
      guests: [],
      action: "copy",
      choices: { [lunch!.id]: "shared" },
      keepBookings: true,
    }),
  );
  await click("Select");
  await user.click(screen.getAllByRole("button", { name: /separate plans/i })[0]!);
  await click("Shift time");
  await says(() => dialog(), /Includes every path.*|Emi/);
  await click("Apply changes");
  await closed();
  const times = async () => {
    const trip = await read();
    return people.map((p) =>
      agendaItems(trip, p.id)
        .filter((v) => v.title === "Kiyomizu-dera")
        .map((v) => v.time),
    );
  };
  expect(await times()).toEqual([["10:30"], ["10:30"], ["10:30"]]);
  await viewAs("Emi");
  await undo();
  await enabled("Redo");
  expect(await times()).toEqual([["10:00"], ["10:00"], ["10:00"]]);
});

test("editing activities together changes only the chosen fields, in one step", async () => {
  await open();
  await click("Activities");
  const title = async (name: string) => (await row(name)).querySelector(".activity-title")!;
  fireEvent.click(await title("Bamboo grove"), { metaKey: true });
  fireEvent.click(await title("Evening on"), { shiftKey: true });
  await screen.findByText("3 selected");
  await click("Edit activities");
  await select("Category", "food", await dialog());
  await select("Subcategory", "Café", await dialog());
  await fill(/^Region/, "North", await dialog());
  await fill(/^Subregion/, "Park", await dialog());
  await click("Apply changes");
  await closed();
  const trip = await read();
  const region = trip.regions.find((r) => r.name === "North")!.id;
  const edited = trip.activities.filter((a) => a.regionId === region);
  expect(edited).toHaveLength(3);
  for (const now of edited) {
    const before = sampleTrip.activities.find((a) => a.id === now.id)!;
    expect(now).toEqual({
      ...before,
      revision: now.revision,
      kind: "food",
      subcategory: "Café",
      regionId: region,
      subRegion: "Park",
    });
  }
  expect(trip.visits).toEqual(sampleTrip.visits);
  await undo();
  await enabled("Redo");
  const undone = await read();
  expect(undone.regions).toEqual(sampleTrip.regions);
  expect(undone.activities.map((a) => a.kind)).toEqual(sampleTrip.activities.map((a) => a.kind));
});
