import { expect, test as base, type Page } from "@playwright/test";
import { newId, type Trip } from "../lib/model";
import { row, rpc, session } from "./cloudFixture";
import { me, outside, type Person, readTrip, writeTrip } from "./person";
import { copyTrip } from "./trips";
import { sampleTrip } from "../lib/sampleTrip";

// Each test plans as somebody new.
const planners = new WeakMap<Page, Person>();
let count = 0;
export { base as test };
export { copyTrip, me, row };
// A second tab in the same browser is the same person on the same trip.
function planner(page: Page) {
  const known = [page, ...page.context().pages()].map((p) => planners.get(p)).find(Boolean) ?? {
    n: 1000 + base.info().workerIndex * 1000 + ++count,
    id: newId(),
  };
  planners.set(page, known);
  return known;
}

/** The signed-in person's number, for calling the database as them. */
export const account = (page: Page) => planner(page).n;
export const tripId = (page: Page) => planner(page).id;

/** Sign in without any trips. */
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

/** Open the planner on a trip saved to this person's account. */
export async function open(page: Page, trip: Trip = sampleTrip) {
  const person = planner(page);
  if (person.trip) return void (await page.goto("/"));
  person.trip = trip;
  await rpc(person.n, "save_trip", outside(person, trip), null);
  await signIn(page, person.id);
}

/** Change the look of the app in Profile. */
export async function chooseLook(page: Page, { theme, mode }: { theme?: string; mode?: "Light" | "Dark" }) {
  await page.getByRole("button", { name: "Profile", exact: true }).click();
  const profile = page.getByRole("dialog", { name: "Profile" });
  if (theme) await profile.getByLabel("Theme", { exact: true }).selectOption({ label: theme });
  if (mode) await profile.getByRole("button", { name: mode, exact: true }).click();
  await profile.getByRole("button", { name: "Close dialog" }).click();
}

/** The Group or Sort button above a list, whose name ends with what is chosen. */
export const menuButton = (page: Page, menu: "Filter" | "Group" | "Sort") =>
  page.getByRole("button", { name: new RegExp("^" + menu + "(:| ·|$)") }).filter({ visible: true });

/** Choose something in the Group or Sort menu above a list. */
export async function choose(page: Page, menu: "Group" | "Sort", choice: string) {
  await menuButton(page, menu).click();
  await page
    .locator(".view-menu:popover-open")
    .getByLabel(choice, { exact: true })
    .and(page.locator("input"))
    .check();
  await page.keyboard.press("Escape");
}

/** Open or close every group in a list. */
export async function foldAll(page: Page, action: "Expand all" | "Collapse all") {
  await menuButton(page, "Group").press("Enter");
  await page.getByRole("button", { name: action, exact: true }).press("Enter");
  await page.keyboard.press("Escape");
}

/** Changes show before they are saved. Wait for the last one to arrive. */
export const saved = (page: Page) =>
  expect(page.locator(".save-state", { hasText: "Saving…" })).toHaveCount(0);

/** The trip as the database has it now, under the test's own IDs and in its order. */
export async function read(page: Page): Promise<Trip> {
  await saved(page);
  return readTrip(planner(page));
}

/** Save to the same trip from somewhere else. */
export const write = (page: Page, trip: Trip) => writeTrip(planner(page), trip);

/** The next save fails on the server, once. */
export function failNextSave(page: Page, error: string) {
  return page.route("**/api/trips", (route) => route.fulfill({ status: 500, json: { error } }), { times: 1 });
}

/** One detail in the open panel, which opens a small window to change it. */
export const line = (page: Page, name: string) =>
  page
    .locator(".activity-panel:visible")
    .getByRole("button", { name: new RegExp(`^(${name}: |Add ${name.toLowerCase()}$)`) });
/** Notes of one visit, next to those of its activity. */
export const visitNotes = "Only for this visit";
/** Change details of the open panel through their window. */
export async function change(page: Page, name: string, values: Record<string, string>) {
  await line(page, name).click();
  const window = page.locator(".detail-window");
  for (const [label, value] of Object.entries(values))
    await window.getByLabel(label, { exact: true }).fill(value);
  await window.getByRole("button", { name: "Done" }).click();
}

/** Keep a page from hearing about other people's changes, as if its signal was lost. */
export function loseSignals(page: Page) {
  return page.routeWebSocket(/\/realtime\//, () => {});
}

/** Click a day's area name where it stands. Its hover window opens over it, so a plain click can miss. */
export async function clickDay(page: Page, day: string) {
  await page.locator(`[data-ag-header="${day}"] button.ag-place`).hover();
  await page.mouse.down();
  await page.mouse.up();
}

/** The button that names whose itinerary is shown. */
export const viewer = (page: Page) => page.getByRole("button", { name: /^Viewing itinerary: / });

/** Show somebody else's itinerary, or everyone's. */
export async function viewAs(page: Page, name: string) {
  await viewer(page).click();
  await page.locator(".pill-choices:visible").getByRole("button", { name, exact: true }).click();
}

/** Start a new activity from the plus at the top of a day. */
export async function newActivity(page: Page, day: string) {
  await page.getByRole("button", { name: `Add an activity on ${day}`, exact: true }).click();
  await page
    .getByRole("group", { name: /^Choose activity for/ })
    .getByRole("button", { name: "New activity", exact: true })
    .click();
}
