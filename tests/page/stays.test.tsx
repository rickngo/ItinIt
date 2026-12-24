import { expect, test, vi } from "vitest";
import { addDays, makeRange, newRow, type Trip, validateTrip } from "../../lib/model";
import { addTravelers } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { lisbon, save } from "../trips";
import {
  button,
  choose,
  click,
  dialog,
  failNextSave,
  field,
  fill,
  focused,
  gone,
  me,
  noPanel,
  open,
  panel,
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
} from "./app";

const day = sampleTrip.startDate;
const bare: Trip = { ...sampleTrip, stays: [] };
const nights = (n = 0) => [...document.querySelectorAll<HTMLElement>(`[data-night="${addDays(day, n)}"]`)];
/** What a night says, with the hotel that covers it. */
const night = (n = 0) => nights(n)[0]?.closest<HTMLElement>(".night-segment") ?? nights(n)[0];
const openNight = async (n = 0) => user.click(within(nights(n)[0]).getAllByRole("button")[0]);
const next = () => document.querySelector<HTMLButtonElement>(".gap-link");
const value = async (label: string) => (await field(label, await panel())).value;
const options = () => [...document.querySelectorAll<HTMLElement>(".stay-options article")];
async function start(trip?: Trip) {
  await open(trip);
  await click("Stays");
}
const add = async () => click("Add stay", await panel());
async function saveStay() {
  await click("Save changes", await panel());
  await noPanel();
}

test("three hotels can be compared, and choosing one keeps the others and confirms nothing", async () => {
  await start(bare);
  await openNight();
  const edit = await panel();
  await fill("Name", "Kamo House", edit);
  await fill("Checkout", "2027-04-07", edit);
  await fill("Price", "40000", edit);
  await fill("Currency", "JPY", edit);
  await tick("Booked", edit);
  await fill("Confirmation number", "KEEP-123", edit);
  for (const [i, name] of ["Garden Hotel", "Hilltop Inn"].entries()) {
    await click(i ? "Add another hotel" : "Compare hotels");
    await fill("Another hotel", name, edit);
    await click("Add option");
    await select("Rate", "nightly", edit);
    await fill("Price", i ? "21000" : "18000", edit);
  }
  expect(options()).toHaveLength(3);
  // 18,000 a night, for two nights.
  await says(() => screen.getByLabelText("Compare hotels", { selector: "section, div" }), /36,000/);
  await add();
  await says(() => night(), /Comparing · 3 options/);
  expect(night().textContent).not.toContain("Booked");

  await openNight();
  await click("Choose Garden Hotel");
  await select("Move entire stay", "2027-04-07", await panel());
  expect(await value("Checkout")).toBe("2027-04-09");
  await fill("Checkout", "2027-04-08", await panel());
  const impact = () => document.querySelector(".stay-impact");
  await says(impact, /No stay yet · Alex · Apr 5, Apr 6/);
  await says(impact, /Original quote/);
  // The draft waits while somebody looks at the calendar.
  await click("Itinerary");
  await click("Resume");
  expect(await value("Checkout")).toBe("2027-04-08");
  failNextSave("Device is full");
  await click("Save changes");
  await says(() => dialog("Change a booked stay?"), /KEEP-123/);
  await click("Confirm move");
  await says(async () => within(await panel()).findByRole("alert"), /Device is full/);
  await click("Save changes");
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
  await click("Edit option Kamo House");
  expect(await value("Confirmation number")).toBe("KEEP-123");
});

test("each traveler sees their own hotel and missing nights, and can say a night needs none", async () => {
  const names = [me, "Maya"].map((id) => ({ ...newRow(bare, id), name: id === me ? "Alex" : id }));
  await start(addTravelers(bare, names));
  for (const [i, name] of ["Kyoto Inn", "Nara Lodge"].entries()) {
    await openNight();
    await fill("Name", name, await panel());
    if (!i) await fill("Checkout", "2027-04-07", await panel());
    await user.click(within(await panel()).getByRole("checkbox", { name: i ? "Alex" : "Maya" }));
    await add();
    await says(() => night(), RegExp(name));
    if (!i) await viewAs("Maya");
  }
  await says(() => night(1), /No stay yet/);
  await says(next, /Apr 6/);
  await openNight(1);
  await click("No stay needed?");
  await fill("Explanation", "With friends", await panel());
  await saveStay();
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

test("a night in transit can be overruled and restored, and gives way to a hotel", async () => {
  const t = structuredClone(bare);
  const train = t.activities.find((a) => a.kind === "transport")!;
  t.visits.push({
    ...newRow(t),
    time: makeRange(day, "23:00", "06:00", t.timeZone),
    regionBlockId: null,
    route: { from: "Kyoto", to: "Osaka" },
    plan: { kind: "activity", activityId: train.id },
    bookings: [],
  });
  await start(t);
  await says(() => night(), /In transit/);
  await says(next, /Apr 6/);
  for (const status of ["Needs accommodation", ""]) {
    await openNight();
    await click(/Change|No stay needed/, await panel());
    await select("Night", status, await panel());
    await saveStay();
    await says(() => night(), status ? /No stay yet/ : /In transit/);
    await says(next, status ? /Apr 5/ : /Apr 6/);
  }
  await openNight();
  await select("Saved hotel", "Hana House", await panel());
  await add();
  await says(() => night(), /Hana House/);
});

test("a stay's check-in goes on the calendar at the planned arrival", async () => {
  await start();
  await user.click(document.querySelector<HTMLElement>(".ideas.full .idea-card")!);
  await fill("Hotel check-in", "14:00");
  await fill("Hotel checkout", "10:00");
  await screen.findByText(/saved$/);
  await openNight();
  await fill("Planned arrival", "21:30", await panel());
  await saveStay();
  await openNight();
  await says(panel, /Hotel policy · In 2:00 PM · Out 10:00 AM/);
  await click("Schedule check-in");
  expect(await value("Start time")).toBe("21:30");
  expect(await value("End time")).toBe("21:45");
  await click("Add visit");
  await screen.findByRole("button", { name: /^Check In,.*9:30–9:45 PM/ });
});

test("each hotel keeps its own confirmation, a fee keeps the quote's dates, and a wrong link is shown", async () => {
  await start(bare);
  await openNight();
  const edit = await panel();
  await fill("Name", "Lodge", edit);
  await fill("Price", "82000", edit);
  await fill("Currency", "JPY", edit);
  await fill("Checkout", "2027-04-08", edit);
  await select("Taxes and fees", "included", edit);
  await says(() => edit.querySelector(".stay-impact"), /Original quote for Apr 5 – Apr 6/);
  await tick("Booked", edit);
  await fill("Confirmation number", "L1234", edit);
  await select("Saved hotel", "Hana House", edit);
  expect(await value("Price")).toBe("");
  expect(await field("Booked", edit)).toHaveProperty("checked", false);
  await select("Saved hotel", "", edit);
  expect(await value("Confirmation number")).toBe("L1234");
  await fill("Booking link", "ftp://example.test", edit);
  await add();
  await focused(await field("Booking link", edit));
  await fill("Booking link", "https://example.test", edit);
  await add();
  await noPanel();
  for (const n of [0, 1]) {
    const cell = within(nights(n)[0]).getAllByRole("button")[0];
    expect(cell.getAttribute("aria-description")).toMatch(/Booked/);
  }
});

test("a cancellation deadline is flagged from seven days ahead", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-03-21T07:00:00Z") });
  const t = structuredClone(sampleTrip);
  const [stay] = t.stays;
  const other = { ...t.activities.find((a) => a.id === stay.activityId)!, ...newRow(t), name: "Terrace" };
  t.activities.push(other);
  stay.options = [
    { activityId: stay.activityId, deadline: "2027-03-28" },
    { activityId: other.id, deadline: "2027-03-29" },
  ];
  await start(t);
  const deadlines = () => document.querySelector(".deadlines");
  await says(deadlines, /Hana House/);
  expect(deadlines()!.textContent).not.toContain("Terrace");
  await user.click(deadlines()!.querySelector("button")!);
  expect(options()).toHaveLength(2);
});

test("two reservations at one hotel stay separate, from every place that opens them", async () => {
  const t = { ...structuredClone(bare), endDate: addDays(day, 13) };
  const { activityId } = sampleTrip.stays[0];
  for (const [from, to, reference, amount] of [
    [1, 5, "EARLY", 40000],
    [5, 9, "LATE", 80000],
  ] as const) {
    const dates = { checkIn: addDays(day, from), checkOut: addDays(day, to) };
    const quote = { dates, basis: "total", currency: "JPY", fees: "included", amount } as const;
    t.stays.push({
      ...newRow(t),
      ...dates,
      activityId,
      bookings: [{ activityId, reference, reserved: dates }],
      options: [{ activityId, deadline: addDays(day, from - 1), quote }],
    });
  }
  validateTrip(t);
  await start(t);
  expect(document.querySelectorAll(".night-strip ol")).toHaveLength(2);
  // Every night names its hotel, on both sides of the week's end.
  for (const n of [1, 4, 5, 6, 7, 8]) expect(nights(n)[0].textContent).toContain("Hana House");
  // One reservation ends as the next begins.
  const checkout = (n: number) => nights(n)[0].querySelector(".night-checkout")?.textContent!.trim();
  expect([1, 5, 9].map(checkout)).toEqual([undefined, "Hana House", "Hana House"]);
  const bookings = [...document.querySelectorAll<HTMLElement>(".hotel-reservations button")];
  expect(bookings.map((booking) => booking.textContent)).toEqual(["Booked · Apr 6", "Booked · Apr 10"]);
  const cell = (n: number) => within(nights(n)[0]).getAllByRole("button").at(-1)!;
  for (const [trigger, early] of [
    [cell(5), false],
    [cell(8), false],
    [bookings[1], false],
    [bookings[0], true],
  ] as const) {
    await press(trigger, "{Enter}");
    expect(await value("Check-in")).toBe(addDays(day, early ? 1 : 5));
    expect(await value("Checkout")).toBe(addDays(day, early ? 5 : 9));
    expect(await value("Confirmation number")).toBe(early ? "EARLY" : "LATE");
    await press(await button("Cancel", await panel()), "{Enter}");
    await focused(trigger);
  }
});

test("the next night without a stay moves on, wraps, skips what needs none and disappears", async () => {
  const trip = save(lisbon("Three nights"), "hotel", "Hana House");
  await start(trip);
  const visit = async (n: number) => {
    await user.click(next()!);
    expect(await value("Check-in")).toBe(addDays(trip.startDate, n));
  };
  for (const n of [0, 1, 2, 0]) {
    await visit(n);
    await click("Cancel", await panel());
  }
  // The last stop was the first night, so the second is next.
  for (const n of [1, 2, 0]) {
    await says(next, "May " + (5 + n));
    await visit(n);
    if (n === 1) {
      await click("No stay needed?");
      await saveStay();
    } else {
      await select("Saved hotel", "Hana House", await panel());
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

test("saved hotels can be grouped, searched and compared together for one stay", async () => {
  const t = structuredClone(bare);
  const hotel = t.activities.find((a) => a.kind === "hotel")!;
  for (const [name, regionId] of [
    ["Garden", "region-Gion"],
    ["River House", null],
    ["Inn", hotel.regionId],
  ] as const)
    t.activities.push({ ...hotel, ...newRow(t), name, regionId });
  validateTrip(t);
  await start(t);
  const regions = () => [...document.querySelectorAll(".hotel-region")].map((region) => region.textContent);
  expect(regions()).toEqual([
    expect.stringMatching(/Gion.*1/),
    expect.stringMatching(/Higashiyama.*2/),
    expect.stringMatching(/Unassigned.*1/),
  ]);
  const names = () => [...document.querySelectorAll(".hotel-name")].map((name) => name.textContent);
  await fill("Search saved hotels", "River House");
  await waitFor(() => expect(names()).toEqual(["River House"]));
  await fill("Search saved hotels", "");
  await choose("Group", "None");
  await reload();
  await click("Stays");
  // The Activities page has a choice of its own.
  await button("Group");
  expect(regions()).toEqual([]);
  await click("Compare");
  for (const name of ["Garden", "Hana House", "River House", "Inn"]) await click(name);
  await fill("Search saved hotels", "Garden");
  await says(() => document.querySelector(".selection-bar"), /4 selected/);
  await fill("Search saved hotels", "");
  await click("Compare hotels");
  expect(options()).toHaveLength(4);
  expect(options()[0].textContent).toContain("No quote for these dates");
  expect(await value("Check-in")).toBe(day);
  await fill("Checkout", addDays(day, 3), await panel());
  await add();
  await says(() => night(), /Comparing · 4 options/);
  await says(next, /Apr 8/);
  const [saved] = (await read()).stays;
  expect(saved.options).toHaveLength(4);
  expect(saved.bookings).toEqual([]);
});

test("two stays on the same nights are both shown, and the last night can be booked", async () => {
  const t = structuredClone(sampleTrip);
  const second = { ...t.activities.find((a) => a.kind === "hotel")!, ...newRow(t), name: "Garden House" };
  t.activities.push(second);
  t.stays.push({
    ...newRow(t),
    activityId: second.id,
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
    await click("Cancel", await panel());
  }
});

test("a comparison waits when its panel closes, and only Cancel discards it", async () => {
  await start();
  await openNight();
  await fill("Checkout", "2027-04-08", await panel());
  await click("Compare hotels");
  await fill("Another hotel", "Bay House", await panel());
  await click("Add option");
  await click("Close panel");
  await focused(await button("Resume"));
  await user.keyboard("{Enter}");
  expect(await value("Checkout")).toBe("2027-04-08");
  await says(panel, /Bay House/);
  await click("Cancel", await panel());
  expect(screen.queryByRole("button", { name: "Resume" })).toBeNull();
  await openNight();
  expect(await value("Checkout")).toBe("2027-04-10");
  expect((await panel()).textContent).not.toContain("Bay House");
});
