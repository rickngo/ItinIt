import { expect, test, vi } from "vitest";
import { addDays, newRow, type Trip, validateTrip } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { manyRegions } from "../trips";
import {
  act,
  button,
  change,
  choose,
  click,
  dialog,
  done,
  failNextSave,
  field,
  fill,
  focused,
  line,
  moreDetails,
  noPanel,
  noWindow,
  open,
  openLine,
  panel,
  popup,
  read,
  reload,
  says,
  screen,
  select,
  user,
  waitFor,
  within,
  pickType,
} from "./app";

const day = sampleTrip.startDate;
const bare: Trip = { ...sampleTrip, stays: [] };
const nights = (n = 0) => [...document.querySelectorAll<HTMLElement>(`[data-night="${addDays(day, n)}"]`)];
const night = (n = 0) => nights(n)[0]?.closest<HTMLElement>(".night-segment") ?? nights(n)[0];
const openNight = async (n = 0) => user.click(within(nights(n)[0]).getAllByRole("button")[0]);
const startStay = async (n = 0) => {
  await openNight(n);
  await click("New stay", await popup());
  await moreDetails();
};
const next = () => document.querySelector<HTMLButtonElement>(".gap-link");
const said = async (name: Parameters<typeof line>[0]) =>
  (await line(name)).getAttribute("aria-label")!.replace(/^[^:]*: /, "");
const pickSaved = async (name: string) => {
  await user.type(await field("Name", await panel()), name);
  await user.click(await within(await panel()).findByRole("option", { name }));
};
const openPlaceToStay = async (name: string) =>
  user.click(
    within(await screen.findByRole("list", { name: "Places to stay" })).getByRole("button", {
      name: RegExp("^" + name),
    }),
  );
const book = async (reference: string) => {
  const window = await openLine("Booking");
  await fill("Confirmation number", reference, window);
  await done();
  await noWindow();
};
const options = () => [...document.querySelectorAll<HTMLElement>(".stay-options article")];
async function start(trip?: Trip) {
  await open(trip);
  await click("Stays");
}
const add = async () => click("Add stay", await panel());

test("three places to stay can be compared, and choosing one keeps the others and confirms nothing", async () => {
  await start(bare);
  await startStay();
  await fill("Name", "Kamo House", await panel());
  await pickType("General", "Stay");
  await change("Dates", { Checkout: "2027-04-07" });
  await change("Price", { Price: "40000", Currency: "JPY" });
  await book("KEEP-123");
  for (const [i, name] of ["Garden Hotel", "Hilltop Inn"].entries()) {
    await click(i ? "Add a place to stay to compare" : "Compare places to stay", await panel());
    await fill("Place to stay", name);
    await done();
    await openPlaceToStay(name);
    await pickType("General", "Stay");
    const price = await openLine("Price");
    expect((await field("Currency", price)).value).toBe("JPY");
    await fill("Price", i ? "21000" : "18000", price);
    await select("Rate", "nightly", price);
    await done();
    await click(/^Comparing/, await panel());
  }
  expect(options()).toHaveLength(3);
  await says(() => screen.getByLabelText("Compare places to stay", { selector: "section" }), /36,000/);
  await add();
  await says(() => night(), /Comparing · 3 options/);
  expect(night().textContent).not.toContain("Booked");

  await openNight();
  await click("Choose Garden Hotel", await panel());
  await says(() => dialog("Change a booked stay?"), /Your booking won’t change/);
  await click("Confirm move");
  await says(() => night(), /Garden Hotel/);
  const dates = await openLine("Dates");
  await fill("Check-in", "2027-04-07", dates);
  expect((await field("Checkout", dates)).value).toBe("2027-04-09");
  await fill("Checkout", "2027-04-08", dates);
  await says(() => dates, /No stay yet · Alex · Apr 5, Apr 6/);
  failNextSave("Device is full");
  await done();
  await says(() => dialog("Change a booked stay?"), /KEEP-123/);
  await click("Confirm move");
  await click("Retry");
  await click("Confirm move");
  await says(() => night(2), /Garden Hotel/);
  await reload();
  await click("Stays");
  await says(() => night(2), /Planned/);
  await openNight(2);
  expect(options().map((option) => option.textContent)).toEqual([
    expect.stringMatching(/Kamo House/),
    expect.stringMatching(/18,000/),
    expect.stringMatching(/21,000/),
  ]);
  await click("Open Kamo House");
  expect(await said("Booking")).toMatch(/KEEP-123.*Reserved for Apr 5 – Apr 7/);
  expect(await said("Price")).toMatch(/Price for Apr 5 – Apr 7/);
});

test("saved places to stay can be grouped, searched and compared together for one stay", async () => {
  const t = manyRegions(bare);
  const placeToStay = t.activities.find((a) => a.kind === "stay")!;
  for (const [name, region] of [
    ["Garden", "Gion"],
    ["River House", undefined],
    ["Inn", placeToStay.region],
  ] as const)
    t.activities.push({ ...placeToStay, ...newRow(t), name, region });
  validateTrip(t);
  await start(t);
  const regions = () =>
    [...document.querySelectorAll(".place-to-stay-region")].map((region) => region.textContent);
  expect(regions()).toEqual([
    expect.stringMatching(/Gion.*1/),
    expect.stringMatching(/Higashiyama.*2/),
    expect.stringMatching(/Unassigned.*1/),
  ]);
  const names = () => [...document.querySelectorAll(".place-to-stay-name")].map((name) => name.textContent);
  await fill("Search saved places to stay", "River House");
  await waitFor(() => expect(names()).toEqual(["River House"]));
  await fill("Search saved places to stay", "");
  await choose("Group", "None");
  await reload();
  await click("Stays");
  await button("Group");
  expect(regions()).toEqual([]);
  await click("Compare");
  for (const name of ["Garden", "Hana House", "River House", "Inn"]) await click(name);
  await fill("Search saved places to stay", "Garden");
  await says(() => document.querySelector(".selection-bar"), /4 selected/);
  await fill("Search saved places to stay", "");
  await click("Compare places to stay");
  expect(options()).toHaveLength(4);
  expect(options()[0].textContent).toContain("No price");
  expect(await said("Dates")).toMatch(/Apr 5 –/);
  await change("Dates", { Checkout: addDays(day, 3) });
  await add();
  await says(() => night(), /Comparing · 4 options/);
  await says(next, /Apr 8/);
  const [saved] = (await read()).stays;
  expect(saved.options).toHaveLength(4);
  expect(saved.bookings).toEqual([]);
});

test("a new comparison waits when its panel closes, and only Cancel discards it", async () => {
  await start(bare);
  await startStay();
  await pickSaved("Hana House");
  await change("Dates", { Checkout: "2027-04-08" });
  await click("Compare places to stay", await panel());
  await fill("Place to stay", "Bay House");
  await done();
  await click("Close panel");
  await focused(await button("Resume"));
  await user.keyboard("{Enter}");
  expect(await said("Dates")).toMatch(/Apr 8/);
  await says(panel, /Bay House/);
  await click("Cancel", await panel());
  expect(screen.queryByRole("button", { name: "Resume" })).toBeNull();
  await startStay();
  expect(await said("Dates")).toMatch(/Apr 6/);
  expect((await panel()).textContent).not.toContain("Bay House");
});

test("a place to stay leaves the comparison, and the one that is left is where the stay is planned", async () => {
  await start();
  await openNight();
  await click("Compare places to stay", await panel());
  await fill("Place to stay", "Bay House");
  await done();
  await noWindow();
  await says(() => night(), /Hana House/);
  await openPlaceToStay("Bay House");
  await click("Remove from comparison", await panel());
  await button("Compare places to stay", await panel());
  expect((await read()).stays).toMatchObject([
    { primaryActivityId: sampleTrip.stays[0].primaryActivityId, bookings: sampleTrip.stays[0].bookings },
  ]);
});

test("saved places to stay take a nightly price and cancellation policy before booking, show prompts, and sort by price", async () => {
  const t = structuredClone(bare);
  const first = t.activities.find((a) => a.kind === "stay")!;
  const second = { ...first, ...newRow(t), name: "Budget Inn" };
  const third = { ...first, ...newRow(t), name: "Unpriced Lodge" };
  t.activities.push(second, third);
  await start(t);

  await click("Add price per night to Hana House");
  await fill("Price per night", "220");
  await fill("Currency", "jpy");
  await select("Taxes and fees", "extra");
  await done();
  await noWindow();
  await says(panel, /JPY\s220/);

  await click("Add cancellation policy to Hana House");
  await fill("Cancellation policy", "Free until 48h before");
  await done();
  await noWindow();
  expect(await said("Cancellation policy")).toBe("Free until 48h before");

  await click("Add price per night to Budget Inn");
  expect((await field("Currency")).value).toBe("JPY");
  await fill("Price per night", "140");
  await select("Taxes and fees", "included");
  await done();
  await noWindow();

  await says(() => document.querySelector(`[data-activity="${first.id}"]`), /Free until 48h before.*220/);
  await says(() => document.querySelector(`[data-activity="${second.id}"]`), /140.*Fees included/);
  await says(() => document.querySelector(`[data-activity="${third.id}"]`), /Add policy.*Add price/);

  await choose("Sort", "Price");
  const names = [...document.querySelectorAll(".place-to-stay-name")].map((el) => el.textContent);
  expect(names).toEqual(["Budget Inn", "Hana House", "Unpriced Lodge"]);
});

test("adding and comparing saved places pre-fills nightly price independently, and changing dates before saving avoids a stale warning", async () => {
  const t = structuredClone(bare);
  const first = t.activities.find((a) => a.kind === "stay")!;
  first.nightlyPrice = { amount: 180, currency: "EUR", fees: "extra" };
  first.cancellationPolicy = "Free until 7 days before";
  const second = {
    ...first,
    ...newRow(t),
    name: "River Inn",
    nightlyPrice: { amount: 210, currency: "EUR", fees: "included" as const },
    cancellationPolicy: "Non-refundable",
  };
  t.activities.push(second);
  await start(t);

  await openNight();
  await click("Hana House", await popup());
  await fill("Checkout", "2027-04-08", await popup());
  await click("More details", await popup());
  expect(await said("Price")).toMatch(/540\.00.*180\.00 per night · Taxes extra/);
  expect(await said("Price")).not.toMatch(/Price for/);
  expect(await said("Cancellation")).toBe("Free until 7 days before");

  await click("Compare places to stay", await panel());
  await fill("Place to stay", "River Inn");
  await user.click(await within(await detailWindow()).findByRole("option", { name: "River Inn" }));
  await done();
  await noWindow();
  await says(
    () => screen.getByLabelText("Compare places to stay", { selector: "section" }),
    /Free until 7 days before/,
  );
  await says(
    () => screen.getByLabelText("Compare places to stay", { selector: "section" }),
    /630.*Non-refundable/,
  );
  await add();
  await noPanel();

  await openNight();
  await click("Open Hana House");
  await change("Price", { Price: "160", Rate: "nightly" });
  expect(await said("Price")).toMatch(/160\.00 per night/);
  const saved = await read();
  expect(saved.activities.find((a) => a.id === first.id)?.nightlyPrice?.amount).toBe(180);
  expect(saved.stays[0].options.find((o) => o.activityId === first.id)?.quote?.amount).toBe(160);
});

const detailWindow = async () =>
  waitFor(
    () => document.querySelector<HTMLElement>(".detail-window") ?? Promise.reject(Error("No detail window")),
  );

test("unbooked stays edit cancellation policy and cancel-by date without checking Booked, and deadlines still flag", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-03-21T07:00:00Z") });
  await start(bare);
  await startStay();
  await fill("Name", "Harbor Lodge", await panel());
  await pickType("General", "Stay");
  await change("Cancellation", { "Cancellation policy": "Free until Mar 25", "Cancel by": "2027-03-25" });
  expect(await said("Cancellation")).toBe("Cancel by Mar 25, Free until Mar 25");
  expect(await said("Booking")).toBe("Add booking");
  await add();
  await noPanel();

  await says(() => document.querySelector(".deadlines"), /Harbor Lodge · Cancel by Mar 25/);
  expect(night().textContent).toContain("Planned");
  expect(night().textContent).not.toContain("Booked");
  const saved = await read();
  expect(saved.stays[0].bookings).toEqual([]);
  expect(saved.stays[0].options[0].deadline).toBe("2027-03-25");
  expect(saved.activities.find((a) => a.name === "Harbor Lodge")?.cancellationPolicy).toBe(
    "Free until Mar 25",
  );
});

test("a failed save while editing a saved place's price keeps what was typed and can be retried", async () => {
  await start(bare);
  await click("Add price per night to Hana House");
  await fill("Price per night", "250");
  await fill("Currency", "CAD");
  failNextSave("Offline");
  await done();
  await noWindow();
  await says(async () => within(await panel()).findByRole("alert"), /Offline/);
  expect(await said("Price per night")).toMatch(/CAD\s250\.00/);
  await click("Retry", await panel());
  await waitFor(async () =>
    expect((await read()).activities.find((a) => a.kind === "stay")?.nightlyPrice).toEqual({
      amount: 250,
      currency: "CAD",
      fees: "unknown",
    }),
  );
});

test("a cancellation deadline moves on at midnight while the page stays open", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-03-25T14:00:00Z") });
  const stays = sampleTrip.stays.slice(0, 1).map((stay) => ({
    ...stay,
    bookings: [],
    options: stay.options.slice(0, 1).map((option) => ({ ...option, deadline: "2027-03-25" })),
  }));
  await start({ ...bare, stays });
  await says(() => document.querySelector(".deadlines"), /\(today\)/);
  vi.setSystemTime(new Date("2027-03-25T15:01:00Z"));
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  await waitFor(() => expect(document.querySelector(".deadlines")).toBeNull());
});
