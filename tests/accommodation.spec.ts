import { expect, type Page } from "@playwright/test";
import { choose, failNextSave, foldAll, menuButton, open, test } from "./app";
import { coverage, defaultGuests, nightInfo, quoteAmounts } from "../lib/accommodation";
import {
  addDays,
  agendaItems,
  decodeTrip,
  instantAt,
  makeRange,
  newRow,
  stayStatus,
  validateTrip,
  type Trip,
} from "../lib/model";
import { addTravelers, changeNight, deleteEntry, mergeEdit, moveEntry, saveStay } from "../lib/planning";
import { sampleTrip } from "../lib/sampleTrip";

const day = sampleTrip.startDate;
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const panel = (p: Page) => p.locator(".stay-panel:visible");
const night = (p: Page, n = 0) => p.locator('[data-night="' + addDays(day, n) + '"]');
const segment = (p: Page, n = 0) => p.locator(".night-segment").filter({ has: night(p, n) });
async function openStays(p: Page, trip?: Trip) {
  await open(p, trip);
  await button(p, "Stays").click();
}
const bare: Trip = { ...sampleTrip, stays: [] };
const people = addTravelers(
  bare,
  ["local-traveler", "Maya"].map((id) => ({ ...newRow(bare, id), name: id === "Maya" ? id : "Alex" })),
);

test(
  "measures the entire overnight window on the departure clock across DST and the date line",
  { tag: "@rules" },
  () => {
    for (const [evening, zone, hours] of [
      ["2027-03-13", "America/New_York", 4],
      ["2027-11-06", "America/New_York", 6],
      ["2027-04-05", "Pacific/Kiritimati", 5],
    ] as const) {
      const t = structuredClone(bare);
      const hotel = t.activities.find((a) => a.kind === "hotel")!;
      const v = t.visits.find(
        (v) =>
          v.plan.kind === "activity" &&
          t.activities.find((a) => v.plan.kind === "activity" && a.id === v.plan.activityId)?.kind ===
            "transport",
      )!;
      t.visits = [v];
      const morning = addDays(evening, 1);
      const start = Date.parse(instantAt(morning, "00:00", zone));
      v.time = {
        start: { instant: new Date(start).toISOString(), zone: "UTC", localZone: zone },
        end: { instant: new Date(start + hours * 3600000).toISOString(), zone: "Pacific/Honolulu" },
      };
      expect(nightInfo(t, evening).status).toBe("In transit");
      v.time.end.instant = new Date(start + hours * 3600000 - 60000).toISOString();
      expect(nightInfo(t, evening).status).toBe("Needs accommodation");
      v.time.start.instant = new Date(start + 60000).toISOString();
      v.time.end.instant = new Date(start + 10 * 3600000).toISOString();
      expect(nightInfo(t, evening).status).toBe("Needs accommodation");
      v.plan = { kind: "activity", activityId: hotel.id };
      v.time.start.instant = new Date(start).toISOString();
      expect(nightInfo(t, evening).leg).toBeUndefined();
    }
  },
);

test(
  "stays snapshot split guests, keep their own attendees, and survive cloud copy and competing edits",
  { tag: "@rules" },
  () => {
    const t = structuredClone(people);
    t.splits.push({
      ...newRow(t),
      title: "Two plans",
      time: makeRange(day, "14:00", "20:00", t.timeZone),
      paths: t.travelers.map((p) => ({
        id: "path-" + p.id,
        name: p.name,
        travelerIds: [p.id],
        visitIds: [],
      })),
    });
    expect(defaultGuests(t, "Maya", day)).toEqual(["Maya"]);
    expect(defaultGuests(t, "Maya", day, "21:00")).toBeUndefined();
    const first = moveEntry(
      t,
      sampleTrip.stays[0].activityId,
      day,
      undefined,
      undefined,
      undefined,
      "local-traveler",
    );
    const s = first.stays[0];
    expect(agendaItems(first, "Maya").some((a) => a.kind === "stay")).toBeFalsy();
    expect(s.travelerIds).toEqual(["local-traveler"]);
    const saved = changeNight(
      first,
      addDays(day, 1),
      "local-traveler",
      "No accommodation needed",
      "Staying with family",
    );
    const changed = saveStay(first, { ...s, notes: "Updated" });
    const latest = mergeEdit(first, changed, first);
    expect(() => mergeEdit(first, moveEntry(first, s.id, addDays(day, 1)), latest)).toThrow(
      /Someone else changed/,
    );
    expect(mergeEdit(first, saved, latest).stays[0].notes).toBe("Updated");
    expect(() => saveStay(first, { ...s, travelerIds: ["other"] })).toThrow(/travelers/);
    expect(() => changeNight(first, day, "other", "In transit")).toThrow(/traveler/);
    expect(() => saveStay(first, { ...s, options: [{ activityId: "missing" }] })).toThrow(/properties/);
  },
);

test(
  "legacy reservations retain their dates and quotes while alternatives move together",
  { tag: "@rules" },
  () => {
    const doc: Partial<Trip> = structuredClone(sampleTrip);
    delete doc.nightOverrides;
    const t = decodeTrip(doc);
    const s = t.stays[0];
    const second = { ...t.activities.find((a) => a.id === s.activityId)!, ...newRow(t), name: "River Inn" };
    const quote = {
      currency: "EUR",
      basis: "nightly",
      amount: 99.5,
      fees: "included",
      dates: { checkIn: s.checkIn, checkOut: s.checkOut },
    } as const;
    const compare = saveStay(
      t,
      { ...s, comparing: true, options: [{ activityId: s.activityId }, { activityId: second.id, quote }] },
      [second],
    );
    expect(() => deleteEntry(compare, second.id)).toThrow(/Remove/);
    const moved = moveEntry(compare, s.id, addDays(day, 1));
    validateTrip(moved);
    expect(coverage(moved)).toHaveLength(6);
    expect(stayStatus(moved.stays[0])).toBe("Comparing · 2 options");
    expect(agendaItems(moved).find((a) => a.kind === "stay")?.booked).toBeFalsy();
    const result = saveStay(moved, {
      ...moved.stays[0],
      comparing: false,
      activityId: second.id,
      checkOut: s.checkOut,
    });
    expect(coverage(result)).toHaveLength(5);
    expect(result.stays[0].bookings[0].reserved).toEqual(quote.dates);
    expect(result.stays[0].options![1].quote).toEqual(quote);
    expect(quoteAmounts(quote, result.stays[0]).total).toContain("398.00");
    expect(coverage(result)[1].status).toBe("Planned");
  },
);

test("compares three hotels, keeps the booked backup and quotes, and restores a failed draft after switching tabs", async ({
  page,
}) => {
  await openStays(page, bare);
  await night(page).getByRole("button").click();
  const edit = panel(page);
  await edit.getByLabel("Name", { exact: true }).fill("Kamo House");
  await edit.getByLabel("Checkout").fill("2027-04-07");
  await edit.getByLabel("Price").fill("40000");
  await edit.getByLabel("Currency").fill("JPY");
  await edit.locator("summary").filter({ hasText: "Notes & booking" }).click();
  await edit.getByLabel("Booked", { exact: true }).check();
  await edit.getByLabel("Confirmation number").fill("KEEP-123");
  for (const [i, name] of ["Garden Hotel", "Hilltop Inn"].entries()) {
    await button(page, i ? "Add another hotel" : "Compare hotels").click();
    await edit.getByLabel("Another hotel").fill(name);
    await button(page, "Add option").click();
    await edit.getByRole("combobox", { name: "Rate", exact: true }).selectOption("nightly");
    await edit.getByLabel("Price").fill(i ? "21000" : "18000");
  }
  const compare = page.getByLabel("Compare hotels", { exact: true });
  await expect(compare.locator("article")).toHaveCount(3);
  await expect(compare).toContainText("36,000");
  await edit.getByRole("button", { name: "Add stay" }).click();
  await expect(segment(page)).toContainText("Comparing · 3 options");
  await expect(segment(page)).not.toContainText("Booked");
  await night(page).getByRole("button").click();
  await button(page, "Choose Garden Hotel").click();
  await edit.getByLabel("Move entire stay").selectOption("2027-04-07");
  await expect(edit.getByLabel("Checkout")).toHaveValue("2027-04-09");
  await edit.getByLabel("Checkout").fill("2027-04-08");
  await expect(edit.locator(".stay-impact")).toContainText("No stay yet · Alex · Apr 5, Apr 6");
  await expect(edit.locator(".stay-impact")).toContainText("Original quote");
  await button(page, "Itinerary").click();
  await expect(page.locator(".save-state")).toContainText("Editing");
  await button(page, "Resume").click();
  await expect(edit.getByLabel("Checkout")).toHaveValue("2027-04-08");
  await failNextSave(page, "Device is full");
  await button(page, "Save changes").click();
  await expect(page.getByRole("dialog", { name: "Change a booked stay?" })).toContainText("KEEP-123");
  await button(page, "Confirm move").click();
  await expect(edit.getByRole("alert")).toContainText("Device is full");
  await button(page, "Save changes").click();
  await button(page, "Confirm move").click();
  await expect(segment(page, 2)).toContainText("Garden Hotel");
  await page.reload();
  await button(page, "Stays").click();
  await expect(segment(page, 2)).toContainText("Planned");
  await night(page, 2).getByRole("button").click();
  await expect(compare).toContainText("18,000");
  await expect(compare).toContainText("21,000");
  await button(page, "Edit option Kamo House").click();
  await edit.locator("summary").filter({ hasText: "Notes & booking" }).click();
  await expect(edit.getByLabel("Confirmation number")).toHaveValue("KEEP-123");
});

test("shows a different hotel and missing nights only to the affected traveler, including overrides", async ({
  page,
}) => {
  await openStays(page, people);
  const edit = panel(page);
  for (const [i, name] of ["Kyoto Inn", "Nara Lodge"].entries()) {
    await night(page).getByRole("button").click();
    await edit.getByLabel("Name", { exact: true }).fill(name);
    if (!i) await edit.getByLabel("Checkout").fill("2027-04-07");
    await edit
      .getByText(/Staying ·/)
      .first()
      .click();
    await edit.getByRole("checkbox", { name: i ? "Alex" : "Maya" }).uncheck();
    await edit.getByRole("button", { name: "Add stay" }).click();
    await expect(segment(page)).toContainText(name);
    if (!i) await page.getByRole("combobox", { name: "Viewing itinerary" }).selectOption({ label: "Maya" });
  }
  await expect(night(page, 1)).toContainText("No stay yet");
  await expect(page.locator(".gap-link")).toContainText("Apr 6");
  await night(page, 1).getByRole("button").click();
  await button(page, "No stay needed?").click();
  await edit.getByLabel("Explanation").fill("With friends");
  await button(page, "Save changes").click();
  await expect(night(page, 1)).toContainText("With friends");
  await expect(page.locator(".gap-link")).toContainText("Apr 7");
  await button(page, "Itinerary").click();
  await expect(page.locator(".ag-stays")).toContainText("Nara Lodge");
  await expect(page.locator(".ag-stays")).not.toContainText("Kyoto Inn");
  await page.getByRole("combobox", { name: "Viewing itinerary" }).selectOption({ label: "Alex (you)" });
  await expect(page.locator(".ag-stays")).toContainText("Kyoto Inn");
  await expect(page.locator(".ag-stays")).not.toContainText("Nara Lodge");
  await page.reload();
  await button(page, "Stays").click();
  await expect(segment(page, 1)).toContainText("Kyoto Inn");
});

test("overrides a real overnight leg, restores automatic coverage, and never replaces a hotel", async ({
  page,
}) => {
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
  await openStays(page, t);
  await expect(night(page)).toContainText("In transit");
  await expect(page.locator(".gap-link")).toContainText("Apr 6");
  for (const status of ["Needs accommodation", ""]) {
    await night(page).getByRole("button").click();
    await panel(page)
      .getByRole("button", { name: /Change|No stay needed/ })
      .click();
    await panel(page).getByLabel("Night").selectOption(status);
    await button(page, "Save changes").click();
    await expect(night(page)).toContainText(status ? "No stay yet" : "In transit");
    await expect(page.locator(".gap-link")).toContainText(status ? "Apr 5" : "Apr 6");
  }
  await night(page).getByRole("button").click();
  await panel(page).getByLabel("Saved hotel").selectOption({ label: "Hana House" });
  await panel(page).getByRole("button", { name: "Add stay" }).click();
  await expect(segment(page)).toContainText("Hana House");
});

test("drops a saved property, moves and resizes both edges, and schedules a visit without changing policy", async ({
  page,
}) => {
  await openStays(page, bare);
  const row = page.locator(".idea-card").filter({ hasText: "Hana House" });
  await row.click();
  await page.getByLabel("Hotel check-in").fill("14:00");
  await page.getByLabel("Hotel checkout").fill("10:00");
  await expect(page.locator(".activity-feedback")).toContainText("saved");
  await button(page, "Close panel").click();
  // A stay can't be dragged while an earlier change is still saving.
  const saved = () => expect(page.locator(".save-state")).toHaveText("Saved");
  await saved();
  await row.dragTo(night(page));
  const edit = panel(page);
  await edit.getByLabel("Checkout").fill("2027-04-07");
  await edit.getByRole("button", { name: "Add stay" }).click();
  await saved();
  await night(page).getByRole("button").dragTo(night(page, 2));
  await expect(edit.getByLabel("Checkout")).toHaveValue("2027-04-09");
  await button(page, "Save changes").click();
  await saved();
  await night(page, 2).locator(".start").dragTo(night(page, 1));
  await expect(edit.getByLabel("Check-in")).toHaveValue("2027-04-06");
  await button(page, "Save changes").click();
  await saved();
  await night(page, 3).locator(".end").dragTo(night(page, 2));
  await expect(edit.getByLabel("Checkout")).toHaveValue("2027-04-08");
  await edit.getByText(/Arrival, departure/).click();
  await edit.getByLabel("Planned arrival").fill("17:30");
  await button(page, "Save changes").click();
  await saved();
  await night(page, 1).getByRole("button").click();
  await edit.getByText(/Arrival, departure/).click();
  await expect(edit).toContainText("Hotel policy · In 2:00 PM · Out 10:00 AM");
  await button(page, "Schedule check-in").click();
  await expect(page.getByLabel("Start time")).toHaveValue("17:30");
  await expect(page.getByLabel("End time")).toHaveValue("17:45");
  await button(page, "Add visit").click();
  await expect(page.locator(".ag-event").filter({ hasText: "Check In" })).toBeVisible();
});

test("keeps confirmation drafts separate, preserves quote dates on fee edits and focuses invalid links", async ({
  page,
}) => {
  await openStays(page, bare);
  await night(page).getByRole("button").click();
  const edit = panel(page);
  const booking = edit.locator("summary").filter({ hasText: "Notes & booking" });
  await edit.getByLabel("Name", { exact: true }).fill("Lodge");
  await edit.getByLabel("Price").fill("82000");
  await edit.getByLabel("Currency").fill("JPY");
  await edit.getByLabel("Checkout").fill("2027-04-08");
  await edit.getByLabel("Taxes and fees").selectOption("included");
  await expect(edit.locator(".stay-impact")).toContainText("Original quote for Apr 5 – Apr 6");
  await booking.click();
  await edit.getByLabel("Booked", { exact: true }).check();
  await edit.getByLabel("Confirmation number").fill("L1234");
  await edit.getByLabel("Saved hotel").selectOption({ label: "Hana House" });
  await expect(edit.getByLabel("Price")).toHaveValue("");
  await booking.click();
  await expect(edit.getByLabel("Booked", { exact: true })).not.toBeChecked();
  await edit.getByLabel("Saved hotel").selectOption("");
  await booking.click();
  await expect(edit.getByLabel("Confirmation number")).toHaveValue("L1234");
  await edit.getByLabel("Booking link").fill("ftp://example.test");
  await booking.click();
  await edit.getByRole("button", { name: "Add stay" }).click();
  await expect(edit.getByLabel("Booking link")).toBeFocused();
  await edit.getByLabel("Booking link").fill("https://example.test");
  await edit.getByRole("button", { name: "Add stay" }).click();
  await expect(night(page).getByRole("button")).toHaveAccessibleDescription(/Apr 5.*Booked/);
  await expect(night(page, 1).getByRole("button")).toHaveAccessibleDescription(/Apr 6.*Booked/);
});

test("flags deadlines seven days ahead, compares regions and keeps long names readable at laptop zoom", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await page.clock.setFixedTime(new Date("2027-03-21T07:00:00Z"));
  const t = structuredClone(sampleTrip);
  const s = t.stays[0];
  const other = {
    ...t.activities.find((a) => a.id === s.activityId)!,
    ...newRow(t),
    name: "North Terrace Guesthouse and Garden Pavilion near the River",
  };
  t.activities.push(other);
  s.options = [
    { activityId: s.activityId, deadline: "2027-03-28" },
    { activityId: other.id, deadline: "2027-03-29" },
  ];
  await openStays(page, t);
  await expect(page.locator(".deadlines")).toContainText("Hana House");
  await expect(page.locator(".deadlines")).not.toContainText(other.name);
  await page.locator(".deadlines button").press("Enter");
  const cards = page.locator(".stay-options article");
  await expect(cards.first()).toContainText("Higashiyama");
  await expect(cards.last()).toContainText(other.name);
  await expect(button(page, "Save changes")).toBeInViewport();
  await page.setViewportSize({ width: 800, height: 700 });
  await expect(cards.first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(cards.first()).toBeVisible();
  expect(await panel(page).evaluate((el) => el.clientWidth >= el.scrollWidth)).toBeTruthy();
});

test("opens the same four nights from either week and separates reservations at one hotel", async ({
  page,
}) => {
  const t = structuredClone(bare);
  t.endDate = addDays(day, 13);
  const activityId = sampleTrip.stays[0].activityId;
  for (const [start, end, reference] of [
    [1, 5, "EARLY"],
    [5, 9, "LATE"],
  ] as const) {
    const dates = { checkIn: addDays(day, start), checkOut: addDays(day, end) };
    t.stays.push({
      ...newRow(t),
      ...dates,
      activityId,
      bookings: [{ activityId, reference, reserved: dates }],
      options: [
        {
          activityId,
          deadline: addDays(day, start - 1),
          quote: {
            dates,
            basis: "total",
            currency: "JPY",
            fees: "included",
            amount: start === 1 ? 40000 : 80000,
          },
        },
      ],
    });
  }
  validateTrip(t);
  await openStays(page, t);
  for (const width of [1440, 1280, 1024, 800]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.locator(".night-strip ol")).toHaveCount(2);
    await expect(page.locator(".night-strip ol").first().locator("time")).toHaveCount(7);
    // Every night names its hotel, on both sides of the week's end.
    for (const n of [1, 4, 5, 6, 7, 8]) await expect(night(page, n)).toContainText("Hana House");
    await expect(night(page, 1).locator(".night-checkout")).toHaveCount(0);
    // One reservation ends as the next begins.
    await expect(night(page, 5).locator(".night-checkout")).toHaveText("Hana House");
    await expect(night(page, 9).locator(".night-checkout")).toHaveText("Hana House");
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(button(page, "Compare")).toHaveCount(0);
  for (const width of [800, 1024]) {
    await page.setViewportSize({ width, height: 640 });
    for (const trigger of [
      page.locator(".gap-link"),
      night(page, 5).getByRole("button"),
      night(page, 8).getByRole("button"),
    ]) {
      await trigger.press("Enter");
      await button(page, "Cancel").press("Enter");
      await expect(trigger).toBeFocused();
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  const bookings = page.locator(".hotel-reservations button");
  await expect(bookings).toHaveText(["Booked · Apr 6", "Booked · Apr 10"]);
  await expect(page.locator(".hotel-reservations > div").last()).toContainText(/Cancel by Apr 9.*20,000/);
  for (const [index, trigger] of [
    night(page, 5).getByRole("button"),
    night(page, 8).getByRole("button"),
    bookings.last(),
    bookings.first(),
  ].entries()) {
    await trigger.press("Enter");
    const early = index === 3;
    await expect(panel(page).getByLabel("Check-in")).toHaveValue(addDays(day, early ? 1 : 5));
    await expect(panel(page).getByLabel("Checkout")).toHaveValue(addDays(day, early ? 5 : 9));
    await panel(page).locator("summary").filter({ hasText: "Notes & booking" }).click();
    await expect(panel(page).getByLabel("Confirmation number")).toHaveValue(early ? "EARLY" : "LATE");
    await button(page, "Cancel").click();
  }
  await page.locator(".departure button").click();
  await expect(page.locator('[data-ag-day="2027-04-18"]').first()).toBeInViewport();
});

test("cycles uncovered nights, wraps, skips overrides and hides Plan when filled", async ({ page }) => {
  await openStays(page, bare);
  const shortcut = page.locator(".gap-link");
  for (const n of [0, 1, 2, 3, 4]) {
    await shortcut.click();
    await expect(panel(page).getByLabel("Check-in")).toHaveValue(addDays(day, n));
    await button(page, "Cancel").click();
  }
  for (let n = 0; n < 5; n++) {
    await expect(shortcut).toContainText("Apr " + (5 + n));
    await shortcut.click();
    if (n === 0) {
      await button(page, "No stay needed?").click();
      await button(page, "Save changes").click();
    } else {
      await panel(page).getByLabel("Saved hotel").selectOption({ label: "Hana House" });
      await panel(page).getByRole("button", { name: "Add stay" }).click();
    }
    await expect(panel(page)).toHaveCount(0);
  }
  await expect(shortcut).toHaveCount(0);
  await expect(page.locator(".hotel-reservations button")).toHaveCount(4);
});

test("keeps hotel grouping personal and starts a dated comparison with four saved properties", async ({
  page,
}) => {
  const t = structuredClone(bare);
  const hotel = t.activities.find((a) => a.kind === "hotel")!;
  for (const [name, regionId] of [
    ["Garden", "region-Gion"],
    ["River House", null],
    ["Inn", hotel.regionId],
  ] as const)
    t.activities.push({ ...hotel, ...newRow(t), name, regionId });
  validateTrip(t);
  await openStays(page, t);
  const group = menuButton(page, "Group");
  const headings = page.locator(".hotel-region");
  await expect(headings).toHaveText([/Gion.*1/, /Higashiyama.*2/, /Unassigned.*1/]);
  await foldAll(page, "Collapse all");
  const search = page.getByLabel("Search saved hotels");
  await search.fill("River House");
  await expect(headings).toHaveCount(0);
  await expect(page.locator(".hotel-name")).toHaveText("River House");
  await search.clear();
  await expect(page.locator(".hotel-name")).toHaveCount(0);
  await foldAll(page, "Expand all");
  await choose(page, "Group", "None");
  await button(page, "Activities").click();
  await choose(page, "Group", "Region");
  await page.reload();
  await button(page, "Stays").click();
  await expect(group).toHaveText("Group");
  await choose(page, "Group", "Region");
  const names = page.locator(".hotel-name, .hotel-tools :is(button, label)");
  const places = () => names.evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON()));
  const before = await places();
  await expect(page.locator(".compare-check")).toHaveCount(0);
  await button(page, "Compare").click();
  await expect(page.locator(".compare-check")).toHaveCount(4);
  for (const name of ["Garden", "Hana House", "River House", "Inn"]) await button(page, name).click();
  // Checkboxes take the place of the handles, so nothing moves.
  expect(await places()).toEqual(before);
  await search.fill("Garden");
  await expect(page.locator(".selection-bar")).toContainText("4 selected");
  await search.clear();
  await button(page, "Inn").click();
  await expect(button(page, "Inn")).toHaveAttribute("aria-pressed", "false");
  await button(page, "Inn").click();
  await page.locator(".collection-view").evaluate((e) => (e.scrollTop = e.scrollHeight));
  await button(page, "Compare hotels").click();
  await expect(page.locator(".compare-check")).toHaveCount(0);
  await expect(page.locator(".stay-options article")).toHaveCount(4);
  await expect(page.locator(".stay-options article").first()).toBeInViewport();
  await expect(page.locator(".stay-options article").first()).toContainText("No quote for these dates");
  await expect(panel(page).getByLabel("Check-in")).toHaveValue(day);
  await panel(page).getByLabel("Checkout").fill(addDays(day, 3));
  await panel(page).getByRole("button", { name: "Add stay" }).click();
  await expect(segment(page)).toContainText("Comparing · 4 options");
  await expect(page.locator(".gap-link")).toContainText("Apr 8");
  await page.reload();
  await button(page, "Stays").click();
  await night(page, 2).getByRole("button").click();
  await expect(page.locator(".stay-options article")).toHaveCount(4);
});

test("keeps concurrent stays separate and includes a booked final night without a departure placeholder", async ({
  page,
}) => {
  const t = structuredClone(sampleTrip);
  const property = t.activities.find((a) => a.kind === "hotel")!;
  const second = { ...property, ...newRow(t), name: "Garden House" };
  t.activities.push(second);
  t.stays.push({
    ...newRow(t),
    activityId: second.id,
    checkIn: addDays(day, 3),
    checkOut: addDays(t.endDate, 1),
    bookings: [{ activityId: second.id, reference: "GARDEN" }],
  });
  validateTrip(t);
  await openStays(page, t);
  await expect(night(page, 3)).toHaveCount(2);
  await expect(page.locator(".night-summary")).toContainText("6 nights");
  await expect(page.locator(".gap-link, .departure")).toHaveCount(0);
  await expect(segment(page, 5)).toContainText("Garden House");
  for (const name of ["Garden House", "Hana House"]) {
    await night(page, 3)
      .getByRole("button", { name: new RegExp(name) })
      .click();
    await expect(panel(page).getByRole("heading", { name, exact: true })).toBeVisible();
    await button(page, "Cancel").click();
  }
});

test("shows split comparison ranges and keeps hotel cards legible in dark mode", async ({ page }) => {
  const t = structuredClone(bare);
  t.endDate = addDays(day, 13);
  const hotel = t.activities.find((a) => a.kind === "hotel")!;
  const other = { ...hotel, ...newRow(t), name: "Garden House", regionId: null };
  t.activities.push(other);
  const dates = { checkIn: addDays(day, 6), checkOut: addDays(day, 10) };
  t.stays.push({
    ...newRow(t),
    ...dates,
    bookings: [],
    activityId: hotel.id,
    comparing: true,
    options: [
      {
        activityId: hotel.id,
        quote: { amount: 18000, basis: "nightly", currency: "JPY", fees: "included", dates },
      },
      { activityId: other.id },
    ],
  });
  validateTrip(t);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openStays(page, t);
  for (const n of [6, 7, 8, 9]) await expect(night(page, n)).toContainText("Comparing · 2 options");
  await button(page, "Settings").click();
  await button(page, "Dark").click();
  await button(page, "Close settings").click();
  await button(page, "Card view").click();
  await expect(page.locator(".hotel-labels")).toBeHidden();
  await expect(page.locator(".hotel-rate")).toHaveText(/JPY.*18,000/);
  expect(
    await page
      .locator(".hotel-rate")
      .evaluate((el) => new Set(Array.from(el.getClientRects(), (r) => r.top)).size),
  ).toBe(1);
  expect(
    await page
      .locator(".hotel-name")
      .first()
      .evaluate((el) => el.getBoundingClientRect().height),
  ).toBeLessThan(54);
});
