import { expect, test, vi } from "vitest";
import { addDays, makeRange, newRow, type Trip, validateTrip } from "../../lib/model";
import { addTravelers } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { lisbon, manyRegions, save } from "../trips";
import {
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
  gone,
  line,
  me,
  moreDetails,
  noPanel,
  noWindow,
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
  tick,
  user,
  viewAs,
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

test("a new stay suggests a type from its name, and is added in its window", async () => {
  await start(bare);
  await openNight(1);
  await click("New stay", await popup());
  const pressed = async (name: string) =>
    (await button(name, await popup())).getAttribute("aria-pressed") === "true";
  expect(await pressed("General")).toBe(true);
  await fill("Name", "River apartment");
  expect(await pressed("Apartment")).toBe(true);
  await click("Guesthouse", await popup());
  await fill("Name", "River hotel");
  expect(await pressed("Guesthouse")).toBe(true);
  await fill("Checkout", "2027-04-05");
  await click("Add stay", await popup());
  await says(popup, /Choose a checkout after check-in/);
  await focused(await field("Checkout"));
  await fill("Checkout", "2027-04-08");
  await click("Add stay", await popup());
  await says(() => night(1), /River hotel/);
  const { activities, stays } = await read();
  expect(activities.find((a) => a.name === "River hotel")).toMatchObject({
    kind: "stay",
    subcategory: "Guesthouse",
  });
  expect(stays).toMatchObject([{ checkIn: "2027-04-06", checkOut: "2027-04-08" }]);
});

test("a saved place to stay is chosen from the list, keeps its type, and is only added by the button", async () => {
  await start(bare);
  await openNight(1);
  await user.keyboard("{ArrowDown}hana{Enter}");
  await focused(await field("Checkout"));
  expect((await field("Name", await popup())).value).toBe("Hana House");
  expect((await button("General", await popup())).matches(":disabled")).toBe(true);
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("button", { name: "Resume" })).toBeNull();
  expect((await read()).stays).toEqual([]);

  await openNight(1);
  await click("Hana House", await popup());
  await user.keyboard("{Enter}");
  await says(() => night(1), /Hana House/);
  const { activities, stays } = await read();
  expect(stays).toMatchObject([{ checkIn: "2027-04-06", checkOut: "2027-04-07" }]);
  expect(activities.filter((a) => a.kind === "stay")).toHaveLength(1);
});

const planned = (checkIn: string, checkOut: string): Trip => ({
  ...sampleTrip,
  stays: [{ ...sampleTrip.stays[0]!, checkIn, checkOut, bookings: [] }],
});

test("the place to stay of the night before extends its stay, picked or typed", async () => {
  await start(planned("2027-04-05", "2027-04-07"));
  await openNight(2);
  await click(/^Hana House/, await popup());
  await focused(await field("Checkout"));
  expect((await field("Check-in", await popup())).value).toBe("2027-04-05");
  await fill("Checkout", "2027-04-05");
  await user.click(
    within(await popup())
      .getAllByRole("button", { name: "Extend stay" })
      .at(-1)!,
  );
  await says(popup, /Choose a checkout after check-in/);
  await fill("Checkout", "2027-04-08");
  await user.keyboard("{Enter}");
  await says(() => night(2), /Hana House/);
  expect((await read()).stays).toMatchObject([{ checkIn: "2027-04-05", checkOut: "2027-04-08" }]);

  await openNight(3);
  await click("New stay", await popup());
  await fill("Name", "hana house");
  await user.keyboard("{Enter}");
  await says(() => night(3), /Hana House/);
  const { activities, stays } = await read();
  expect(stays).toMatchObject([{ checkIn: "2027-04-05", checkOut: "2027-04-09" }]);
  expect(activities.filter((a) => a.kind === "stay")).toHaveLength(1);
});

test("the night before a stay extends it too, and a switch keeps the nights separate", async () => {
  await start(planned("2027-04-07", "2027-04-08"));
  await openNight(1);
  await click(/^Hana House/, await popup());
  await user.keyboard("{Enter}");
  await says(() => night(1), /Hana House/);
  expect((await read()).stays).toMatchObject([{ checkIn: "2027-04-06", checkOut: "2027-04-08" }]);

  await openNight(3);
  await click(/^Hana House/, await popup());
  await click("Separate stay", await popup());
  expect((await field("Check-in", await popup())).value).toBe("2027-04-08");
  await click("Add stay", await popup());
  await says(() => night(3), /Hana House/);
  expect((await read()).stays).toMatchObject([
    { checkIn: "2027-04-06", checkOut: "2027-04-08" },
    { checkIn: "2027-04-08", checkOut: "2027-04-09" },
  ]);
});

test("extending a booked stay asks first and keeps its reservation", async () => {
  const [stay] = sampleTrip.stays;
  await start({ ...sampleTrip, stays: [{ ...stay!, checkOut: "2027-04-07" }] });
  const extend = async () => {
    await openNight(2);
    await click(/^Hana House/, await popup());
    await user.keyboard("{Enter}");
  };
  await extend();
  await click("Cancel", await dialog("Change a booked stay?"));
  expect((await read()).stays).toMatchObject([{ checkOut: "2027-04-07" }]);
  await extend();
  await click("Confirm move", await dialog("Change a booked stay?"));
  await says(() => night(2), /Hana House/);
  const [longer] = (await read()).stays;
  expect(longer).toMatchObject({ checkOut: "2027-04-08" });
  expect(longer!.bookings).toHaveLength(1);
});

test("a stay that isn't finished or saved keeps what was entered", async () => {
  await start(bare);
  await openNight();
  await click("New stay", await popup());
  await fill("Name", "Lodge");
  await fill("Checkout", "2027-04-08");
  await user.keyboard("{Escape}");
  await click("Resume");
  expect((await field("Name", await panel())).value).toBe("Lodge");
  expect(await said("Dates")).toMatch(/Apr 8/);
  await click("Cancel", await panel());

  await openNight();
  await click("New stay", await popup());
  await fill("Name", "Lodge");
  failNextSave("Device is full");
  await click("Add stay", await popup());
  await says(async () => within(await panel()).findByRole("alert"), "Device is full");
  await add();
  await noPanel();
  expect((await read()).stays).toHaveLength(1);
});

test("a night that needs no stay takes one press, and Undo takes it back", async () => {
  await start(bare);
  await openNight(2);
  await click(/^No stay needed this night/, await popup());
  await says(() => night(2), /No stay needed/);
  await click("Undo");
  await says(() => night(2), /No stay yet/);
});

test("saved places to stay are suggested only once you type, so they never cover the types", async () => {
  await start(bare);
  await startStay();
  const name = await field("Name", await panel());
  await user.click(name);
  await user.keyboard("{ArrowDown}");
  expect(screen.queryByRole("listbox")).toBeNull();
  await user.keyboard("hana");
  await screen.findByRole("option", { name: "Hana House" });
});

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

test("each traveler sees their own stay and missing nights, and can say a night needs none", async () => {
  const names = [me, "Maya"].map((id) => ({ ...newRow(bare, id), name: id === me ? "Alex" : id }));
  await start(addTravelers(bare, names));
  for (const [i, name] of ["Kyoto Inn", "Nara Lodge"].entries()) {
    await startStay();
    await fill("Name", name, await panel());
    await pickType("General", "Stay");
    if (!i) await change("Dates", { Checkout: "2027-04-07" });
    await tick(i ? "Alex" : "Maya", await openLine("Staying"));
    await done();
    await add();
    await says(() => night(), RegExp(name));
    if (!i) await viewAs("Maya");
  }
  await says(() => night(1), /No stay yet/);
  await says(next, /Apr 6/);
  await openNight(1);
  await click("New stay", await popup());
  await moreDetails();
  await click("No stay needed this night");
  await fill("Explanation", "With friends");
  await done();
  await noWindow();
  await says(() => night(1), /With friends/);
  await says(next, /Apr 7/);
  await click("Itinerary");
  const row = () => document.querySelector(".ag-stays");
  await says(row, /Nara Lodge/);
  expect(row()!.textContent).not.toContain("Kyoto Inn");
  await viewAs("Alex (you)");
  await says(row, /Kyoto Inn/);
  expect(row()!.textContent).not.toContain("Nara Lodge");
});

test("a night in transit can be overruled and restored, and gives way to a stay", async () => {
  const t = structuredClone(bare);
  const leg = {
    id: "night-train",
    type: "Train" as const,
    time: makeRange(day, "23:00", "06:00", t.timeZone),
    route: { from: "Kyoto", to: "Osaka" },
  };
  t.transport.push({ ...newRow(t), legs: [leg] });
  await start(t);
  await says(() => night(), /In transit/);
  await says(next, /Apr 6/);
  for (const status of ["No stay yet", ""]) {
    await openNight();
    await click(/Change/, await popup());
    await select(/^Mon, Apr 5/, status);
    await done();
    await noPanel();
    await says(() => night(), status ? /No stay yet/ : /In transit/);
    await says(next, status ? /Apr 5/ : /Apr 6/);
  }
  await openNight();
  await click("Hana House", await popup());
  await click("Add stay", await popup());
  await says(() => night(), /Hana House/);
});

test("a stay's check-in goes on the calendar at the planned arrival", async () => {
  await start();
  await user.click(document.querySelector<HTMLElement>(".ideas.full .idea-card")!);
  await change("Check-in and checkout", { "Check-in from": "14:00", "Checkout by": "10:00" });
  await openNight();
  await change("Arrival and departure", { "You arrive": "21:30" });
  await noWindow();
  expect(await said("Arrival and departure")).toBe("Arrive 9:30 PM, Check in from 2:00 PM, out by 10:00 AM");
  await openLine("Arrival and departure");
  await click("Add check-in to the itinerary");
  await says(() => line("Day and time"), /9:30–9:45 PM/);
  await click(/^Add to /, await panel());
  await screen.findByRole("button", { name: /^Check in,.*9:30–9:45 PM/ });
});

test("a booking and price follow the place to stay, a fee keeps the price's dates, and a wrong link is shown", async () => {
  await start(bare);
  await startStay();
  await fill("Name", "Lodge", await panel());
  await pickType("General", "Stay");
  await change("Price", { Price: "82000", Currency: "JPY" });
  await change("Dates", { Checkout: "2027-04-08" });
  await select("Taxes and fees", "included", await openLine("Price"));
  await done();
  await noWindow();
  expect(await said("Price")).toMatch(/Taxes included, Price for Apr 5 – Apr 6$/);
  await book("L1234");
  await change("Booking", { "Booking link": "ftp://example.test" });
  await focused(await field("Booking link"));
  await fill("Booking link", "https://example.test");
  await done();
  await noWindow();
  await add();
  await noPanel();
  for (const n of [0, 1]) {
    const cell = within(nights(n)[0]).getAllByRole("button")[0];
    expect(cell.getAttribute("aria-description")).toMatch(/Booked/);
  }
  expect((await read()).stays[0].options).toMatchObject([{ link: "https://example.test" }]);
});

test("a link to a place to stay that isn’t booked yet can be seen without opening it", async () => {
  await start(bare);
  await startStay();
  await fill("Name", "Lodge", await panel());
  await pickType("General", "Stay");
  await openLine("Booking");
  await user.click(await field("Booked"));
  await fill("Booking link", "https://example.test");
  await done();
  await noWindow();
  expect(await said("Booking")).toBe("Link");
});

test("a cancellation deadline is flagged from seven days ahead", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-03-21T07:00:00Z") });
  const t = structuredClone(sampleTrip);
  const [stay] = t.stays;
  const other = {
    ...t.activities.find((a) => a.id === stay.primaryActivityId)!,
    ...newRow(t),
    name: "Terrace",
  };
  t.activities.push(other);
  stay.options = [
    { activityId: stay.primaryActivityId!, deadline: "2027-03-28" },
    { activityId: other.id, deadline: "2027-03-29" },
  ];
  await start(t);
  const deadlines = () => document.querySelector(".deadlines");
  await says(deadlines, /Hana House/);
  expect(deadlines()!.textContent).not.toContain("Terrace");
  await user.click(deadlines()!.querySelector("button")!);
  expect(options()).toHaveLength(2);
});

test("two reservations at one place to stay stay separate, from every place that opens them", async () => {
  const t = { ...structuredClone(bare), endDate: addDays(day, 13) };
  const activityId = sampleTrip.stays[0].primaryActivityId!;
  for (const [from, to, reference, amount] of [
    [1, 5, "EARLY", 40000],
    [5, 9, "LATE", 80000],
  ] as const) {
    const dates = { checkIn: addDays(day, from), checkOut: addDays(day, to) };
    const quote = { dates, basis: "total", currency: "JPY", fees: "included", amount } as const;
    t.stays.push({
      ...newRow(t),
      ...dates,
      primaryActivityId: activityId,
      bookings: [{ activityId, reference, reserved: dates }],
      options: [{ activityId, deadline: addDays(day, from - 1), quote }],
    });
  }
  validateTrip(t);
  await start(t);
  expect(document.querySelectorAll(".night-strip ol")).toHaveLength(2);
  for (const n of [1, 4, 5, 6, 7, 8]) expect(nights(n)[0].textContent).toContain("Hana House");
  const checkout = (n: number) => nights(n)[0].querySelector(".night-checkout")?.textContent!.trim();
  expect([1, 5, 9].map(checkout)).toEqual([undefined, "Hana House", "Hana House"]);
  const bookings = [...document.querySelectorAll<HTMLElement>(".place-to-stay-reservations button")];
  expect(bookings.map((booking) => booking.textContent)).toEqual(["Booked · Apr 6", "Booked · Apr 10"]);
  const cell = (n: number) => within(nights(n)[0]).getAllByRole("button").at(-1)!;
  for (const [trigger, early] of [
    [cell(5), false],
    [cell(8), false],
    [bookings[1], false],
    [bookings[0], true],
  ] as const) {
    await press(trigger, "{Enter}");
    expect(await said("Dates")).toMatch(early ? /Apr 6 – .*Apr 10/ : /Apr 10 – .*Apr 14/);
    expect(await said("Booking")).toMatch(early ? /EARLY/ : /LATE/);
    await press(await button("Close panel", await panel()), "{Enter}");
    await focused(trigger);
  }
});

test("the next night without a stay moves on, wraps, skips what needs none and disappears", async () => {
  const trip = save(lisbon("Three nights"), "stay", "Hana House");
  await start(trip);
  const visit = async (n: number) => {
    await user.click(next()!);
    await click("New stay", await popup());
    await moreDetails();
    expect(await said("Dates")).toContain("May " + (5 + n) + " –");
  };
  for (const n of [0, 1, 2, 0]) {
    await visit(n);
    await click("Cancel", await panel());
  }
  for (const n of [1, 2, 0]) {
    await says(next, "May " + (5 + n));
    await visit(n);
    if (n === 1) {
      await click("No stay needed this night");
      await done();
      await noPanel();
    } else {
      await pickSaved("Hana House");
      await add();
      await noPanel();
    }
  }
  await gone(next);
  expect((await read()).stays).toHaveLength(2);
});

test("Departure goes to the calendar", async () => {
  await start();
  await click(/Departure/);
  await screen.findByRole("region", { name: /daily agenda/ });
});

test("saved places to stay start sorted from A to Z", async () => {
  const t = structuredClone(bare);
  const placeToStay = t.activities.find((a) => a.kind === "stay")!;
  for (const name of ["River House", "Inn", "Garden"])
    t.activities.push({ ...placeToStay, ...newRow(t), name });
  await start(t);
  const names = [...document.querySelectorAll(".place-to-stay-name")].map((name) => name.textContent);
  expect(names).toEqual(["Garden", "Hana House", "Inn", "River House"]);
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

test("two stays on the same nights are both shown, and the last night can be booked", async () => {
  const t = structuredClone(sampleTrip);
  const second = { ...t.activities.find((a) => a.kind === "stay")!, ...newRow(t), name: "Garden House" };
  t.activities.push(second);
  t.stays.push({
    ...newRow(t),
    options: [{ activityId: second.id }],
    primaryActivityId: second.id,
    checkIn: addDays(day, 3),
    checkOut: addDays(t.endDate, 1),
    bookings: [{ activityId: second.id, reference: "GARDEN" }],
  });
  validateTrip(t);
  await start(t);
  expect(nights(3)).toHaveLength(2);
  await says(() => document.querySelector(".night-summary"), /6 nights/);
  expect(document.querySelector(".gap-link, .departure")).toBeNull();
  for (const name of ["Garden House", "Hana House"]) {
    const cell = nights(3).find((each) => each.textContent!.includes(name))!;
    await user.click(within(cell).getByRole("button", { name: RegExp(name) }));
    await within(await panel()).findByRole("heading", { name });
    await click("Close panel");
  }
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
