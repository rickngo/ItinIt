import {
  act,
  cleanup,
  fireEvent,
  isInaccessible,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, vi } from "vitest";
import { GET as places } from "../../app/api/places/route";
import * as trips from "../../app/api/trips/route";
import { newId, type Trip } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { rpc, session } from "../cloudFixture";
import { outside, type Person, readTrip, writeTrip } from "../person";

export { act, cleanup, fireEvent, render, screen, waitFor, within };
export { copyTrip } from "../trips";
export { me } from "../person";

const newUser = () => userEvent.setup({ delay: null, pointerEventsCheck: 0 });
export let user = newUser();
export let person: Person;
let count = 0;

type Answer = (path: string, ask: () => Promise<Response>) => Promise<Response> | undefined;
let answer: Answer | undefined;
export const intercept = (next?: Answer) => (answer = next);
const real = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input, location.href);
  const ask = async () => {
    const saveTrip = trips[(init?.method ?? "POST") as keyof typeof trips];
    const own = { "/api/trips": saveTrip, "/api/places": places }[url.pathname];
    // The page's own abort signals aren't the ones this accepts.
    const plain = { ...init, signal: undefined };
    return own ? own(new Request(url, plain)) : real(url, plain);
  };
  return (await answer?.(url.pathname, ask)) ?? ask();
};

export function failNextSave(error: string) {
  intercept((path) => {
    if (path !== "/api/trips") return;
    intercept();
    return Promise.resolve(Response.json({ error }, { status: 500 }));
  });
}

export function hold(path: string) {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  intercept((asked, ask) => (asked === path ? held.then(ask) : undefined));
  return () => {
    intercept();
    release();
  };
}

export async function load() {
  cleanup();
  vi.resetModules();
  const { default: Planner } = await import("../../components/planner/Planner");
  render(<Planner />);
}

export async function visitLink(token: string) {
  cleanup();
  vi.resetModules();
  const { default: SharedTrip } = await import("../../app/share/[token]/page");
  render(await SharedTrip({ params: Promise.resolve({ token }) }));
}

export async function signIn(n = Number(process.env.VITEST_WORKER_ID) * 1000 + ++count) {
  person = { n, id: newId() };
  user = newUser();
  intercept();
  localStorage.setItem("sb-127-auth-token", JSON.stringify(session(n)));
}

export async function open(trip: Trip = sampleTrip) {
  await signIn();
  localStorage.setItem("itinit.active", person.id);
  person.trip = trip;
  await rpc(person.n, "save_trip", outside(person, trip), null);
  await reload();
}

/** React runs effects a moment after drawing, but always before it draws anything else. */
const finishDrawing = () => render(null).unmount();

export async function reload() {
  await saved();
  await load();
  await screen.findByRole("heading", { name: person.trip!.title });
  finishDrawing();
}

type Name = string | RegExp;
type Scope = Pick<typeof screen, "findByRole" | "queryAllByLabelText"> | HTMLElement;
const inside = (scope: Scope) => (scope instanceof HTMLElement ? within(scope) : scope);

export const button = (name: Name, scope: Scope = screen) => inside(scope).findByRole("button", { name });
/** Buttons and fields can't be used during a save. A traveler waits, so the test does too. */
async function ready<T extends Element>(control: Promise<T>) {
  const found = await control;
  await waitFor(() => {
    if (found.matches(":disabled")) throw Error("Still disabled: " + found.outerHTML.slice(0, 200));
  });
  return found;
}
export const click = async (name: Name, scope?: Scope) => user.click(await ready(button(name, scope)));
export const dialog = (name?: Name) =>
  name
    ? screen.findByRole<HTMLDialogElement>("dialog", { name })
    : waitFor(() => {
        // Some panels beside the page are dialogs too.
        const all = (kind: string) => [...document.querySelectorAll<HTMLDialogElement>(kind)];
        const panel = all("[role=dialog]").filter((found) => !isInaccessible(found));
        const open = all("dialog[open]").at(-1) ?? panel.at(-1);
        if (!open) throw Error("No dialog is open");
        return open;
      });
export const closed = () => gone(() => document.querySelector("dialog[open]"));

export async function field(label: Name, scope: Scope = screen) {
  const found = await waitFor(() => {
    // The page can draw a panel again meanwhile. Waiting for more in the old one would never end.
    if (scope instanceof HTMLElement && !scope.isConnected) return null;
    const [input, ...others] = inside(scope)
      .queryAllByLabelText<HTMLInputElement>(label, { selector: "input, select, textarea" })
      .filter((found) => !isInaccessible(found));
    if (!input || others.length) throw Error(`${input ? "Several fields" : "No field"} called ${label}`);
    return input;
  });
  if (!found) throw Error(`The part of the page with ${label} is gone`);
  return found;
}
export async function fill(label: Name, value: string, scope?: Scope) {
  const input = await ready(field(label, scope));
  act(() => input.focus());
  fireEvent.change(input, { target: { value } });
}
export async function select(label: Name, option: string, scope?: Scope) {
  await user.selectOptions(await ready(field(label, scope)), option);
}
export const tick = async (label: Name, scope?: Scope) => user.click(await ready(field(label, scope)));
export const gone = (find: () => Element | null) =>
  waitFor(() => {
    const left = find();
    const problem = left?.querySelector("[role=alert]")?.textContent;
    if (left) throw Error("Still there: " + (problem ?? left.outerHTML.slice(0, 200)));
  });

export const focused = (target: Element | null) =>
  waitFor(() => {
    const now = document.activeElement;
    if (now !== target) throw Error("The focus is on " + now?.outerHTML.slice(0, 200));
  });

export const saved = () =>
  waitFor(() => expect(document.querySelector(".save-state")?.textContent ?? "").not.toMatch("Saving"));
export async function read(): Promise<Trip> {
  await saved();
  return readTrip(person);
}
export const write = (trip: Trip) => act(() => writeTrip(person, trip));

export const popup = () =>
  waitFor(() => {
    const open = [...document.querySelectorAll<HTMLElement>(":popover-open:not(.hint)")].at(-1);
    if (!open) throw Error("Nothing popped up");
    return open;
  });

export async function viewAs(name: string) {
  await click(/^Viewing itinerary: /);
  await click(name, await popup());
}

export async function press(target: HTMLElement, keys: string) {
  act(() => target.focus());
  await user.keyboard(keys);
}

export const moreDetails = async () => click("More details", await popup());
export async function newActivity(day: string) {
  await click(`Add an activity on ${day}`);
  await click("New activity", await popup());
  await moreDetails();
}

export const card = (day: string, name: string) =>
  waitFor(() => {
    const column = document.querySelector<HTMLElement>(`[data-ag-day="${day}"]`)!;
    return within(column).getByRole("button", { name: RegExp("^" + name) });
  });

export async function choose(menu: "Group" | "Sort", choice: string) {
  await click(RegExp(`^${menu}(:|$)`));
  await user.click(await within(await popup()).findByRole("radio", { name: choice }));
  await user.keyboard("{Escape}");
}

export const says = (find: () => Element | null | Promise<Element | null>, text: string | RegExp) =>
  waitFor(async () => expect((await find())?.textContent).toMatch(text));

const panels = ".activity-panel, .visit-panel";
export const panel = () =>
  waitFor(() => {
    const found = [...document.querySelectorAll<HTMLElement>(panels)].find((panel) => !isInaccessible(panel));
    if (!found) throw Error("No panel is open");
    return found;
  });
export const noPanel = () =>
  gone(() => [...document.querySelectorAll(panels)].find((panel) => !isInaccessible(panel)) ?? null);

/** The window behind Add stays until its plan is saved, and another one opened before that would close with it. */
export const noAddWindow = () => gone(() => document.querySelector(".add-window"));

export const row = (name: string) =>
  waitFor(() => {
    const rows = [...document.querySelectorAll<HTMLElement>(".activity-row")];
    const found = rows.find((entry) => entry.textContent!.includes(name));
    if (!found) throw Error("No row for " + name);
    return found;
  });
export const openRow = async (name: string) =>
  user.click((await row(name)).querySelector<HTMLElement>(".activity-title")!);
export async function quick(name: string) {
  await click("New activity");
  const window = await popup();
  await press(await field("Name", window), name + "{Enter}");
  await waitFor(() => expect(window.isConnected).toBe(false));
}

type Line =
  | "Day and time"
  | "Address"
  | "Part of"
  | "Leg of"
  | "Booking"
  | "Notes"
  | "Website"
  | "Type"
  | "Options"
  | "Attending"
  | "Dates"
  | "Price"
  | "Price per night"
  | "Cancellation"
  | "Cancellation policy"
  | "Arrival and departure"
  | "Staying"
  | "Check-in and checkout"
  | "From and to"
  | "Kind of transport"
  | "Traveling";
export const line = async (name: Line) =>
  button(RegExp(`^(${name}: |Add ${name.toLowerCase()}$)`), await panel());
const detail = () => document.querySelector<HTMLElement>(".detail-window");
export async function openLine(name: Line) {
  await user.click(await ready(line(name)));
  return waitFor(() => detail() ?? Promise.reject(Error("No window for " + name)));
}
export const done = async () => click("Done", detail()!);
async function pickFrom(window: HTMLElement, name: string, category: string) {
  const toggle = within(window).queryByRole("group", { name: "Category" });
  if (toggle) await click(category, toggle);
  await click(name, await within(window).findByRole("group", { name: category }));
}
export const chooseType = async (name: string, category = "Activity") =>
  pickFrom(await openLine("Type"), name, category);
export const noWindow = () => gone(detail);
export async function pickType(name = "General", category = "Activity") {
  const shown = detail()?.querySelector(".type-group") ? detail()! : await openLine("Type");
  await pickFrom(shown, name, category);
}
export async function change(name: Line, values: Record<string, string>) {
  const window = await openLine(name);
  for (const [label, value] of Object.entries(values)) await fill(label, value, window);
  await done();
}
export async function travelBy(mode: string) {
  await select("Mode", mode, await openLine("Kind of transport"));
  await done();
}
export const visitNotes = "Only for this visit";

/** Give signals that are on their way the time to arrive, before checking that nothing happened. */
export const hear = () => act(() => new Promise((resolve) => setTimeout(resolve, 300)));

export async function drag(source: HTMLElement, day: string, time: string) {
  const data = new Map<string, string>();
  const dataTransfer = {
    setData: (type: string, value: string) => void data.set(type, value),
    getData: (type: string) => data.get(type) ?? "",
    setDragImage() {},
    get types() {
      return [...data.keys()];
    },
  };
  const from = source.closest("[draggable=true]")!;
  const column = document.querySelector<HTMLElement>(`[data-ag-day="${day}"]`)!;
  const [hours, minutes] = time.split(":").map(Number);
  const hourHeight = parseFloat(
    column.closest<HTMLElement>("[style*='--ag-hour']")!.style.getPropertyValue("--ag-hour"),
  );
  const at = { dataTransfer, clientX: 1, clientY: (hours + minutes / 60) * hourHeight + 1 };
  fireEvent.dragStart(from, { dataTransfer });
  fireEvent.dragOver(column, at);
  fireEvent.drop(column, at);
  fireEvent.dragEnd(from, { dataTransfer });
}
