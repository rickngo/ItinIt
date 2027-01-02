import { expect, test } from "vitest";
import { emptyTrip, makeRange, timedLegs } from "../../lib/model";
import { type LegPlan, saveTransport } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import {
  click,
  dialog,
  failNextSave,
  field,
  fill,
  focused,
  gone,
  noAddWindow,
  noPanel,
  open,
  panel,
  popup,
  read,
  says,
  screen,
  user,
  waitFor,
  within,
} from "./app";
import { idFor, traveler } from "../ids";

const date = "2027-04-05";
const blank = () => {
  const trip = emptyTrip({ ...sampleTrip, id: idFor("legs"), title: "Several legs" });
  trip.travelers = [traveler(trip, "Alex")];
  return trip;
};
function railTrip() {
  const trip = blank();
  const leg = (id: string, from: string, to: string, depart: string, arrive: string): LegPlan => ({
    id: idFor(id),
    mode: { name: "Train", type: "Train" },
    route: { from, to },
    time: makeRange(date, depart, arrive, trip.timeZone),
    date,
    arrivalDate: date,
    departureZone: trip.timeZone,
    arrivalZone: trip.timeZone,
    booked: false,
  });
  return saveTransport(trip, undefined, [
    leg("one", "Tokyo", "Odawara", "09:00", "10:00"),
    leg("two", "Odawara", "Hakone", "11:00", "11:30"),
  ]);
}
const legsIn = async (place: () => Promise<HTMLElement>) =>
  within(await place()).findByRole("list", { name: "Legs" });
const legIn = async (place: () => Promise<HTMLElement>, name: RegExp) =>
  within(await legsIn(place)).findByRole("group", { name });
const row = (leg: HTMLElement) => within(leg).getAllByRole("button")[0];
const routes = async () => (await read()).transport[0].legs.map(({ route }) => `${route.from} ${route.to}`);
const times = async () => timedLegs(await read()).map((leg) => leg.time.end.instant);
const title = async () => (await panel()).querySelector("h2")!;

async function startAdding() {
  await open(blank());
  await click("Transport");
  await click("Add transport");
  await fill("From", "Tokyo");
  await fill("To", "Nagoya");
  await fill("Depart", "21:00");
  await fill("Arrive", "01:00");
}
async function openRails() {
  await open(railTrip());
  await click("Transport");
  await click(/Tokyo → Hakone/);
}

test("connections are added one under the other, and a leg can go between two", async () => {
  await startAdding();
  expect(await field("Arrival day")).toHaveProperty("value", "2027-04-06");
  await click("Add connection", await popup());
  const first = await legIn(popup, /Tokyo → Nagoya/);
  expect(row(first)).toHaveProperty("ariaExpanded", "false");
  expect(row(first).textContent).toContain("+1");
  expect(await field("From")).toHaveProperty("value", "Nagoya");
  expect(await field("Day")).toHaveProperty("value", "2027-04-06");
  await focused(await field("To"));
  await fill("To", "Osaka");
  await click("Add a leg after Tokyo → Nagoya", await popup());
  await fill("To", "Kyoto");
  await says(popup, /Kyoto → Nagoya/);
  await user.click(row(await legIn(popup, /Nagoya → Kyoto/)));
  await user.click(row(await legIn(popup, /Nagoya → Osaka/)));
  await fill("From", "Kyoto");
  await click("Add transport", await popup());
  await noAddWindow();
  expect(await routes()).toEqual(["Tokyo Nagoya", "Nagoya Kyoto", "Kyoto Osaka"]);
});

test("a wrong leg opens in Add transport, and removing it leaves the plain form", async () => {
  await startAdding();
  await click("Add connection", await popup());
  await user.click(row(await legIn(popup, /Nagoya → …/)));
  await click("Add transport", await popup());
  await says(() => legIn(popup, /Nagoya → …/), /Enter both the departure and arrival locations/);
  await focused(await field("To"));
  await click("Remove this leg", await popup());
  await gone(() => screen.queryByRole("list", { name: "Legs" }));
  expect(await field("To")).toHaveProperty("value", "Nagoya");
  await click("Add transport", await popup());
  await noAddWindow();
  expect(await routes()).toEqual(["Tokyo Nagoya"]);
});

test("two open legs are changed one after the other, and each is saved when it is left", async () => {
  await openRails();
  const first = await legIn(panel, /Tokyo → Odawara/);
  const second = await legIn(panel, /Odawara → Hakone/);
  await user.click(row(first));
  await user.click(row(second));
  await fill("Arrive", "10:30", first);
  await fill("Arrive", "12:00", second);
  await user.click(await title());
  await waitFor(async () => expect(await times()).toEqual(["2027-04-05T01:30:00Z", "2027-04-05T03:00:00Z"]));
  await says(panel, /30m in Odawara/);
  expect(row(first)).toHaveProperty("ariaExpanded", "true");
});

test("times that can’t be saved stay with their message, also when the panel closes or the leg folds", async () => {
  await openRails();
  const first = await legIn(panel, /Tokyo → Odawara/);
  await user.click(row(first));
  await fill("Arrive", "11:15", first);
  await click("Close panel", await panel());
  await says(panel, /before the previous arrival/);
  await user.click(row(first));
  await says(panel, /before the previous arrival/);
  await user.click(row(first));
  expect(await field("Arrive", first)).toHaveProperty("value", "11:15");
  await user.keyboard("{Escape}");
  expect(await field("Arrive", first)).toHaveProperty("value", "10:00");
  await click("Close panel", await panel());
  await noPanel();
  expect(await times()).toEqual(["2027-04-05T01:00:00Z", "2027-04-05T02:30:00Z"]);
});

test("a leg goes before the first one, of several and of a single leg", async () => {
  await openRails();
  await click("Add a leg before Tokyo → Odawara", await panel());
  const added = await legIn(panel, /… → Tokyo/);
  await focused(await field("From", added));
  await fill("From", "Ueno", added);
  await fill("Depart", "08:00", added);
  await fill("Arrive", "08:20", added);
  await user.click(await title());
  await waitFor(async () =>
    expect(await routes()).toEqual(["Ueno Tokyo", "Tokyo Odawara", "Odawara Hakone"]),
  );
  await says(panel, /40m in Tokyo/);

  await click("Transport");
  await click("Add transport");
  await fill("From", "Nara", await popup());
  await fill("To", "Osaka", await popup());
  await click("More details", await popup());
  await click("Add leg before", await panel());
  const before = await legIn(panel, /… → Nara/);
  await focused(await field("From", before));
});

test("one leg of saved transport becomes two, and a failed save keeps what was typed", async () => {
  await openRails();
  await click("Remove this leg", await openedLeg(/Odawara → Hakone/));
  await click("Remove", await dialog(/Remove Odawara → Hakone/));
  await gone(() => screen.queryByRole("list", { name: "Legs" }));
  await click("Add connection", await panel());
  const added = await legIn(panel, /Odawara → …/);
  await fill("To", "Atami", added);
  failNextSave("Full device");
  await user.click(await title());
  await says(panel, /Not saved/);
  await click("Retry");
  await says(panel, /Saved/);
  expect(await routes()).toEqual(["Tokyo Odawara", "Odawara Atami"]);
});
const openedLeg = async (name: RegExp) => {
  const leg = await legIn(panel, name);
  await user.click(row(leg));
  return leg;
};
