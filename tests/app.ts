import { expect, test as base, type Page } from "@playwright/test";
import { newId, type Trip } from "../lib/model";
import { row, rpc, session } from "./cloudFixture";
import { me, outside, type Person, readTrip, writeTrip } from "./person";
import { copyTrip } from "./trips";
import { sampleTrip } from "../lib/sampleTrip";

const planners = new WeakMap<Page, Person>();
let count = 0;
export { base as test };
export { copyTrip, me, row };
function planner(page: Page) {
  const known = [page, ...page.context().pages()].map((p) => planners.get(p)).find(Boolean) ?? {
    n: 1000 + base.info().workerIndex * 1000 + ++count,
    id: newId(),
  };
  planners.set(page, known);
  return known;
}

export const account = (page: Page) => planner(page).n;
export const tripId = (page: Page) => planner(page).id;

export async function signIn(page: Page, active?: string) {
  const { n } = planner(page);
  await page.addInitScript(
    ({ auth, active }) => {
      if (localStorage.getItem("test.signed-in")) return;
      localStorage.setItem("test.signed-in", "1");
      localStorage.setItem("sb-127-auth-token", JSON.stringify(auth));
      if (active) localStorage.setItem("itinit.active", active);
    },
    { auth: session(n), active },
  );
  await page.goto("/");
}

export async function open(page: Page, trip: Trip = sampleTrip) {
  const person = planner(page);
  if (person.trip) return void (await page.goto("/"));
  person.trip = trip;
  await rpc(person.n, "save_trip", outside(person, trip), null);
  await signIn(page, person.id);
}

export async function chooseLook(page: Page, { theme, mode }: { theme?: string; mode?: "Light" | "Dark" }) {
  await page.getByRole("button", { name: "Profile", exact: true }).click();
  const profile = page.getByRole("dialog", { name: "Profile" });
  if (theme) await profile.getByLabel("Theme", { exact: true }).selectOption({ label: theme });
  if (mode) await profile.getByRole("button", { name: mode, exact: true }).click();
  const save = profile.getByRole("button", { name: "Save changes" });
  if (await save.isEnabled()) await save.click();
  else await profile.getByRole("button", { name: "Close dialog" }).click();
  await expect(profile).toHaveCount(0);
}

export const menuButton = (page: Page, menu: "Filter" | "Group" | "Sort") =>
  page.getByRole("button", { name: new RegExp("^" + menu + "(:| ·|$)") }).filter({ visible: true });

export async function choose(page: Page, menu: "Group" | "Sort", choice: string) {
  await menuButton(page, menu).click();
  await page
    .locator(".view-menu:popover-open")
    .getByLabel(choice, { exact: true })
    .and(page.locator("input"))
    .check();
  await page.keyboard.press("Escape");
}

export async function foldAll(page: Page, action: "Expand all" | "Collapse all") {
  await menuButton(page, "Group").press("Enter");
  await page.getByRole("button", { name: action, exact: true }).press("Enter");
  await page.keyboard.press("Escape");
}

export const saved = (page: Page) =>
  expect(page.locator(".save-state", { hasText: "Saving…" })).toHaveCount(0);

export async function read(page: Page): Promise<Trip> {
  await saved(page);
  return readTrip(planner(page));
}

export const write = (page: Page, trip: Trip) => writeTrip(planner(page), trip);

export function failNextSave(page: Page, error: string) {
  return page.route("**/api/trips", (route) => route.fulfill({ status: 500, json: { error } }), { times: 1 });
}

export const line = (page: Page, name: string) =>
  page
    .locator(".activity-panel:visible")
    .getByRole("button", { name: new RegExp(`^(${name}: |Add ${name.toLowerCase()}$)`) });
export const visitNotes = "Only for this visit";
export async function change(page: Page, name: string, values: Record<string, string>) {
  await line(page, name).click();
  const window = page.locator(".detail-window");
  for (const [label, value] of Object.entries(values))
    await window.getByLabel(label, { exact: true }).fill(value);
  await window.getByRole("button", { name: "Done" }).click();
}

export function loseSignals(page: Page) {
  return page.routeWebSocket(/\/realtime\//, () => {});
}

/** Click a day's area name where it stands. Its hover window opens over it, so a plain click can miss. */
export async function clickDay(page: Page, day: string) {
  await page.locator(`[data-ag-header="${day}"] button.ag-place`).hover();
  await page.mouse.down();
  await page.mouse.up();
}

export const tick = (page: Page, hour: string) => page.locator(".ag-tick").getByText(hour, { exact: true });

/** How far an hour is from the top of its day. */
export const hourTop = (page: Page, hour: string) =>
  tick(page, hour).evaluate((el: HTMLElement) => el.offsetTop);

export const viewer = (page: Page) => page.getByRole("button", { name: /^Viewing itinerary: / });

export async function viewAs(page: Page, name: string) {
  await viewer(page).click();
  await page.locator(".pill-choices:visible").getByRole("button", { name, exact: true }).click();
}

export async function newActivity(page: Page, day: string) {
  await page.getByRole("button", { name: `Add an activity on ${day}`, exact: true }).click();
  await page
    .getByRole("group", { name: /^Choose activity for/ })
    .getByRole("button", { name: "New activity", exact: true })
    .click();
  await page.getByRole("button", { name: "More details" }).click();
}
