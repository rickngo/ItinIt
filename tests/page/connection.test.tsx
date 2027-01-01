import { expect, test, vi } from "vitest";
import { agendaItems } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { row as cloudRow, rpc } from "../cloudFixture";
import {
  act,
  button,
  card,
  change,
  click,
  dialog,
  fill,
  gone,
  intercept,
  load,
  newActivity,
  noPanel,
  noWindow,
  open,
  panel,
  person,
  read,
  render,
  row,
  says,
  screen,
  signIn,
  user,
  visitLink,
  visitNotes,
  waitFor,
  within,
  pickType,
} from "./app";
import { saveTrip } from "../saving";

const [monday, thursday] = ["2027-04-05", "2027-04-08"];
const noDialog = () => gone(() => document.querySelector("dialog[open]"));
const alert = () => within(screen.getByRole("main")).queryByRole("alert");
const noConnection = () => Promise.reject(new TypeError("Failed to fetch"));
const cutOff = (path: string) => intercept((asked) => (asked === path ? noConnection() : undefined));

function loseAnswer(path: string) {
  intercept((asked, ask) => {
    if (asked !== path) return;
    intercept();
    return ask().then(noConnection);
  });
}

function giveUpAtOnce(path: string) {
  const late = AbortSignal.abort(new DOMException("Late", "TimeoutError"));
  vi.spyOn(AbortSignal, "timeout").mockReturnValue(late);
  intercept((asked) => (asked.endsWith(path) ? Promise.reject(late.reason as Error) : undefined));
}

async function note(name: string, notes: string) {
  await user.click(await card(monday, name + ","));
  await change("Notes", { [visitNotes]: notes });
  await noWindow();
}
const notesOf = async (name: string) =>
  agendaItems(await read()).find((item) => item.title === name && item.kind === "visit")?.notes;

function closing() {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

test("every failed change waits for Retry, and closing warns until then", async () => {
  await open();
  cutOff("/api/trips");
  await note("Morning coffee", "By the window");
  await says(alert, "Couldn’t change Morning coffee. Check your connection.");
  await note("Kiyomizu-dera", "Bring cash");
  await says(alert, "Couldn’t change Morning coffee. Couldn’t change Kiyomizu-dera. Check your connection.");
  expect(closing()).toBe(true);
  await click("Retry");
  await says(alert, "Couldn’t change Morning coffee. Couldn’t change Kiyomizu-dera. Check your connection.");
  intercept();
  await click("Retry");
  await gone(alert);
  await waitFor(async () => expect(await notesOf("Kiyomizu-dera")).toBe("Bring cash"));
  expect(await notesOf("Morning coffee")).toBe("By the window");
  expect(closing()).toBe(false);
});

test("two failed changes of one visit are both saved, without asking about the traveler’s own change", async () => {
  await open();
  cutOff("/api/trips");
  await note("Morning coffee", "By the window");
  await change("Day and time", { "Start time": "07:30", "End time": "08:15" });
  await says(alert, /Couldn’t change Morning coffee\. Check/);
  intercept();
  await click("Retry");
  await gone(alert);
  await waitFor(async () => {
    const coffee = agendaItems(await read()).find((item) => item.title === "Morning coffee");
    expect(coffee).toMatchObject({ time: "07:30", notes: "By the window" });
  });
  expect(document.querySelector("dialog[open]")).toBeNull();
});

test("removing a visit again replaces its failed removal", async () => {
  await open();
  cutOff("/api/trips");
  await user.click(await card(monday, "Morning coffee,"));
  await click("Remove from itinerary");
  await click("Remove", await dialog("Remove Morning coffee?"));
  await says(alert, "Couldn’t remove Morning coffee. Check your connection.");
  intercept();
  await user.click(await card(monday, "Morning coffee,"));
  await click("Remove from itinerary");
  await click("Remove", await dialog("Remove Morning coffee?"));
  await gone(alert);
});

test("a change that arrived without an answer can be sent again", async () => {
  await open();
  loseAnswer("/api/trips");
  await note("Morning coffee", "By the window");
  await says(alert, "Couldn’t change Morning coffee. Check your connection.");
  await click("Retry");
  await gone(alert);
  expect(await notesOf("Morning coffee")).toBe("By the window");
  expect(document.querySelector("dialog[open]")).toBeNull();
});

test("an activity that arrived without an answer is added once", async () => {
  await open();
  await newActivity(thursday);
  await user.keyboard("Lantern shop");
  await pickType();
  loseAnswer("/api/trips");
  await click(/^Add to /, await panel());
  await says(panel, /Couldn’t connect/);
  await click(/^Add to /, await panel());
  await noPanel();
  const trip = await read();
  expect(trip.activities.filter((a) => a.name === "Lantern shop")).toHaveLength(1);
  expect(agendaItems(trip).filter((item) => item.title === "Lantern shop")).toHaveLength(1);
});

test("a trip that was created without an answer opens, with what the form says now", async () => {
  await signIn();
  await load();
  await click("Create trip");
  const form = await dialog("Create a trip");
  await fill(/^Trip name/, "Lisbon", form);
  await fill(/^Destination$|^Destination\b(?!.*zone)/, "Zzyzxville", form);
  await fill(/^Start date/, "2027-05-05", form);
  await fill(/^End date/, "2027-05-08", form);
  await click("Next", form);
  await fill(/time zone/i, "Europe/Lisbon", form);
  loseAnswer("/api/trips");
  await click("Create trip", form);
  await says(() => form, /Couldn’t connect/);
  await click("Back", form);
  await fill(/^Trip name/, "Lisbon with friends", form);
  await click("Next", form);
  await click("Create trip", form);
  await screen.findByRole("heading", { level: 1, name: "Lisbon with friends" });
  expect((await rpc(person.n, "load_trips")).map((c) => c.trip.title)).toEqual(["Lisbon with friends"]);
});

test("opening stops when the sign-in service never answers, and can be tried again", async () => {
  await signIn();
  giveUpAtOnce("/auth/v1/user");
  await load();
  await screen.findByRole("heading", { name: "Your trips didn’t load" });
  vi.restoreAllMocks();
  intercept();
  await click("Try again");
  await screen.findByRole("heading", { name: "No trips yet" });
});

test("a heart that couldn’t be saved offline says so, and the message goes once the connection is back", async () => {
  await open();
  await click("Activities");
  const heart = async () => button("Interested in Bamboo grove walk", await row("Bamboo grove walk"));
  await waitFor(async () => expect(await heart()).toHaveProperty("disabled", false));
  intercept((path) => (path.endsWith("set_activity_interest") ? noConnection() : undefined));
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  window.dispatchEvent(new Event("offline"));
  await user.click(await heart());
  await says(alert, "Activity interest could not be updated.");
  expect((await heart()).getAttribute("aria-pressed")).toBe("false");
  intercept();
  vi.restoreAllMocks();
  window.dispatchEvent(new Event("online"));
  await gone(alert);
});

test("a view link gives up on a database that never answers, and speaks to its visitor", async () => {
  await open(sampleTrip);
  const token = await rpc(person.n, "change_view_link", person.id, "create");
  vi.spyOn(console, "error").mockImplementation(() => {});
  giveUpAtOnce("itinit_read_link");
  await expect(visitLink(token!)).rejects.toThrow("The shared itinerary could not be loaded.");
  const { default: Unreachable } = await import("../../app/share/[token]/error");
  render(<Unreachable />);
  await screen.findByRole("heading", { name: "The itinerary didn’t load" });
  await button("Try again");
  vi.restoreAllMocks();
});

async function rename(title: string) {
  const form = await dialog();
  await fill(/^Trip name/, title, form);
  await click("Save changes", form);
}

test("a new trip name after a failed one is the one that is saved", async () => {
  await open();
  await click("Edit trip");
  cutOff("/api/trips");
  await rename("Spring trip");
  await says(() => document.querySelector("dialog[open]"), /Couldn’t connect/);
  intercept();
  await rename("Kyoto with friends");
  await noDialog();
  expect((await read()).title).toBe("Kyoto with friends");
});

test("a trip name that arrived without an answer can be saved again or changed, without a question", async () => {
  await open();
  for (const again of ["Spring trip", "Kyoto with friends"]) {
    await click("Edit trip");
    loseAnswer("/api/trips");
    await rename("Spring trip");
    await says(() => document.querySelector("dialog[open]"), /Couldn’t connect/);
    await rename(again);
    await noDialog();
    expect((await read()).title).toBe(again);
  }
});

test("a change keeps its Retry when a friend changed the same thing and the connection fails again", async () => {
  await open();
  cutOff("/api/trips");
  await note("Morning coffee", "By the window");
  await says(alert, "Couldn’t change Morning coffee.");
  const { trip, revision } = await cloudRow(person.n, person.id);
  const { id } = agendaItems(trip).find((item) => item.title === "Morning coffee")!;
  const visits = trip.visits.map((v) => (v.id === id ? { ...v, notes: "From a friend" } : v));
  await act(() => saveTrip(person.n, { ...trip, visits }, revision));
  await act(() => void window.dispatchEvent(new Event("focus")));
  await screen.findByText("From a friend");
  intercept(noConnection);
  await click("Retry");
  await says(alert, "Couldn’t change Morning coffee.");
  expect(closing()).toBe(true);
  intercept();
  await click("Retry");
  await click("Keep mine");
  await gone(alert);
  await waitFor(async () => expect(await notesOf("Morning coffee")).toBe("By the window"));
});

test("an answer that stops halfway counts as a lost connection", async () => {
  await open();
  intercept((asked) => {
    if (asked !== "/api/trips") return;
    const body = new ReadableStream({ start: (stream) => stream.error(new TypeError("Failed to fetch")) });
    return Promise.resolve(new Response(body));
  });
  await note("Morning coffee", "By the window");
  await says(alert, "Couldn’t change Morning coffee. Check your connection.");
  intercept();
});
