import { expect, test as base, type Page } from "@playwright/test";
import { collections, decodeTrip, newId, type Trip } from "../lib/model";
import { rpc, session, uid } from "./cloudFixture";
import { sampleTrip } from "../lib/sampleTrip";

/** The traveler that stands for the signed-in person in a fictional trip. */
export const me = "local-traveler";

/** The same plans under a new ID, so that tests can share a database. */
export const copyTrip = (trip: Trip, id = newId()): Trip =>
  JSON.parse(JSON.stringify(trip).replaceAll(trip.id, id));

// Each test plans as somebody new. Fictional trips keep their own IDs inside the test.
type Planner = { n: number; trip?: Trip; id: string };
const planners = new WeakMap<Page, Planner>();
let count = 0;
export { base as test };
// A second tab in the same browser is the same person on the same trip.
function planner(page: Page) {
  const known = [page, ...page.context().pages()].map((p) => planners.get(p)).find(Boolean) ?? {
    n: 1000 + base.info().workerIndex * 1000 + ++count,
    id: newId(),
  };
  planners.set(page, known);
  return known;
}

const self = (n: number) => "member-" + uid(n);
const outside = ({ n, id }: Planner, trip: Trip): Trip =>
  JSON.parse(JSON.stringify(copyTrip(trip, id)).replaceAll('"' + me + '"', '"' + self(n) + '"'));

export async function row(n: number, id: string) {
  return (await rpc(n, "load_trips")).find((r) => r.trip.id === id)!;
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
  const person = planner(page);
  await saved(page);
  const { trip } = await row(person.n, person.id);
  const copy = decodeTrip(
    JSON.parse(JSON.stringify(trip).replaceAll(person.id, person.trip!.id).replaceAll(self(person.n), me)),
  );
  // The database returns records by ID.
  for (const kind of collections) {
    const order = person.trip![kind].map((r) => r.id);
    const place = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
    copy[kind].sort((a, b) => place(a.id) - place(b.id));
  }
  return copy;
}

/** Save to the same trip from somewhere else. */
export async function write(page: Page, trip: Trip) {
  const person = planner(page);
  await rpc(person.n, "save_trip", outside(person, trip), (await row(person.n, person.id)).revision);
}

/** The next save fails on the server, once. */
export function failNextSave(page: Page, error: string) {
  return page.route("**/api/trips", (route) => route.fulfill({ status: 500, json: { error } }), { times: 1 });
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
