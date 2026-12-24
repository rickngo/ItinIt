import { expect, test } from "vitest";
import {
  button,
  card,
  change,
  click,
  closed,
  dialog,
  done,
  fill,
  gone,
  line,
  noPanel,
  open,
  openLine,
  panel,
  popup,
  read,
  reload,
  row,
  says,
  screen,
  user,
  waitFor,
  within,
} from "./app";

const day = "2027-04-07";
const quick = async (name: string) => (await read()).activities.filter((a) => a.name === name);

/** Types a name that no activity has, in the window at the top of a day. */
async function add(name: string) {
  await click(`Add an activity on ${day}`);
  const choices = await popup();
  await fill("Search saved activities", name, choices);
  await within(choices).findByRole("button", { name: RegExp(`^Add “${name}”`) });
  await user.keyboard("{Enter}");
}

test("a name that matches nothing becomes a quick item, which no list shows", async () => {
  await open();
  await add("Pick up rental");
  await click(/^Pick up rental/);
  const form = within(await panel());
  await says(() => line("Day and time"), /Apr 7.*Anytime/);
  expect(
    form.queryByRole("button", { name: /^(Booking|Address|Website|Kind of|Add (booking|address))/ }),
  ).toBeNull();
  expect(form.queryByRole("group", { name: "Single or parent" })).toBeNull();
  await openLine("Notes");
  await fill("Notes", "Bring the license", await panel());
  await done();
  await change("Day and time", { "Start time": "20:00" });
  await reload();
  await card(day, "Pick up rental, Quick item, 8:00");
  expect(await quick("Pick up rental")).toMatchObject([{ itineraryOnly: true }]);

  await click(`Add an activity on ${day}`);
  await fill("Search saved activities", "Pick up", await popup());
  await says(popup, "No matching activities.");
  await user.keyboard("{Escape}");
  await click("Activities");
  await row("Kyoto Railway Museum");
  // The calendar is still there, out of sight.
  expect(screen.queryByRole("button", { name: /Pick up rental/ })).toBeNull();
});

test("a quick item can be named in its panel, and deleting it says that nothing is kept", async () => {
  await open();
  await click("Choose activity on 2027-04-05 at 11:30 AM · 1h gap");
  await click("Quick item", await popup());
  await says(() => line("Day and time"), /11:30 AM/);
  await click("Add to Monday");
  await says(panel, "Enter a name.");
  await fill("Name", "Walk to lunch", await panel());
  await click("Add to Monday");
  await noPanel();
  await click(/^Walk to lunch/);
  await click("Delete", await panel());
  await says(() => dialog("Delete Walk to lunch?"), "It isn’t saved anywhere else.");
  await click("Delete", await dialog("Delete Walk to lunch?"));
  await closed();
  await waitFor(async () => expect(await quick("Walk to lunch")).toEqual([]));
  await click("Undo");
  await button(/^Walk to lunch/);
  await waitFor(async () => expect(await quick("Walk to lunch")).toHaveLength(1));
});

test("Save as activity puts a quick item in the lists, and its panel gets the other lines", async () => {
  await open();
  await add("Boat ride");
  await click(/^Boat ride/);
  await click("Edit name");
  await fill("Name", "Harbor boat ride", await panel());
  await user.keyboard("{Enter}");
  await button(/^Harbor boat ride/);
  await click("Save as activity");
  await line("Booking");
  await gone(() =>
    within(document.querySelector<HTMLElement>(".visit-panel")!).queryByText("Save as activity"),
  );
  await click("Remove from itinerary", await panel());
  await click("Remove", await dialog());
  await closed();
  await click("Activities");
  await row("Harbor boat ride");
});
