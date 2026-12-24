// The planner in a simulated page, with the made-up cloud behind it.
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
import { POST as trips } from "../../app/api/trips/route";
import { newId, type Trip } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { rpc, session } from "../cloudFixture";
import { outside, type Person, readTrip, writeTrip } from "../person";

export { act, fireEvent, render, screen, waitFor, within };
export { copyTrip } from "../trips";
export { me } from "../person";

const newUser = () => userEvent.setup({ delay: null, pointerEventsCheck: 0 });
export let user = newUser();
/** Who is signed in. Each test plans as somebody new. */
export let person: Person;
let count = 0;

// Requests to the app itself go straight to its own code. A test can answer one instead.
type Answer = (path: string, ask: () => Promise<Response>) => Promise<Response> | undefined;
let answer: Answer | undefined;
/** Answer the page's requests, those to the cloud included. Without an answer they go on as usual. */
export const intercept = (next?: Answer) => (answer = next);
const real = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input, location.href);
  const ask = async () => {
    const own = { "/api/trips": trips, "/api/places": places }[url.pathname];
    // The page's own abort signals aren't the ones this accepts.
    const plain = { ...init, signal: undefined };
    return own ? own(new Request(url, plain)) : real(url, plain);
  };
  return (await answer?.(url.pathname, ask)) ?? ask();
};

/** The next save fails on the server, once. */
export function failNextSave(error: string) {
  intercept((path) => {
    if (path !== "/api/trips") return;
    intercept();
    return Promise.resolve(Response.json({ error }, { status: 500 }));
  });
}

/** Hold requests to this address back, until the function that this returns is called. */
export function hold(path: string) {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  intercept((asked, ask) => (asked === path ? held.then(ask) : undefined));
  return () => {
    intercept();
    release();
  };
}

/** Load the page, as opening its address in a new tab would: nothing is left but what the device stored. */
export async function load() {
  cleanup();
  vi.resetModules();
  const { default: Planner } = await import("../../components/planner/Planner");
  render(<Planner />);
}

/** Open a view link, which needs no account. */
export async function visitLink(token: string) {
  cleanup();
  vi.resetModules();
  const { default: SharedTrip } = await import("../../app/share/[token]/page");
  render(await SharedTrip({ params: Promise.resolve({ token }) }));
}

/** Sign in without any trips. */
export async function signIn(n = Number(process.env.VITEST_WORKER_ID) * 1000 + ++count) {
  person = { n, id: newId() };
  user = newUser();
  intercept();
  localStorage.setItem("sb-127-auth-token", JSON.stringify(session(n)));
}

/** Open the planner on a trip saved to somebody new. */
export async function open(trip: Trip = sampleTrip) {
  await signIn();
  localStorage.setItem("itinit.active", person.id);
  person.trip = trip;
  await rpc(person.n, "save_trip", outside(person, trip), null);
  await reload();
}

export async function reload() {
  await saved();
  await load();
  await screen.findByRole("heading", { name: person.trip!.title });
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
/** The dialog with this name, or else the one in front of the page. */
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
/** Every dialog has closed. */
export const closed = () => gone(() => document.querySelector("dialog[open]"));

/** The field with this label that a traveler can see. */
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
/** Replace what a field says, at once. Use the keyboard when typing itself matters. */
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

/** This has the keyboard focus. */
export const focused = (target: Element | null) =>
  waitFor(() => {
    const now = document.activeElement;
    if (now !== target) throw Error("The focus is on " + now?.outerHTML.slice(0, 200));
  });

/** Changes show before they are saved. Wait for the last one to arrive. */
export const saved = () =>
  waitFor(() => expect(document.querySelector(".save-state")?.textContent ?? "").not.toMatch("Saving"));
export async function read(): Promise<Trip> {
  await saved();
  return readTrip(person);
}
/** Save to the same trip from somewhere else. */
export const write = (trip: Trip) => act(() => writeTrip(person, trip));

/** The menu or small window that is open. */
export const popup = () =>
  waitFor(() => {
    const open = [...document.querySelectorAll<HTMLElement>(":popover-open:not(.hint)")].at(-1);
    if (!open) throw Error("Nothing popped up");
    return open;
  });

/** Show somebody else's itinerary, or everyone's. */
export async function viewAs(name: string) {
  await click(/^Viewing itinerary: /);
  await click(name, await popup());
}

/** Press keys while this has the keyboard focus. */
export async function press(target: HTMLElement, keys: string) {
  act(() => target.focus());
  await user.keyboard(keys);
}

/** Start a new activity from the plus at the top of a day. */
export async function newActivity(day: string) {
  await click(`Add an activity on ${day}`);
  await click("New activity", await popup());
}

/** A plan on the calendar, by how its name starts. */
export const card = (day: string, name: string) =>
  waitFor(() => {
    const column = document.querySelector<HTMLElement>(`[data-ag-day="${day}"]`)!;
    return within(column).getByRole("button", { name: RegExp("^" + name) });
  });

/** Choose something in the Group or Sort menu above a list. */
export async function choose(menu: "Group" | "Sort", choice: string) {
  await click(RegExp(`^${menu}(:|$)`));
  await user.click(await within(await popup()).findByRole("radio", { name: choice }));
  await user.keyboard("{Escape}");
}

/** What this says, once it says it. */
export const says = (find: () => Element | null | Promise<Element | null>, text: string | RegExp) =>
  waitFor(async () => expect((await find())?.textContent).toMatch(text));

/** The open details, visit or form beside the page. */
const panels = ".activity-panel, .visit-panel";
export const panel = () =>
  waitFor(() => {
    const found = [...document.querySelectorAll<HTMLElement>(panels)].find((panel) => !isInaccessible(panel));
    if (!found) throw Error("No panel is open");
    return found;
  });
export const noPanel = () =>
  gone(() => [...document.querySelectorAll(panels)].find((panel) => !isInaccessible(panel)) ?? null);

/** An activity on the Activities page. */
export const row = (name: string) =>
  waitFor(() => {
    const rows = [...document.querySelectorAll<HTMLElement>(".activity-row")];
    const found = rows.find((entry) => entry.textContent!.includes(name));
    if (!found) throw Error("No row for " + name);
    return found;
  });
export const openRow = async (name: string) =>
  user.click((await row(name)).querySelector<HTMLElement>(".activity-title")!);
/** Add an activity by name alone. */
export async function quick(name: string) {
  await click("New activity");
  await user.keyboard(name + "{Enter}");
  await gone(() => document.querySelector(".quick-activity"));
}

type Line =
  | "Day and time"
  | "Address"
  | "Part of"
  | "Booking"
  | "Notes"
  | "Website"
  | "Kind of activity"
  | "Options"
  | "Attending"
  | "Dates"
  | "Price"
  | "Arrival and departure"
  | "Staying"
  | "Hotel hours"
  | "Kind of stay"
  | "From and to"
  | "Kind of transport"
  | "Traveling";
/** One detail in the open panel, which opens its window. */
export const line = async (name: Line) =>
  button(RegExp(`^(${name}: |Add ${name.toLowerCase()}$)`), await panel());
/** The small window over the panel. */
const detail = () => document.querySelector<HTMLElement>(".detail-window");
export async function openLine(name: Line) {
  await user.click(await ready(line(name)));
  return waitFor(() => detail() ?? Promise.reject(Error("No window for " + name)));
}
/** Keep what was entered in the window. It closes, unless there is something to correct or answer. */
export const done = async () => click("Done", detail()!);
export const noWindow = () => gone(detail);
/** Change details of the open panel through their window, up to pressing Done. */
export async function change(name: Line, values: Record<string, string>) {
  const window = await openLine(name);
  for (const [label, value] of Object.entries(values)) await fill(label, value, window);
  await done();
}
/** Say how something travels, before its places: a flight goes by airport codes. */
export async function travelBy(mode: string) {
  await select("Mode", mode, await openLine("Kind of transport"));
  await done();
}
/** Notes of one visit, next to those of its activity. */
export const visitNotes = "Only for this visit";

/** Give signals that are on their way the time to arrive, before checking that nothing happened. */
export const hear = () => act(() => new Promise((resolve) => setTimeout(resolve, 300)));

/** Drag to a time on a day, as a mouse would. Where exactly it lands is for a real browser to test. */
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
  const at = { dataTransfer, clientX: 1, clientY: (hours + minutes / 60 - 7) * hourHeight + 1 };
  fireEvent.dragStart(from, { dataTransfer });
  fireEvent.dragOver(column, at);
  fireEvent.drop(column, at);
  fireEvent.dragEnd(from, { dataTransfer });
}
