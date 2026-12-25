import { renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { useTrips } from "../../components/trips/useTrips";
import type { CloudTrip } from "../../lib/cloud";
import { agendaItems, type Trip } from "../../lib/model";
import { applyItem } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { copyTrip } from "../trips";
import { invite, row as cloudRow, rpc, uid } from "../cloudFixture";
import {
  act,
  button,
  card,
  click,
  closed,
  dialog,
  done,
  field,
  fill,
  gone,
  hear,
  intercept,
  line,
  load,
  noWindow,
  open,
  openLine,
  openRow,
  panel,
  person,
  press,
  read,
  reload,
  row,
  saved,
  says,
  screen,
  signIn,
  user,
  visitNotes,
  within,
  write,
} from "./app";

const [monday, tuesday] = ["2027-04-05", "2027-04-06"];
const heading = (name: string) => screen.findByRole("heading", { level: 1, name });
const openCoffee = async () => user.click(await card(monday, "Morning coffee,"));
const notes = async () => field(visitNotes, await panel());
const find = (trip: Trip, title: string) =>
  agendaItems(trip).find((i) => i.title === title && i.kind === "visit")!;
const changed = async (title: string, change: object) => {
  const trip = await read();
  return applyItem(trip, { ...find(trip, title), ...change });
};
const renamed = async (from: string, to: string): Promise<Trip> => {
  const trip = await read();
  return { ...trip, activities: trip.activities.map((a) => (a.name === from ? { ...a, name: to } : a)) };
};

test("a friend's change waits while something is typed or a trip form is open", async () => {
  await open();
  await openCoffee();
  await openLine("Notes");
  await fill(visitNotes, "My coffee");
  await write(await renamed("Bamboo grove walk", "Bamboo at dawn"));
  await hear();
  await card(tuesday, "Bamboo grove walk,");
  expect((await notes()).value).toBe("My coffee");
  await done();
  await noWindow();
  await card(tuesday, "Bamboo at dawn,");
  const both = await read();
  expect(find(both, "Morning coffee").notes).toBe("My coffee");
  expect(find(both, "Bamboo at dawn")).toBeTruthy();

  await click("Edit trip");
  await write({ ...both, title: "Kyoto together" });
  await hear();
  expect(screen.queryByRole("heading", { name: "Kyoto together" })).toBeNull();
  await user.keyboard("{Escape}");
  await heading("Kyoto together");
});

test("a friend's change waits while plans are selected", async () => {
  await open();
  await click("Select");
  await openCoffee();
  await write(await renamed("Bamboo grove walk", "Bamboo at dawn"));
  await hear();
  await card(tuesday, "Bamboo grove walk,");
  await screen.findByText("1 selected");
  await click("Cancel");
  await card(tuesday, "Bamboo at dawn,");
});

test("an open panel follows the plan, and closes with its visit", async () => {
  await open();
  await openCoffee();
  await write(await changed("Morning coffee", { notes: "Their coffee" }));
  await says(() => line("Notes"), "Their coffee");
  const trip = await read();
  const { id } = find(trip, "Morning coffee");
  await write({ ...trip, visits: trip.visits.filter((v) => v.id !== id) });
  await gone(() => document.querySelector(".visit-panel"));
});

test("a change that arrives while an earlier one is being shown isn't lost", async () => {
  await signIn();
  const { result } = renderHook(() => useTrips());
  const list = (title: string) =>
    [{ trip: { ...sampleTrip, title }, revision: 1, access: {}, members: [] }] as unknown as CloudTrip[];
  const [first, second] = [list("First"), list("Second")];
  act(() => result.current.hold(first));
  act(() => {
    result.current.hold(second);
    result.current.apply(first);
  });
  expect(result.current.incoming).toBe(second);
  act(() => result.current.apply(second));
  expect(result.current.incoming).toBeUndefined();

  act(() => {
    result.current.hold(first);
    result.current.apply(second);
  });
  expect(result.current.incoming).toBeUndefined();
});

test("a lost signal or a failed load is made up for without loading the page again", async () => {
  await open();
  await saved();
  let [sent, failed] = [false, 0];
  intercept((path) => {
    if (path.endsWith("/itinit_save_trip")) sent = true;
    else if (sent && path.endsWith("/itinit_load_trips") && !failed++)
      return Promise.reject(new TypeError("Failed to fetch"));
  });
  await write(await renamed("Morning coffee", "Their coffee"));
  await card(monday, "Their coffee,");
  expect(failed).toBeGreaterThan(1);

  const { WebSocket } = globalThis;
  globalThis.WebSocket = class {
    close() {}
    send() {}
  } as never;
  try {
    await reload();
    await card(monday, "Their coffee,");
    await write(await renamed("Their coffee", "Late coffee"));
    await hear();
    await card(monday, "Their coffee,");
    await act(async () => void window.dispatchEvent(new Event("focus")));
    await card(monday, "Late coffee,");
  } finally {
    globalThis.WebSocket = WebSocket;
  }
});

test("a signal that can't be read still brings the change", async () => {
  await open();
  await saved();
  const parse = JSON.parse;
  vi.spyOn(JSON, "parse").mockImplementation((text: string, revive) => {
    const value = parse(text, revive);
    if (Array.isArray(value) && value[3] === "broadcast") value[4].payload = { unknown: true };
    return value;
  });
  await reload();
  await write(await renamed("Morning coffee", "Their coffee"));
  await card(monday, "Their coffee,");
});

test("losing access closes the trip and erases its copy, once a draft has been read", async () => {
  await signIn();
  const owner = person.n + 500_000;
  person.trip = copyTrip(sampleTrip);
  person.id = person.trip.id;
  await rpc(owner, "save_trip", person.trip, null);
  await invite(owner, person.id, person.n);
  await load();
  await heading(sampleTrip.title);
  await saved();
  await openCoffee();
  await openLine("Notes");
  await fill(visitNotes, "Copy me first");
  await rpc(owner, "remove_editor", person.id, uid(person.n));
  await screen.findByText(/Copy anything you need/);
  expect((await notes()).value).toBe("Copy me first");
  expect(localStorage.getItem("itinit.offline.v1")).not.toBeNull();
  await user.keyboard("{Escape}");
  await heading("No trips yet");
  expect(localStorage.getItem("itinit.offline.v1")).toBeNull();
});

test("a save that comes after losing access says so, and keeps what was typed to copy", async () => {
  await signIn();
  const owner = person.n + 500_000;
  person.trip = copyTrip(sampleTrip);
  person.id = person.trip.id;
  await rpc(owner, "save_trip", person.trip, null);
  await invite(owner, person.id, person.n);
  await load();
  await heading(sampleTrip.title);
  await openCoffee();
  await openLine("Notes");
  await fill(visitNotes, "Copy me first");
  intercept((path, ask) => {
    if (path !== "/api/trips") return;
    intercept();
    return rpc(owner, "remove_editor", person.id, uid(person.n)).then(ask);
  });
  await done();
  await screen.findByText(/Copy anything you need/);
  expect((await notes()).value).toBe("Copy me first");
});

test("a damaged trip never keeps the others from opening", async () => {
  await open();
  const friend = person.n + 500_000;
  const broken = { ...copyTrip(sampleTrip), title: "Broken trip", timeZone: "Nowhere/Zone" };
  await rpc(friend, "save_trip", broken, null);
  await invite(friend, broken.id, person.n);
  await reload();
  await screen.findByText(/“Broken trip” is damaged/);
  window.history.replaceState(null, "", "/trips/" + broken.id);
  await reload();
  await screen.findByText(/“Broken trip” is damaged/);
  expect(screen.queryByText(/You can’t open this trip/)).toBeNull();
});

test("a trip that gets damaged while it is open stays as it was", async () => {
  await open();
  const other = { ...copyTrip(sampleTrip), title: "Another trip" };
  await rpc(person.n, "save_trip", other, null);
  await reload();
  const { trip, revision } = await cloudRow(person.n, person.id);
  await act(() => rpc(person.n, "save_trip", { ...trip, timeZone: "Nowhere/Zone" }, revision));
  await hear();
  await heading(sampleTrip.title);
  expect(screen.queryByText(/was deleted/)).toBeNull();
});

test("without the server, the last trip opens to read and nothing can be changed", async () => {
  await open();
  await saved();
  intercept(() => Promise.reject(new TypeError("Failed to fetch")));
  await load();
  await screen.findByText(/Read-only copy from/);
  await heading(sampleTrip.title);
  for (const name of [/^New/, /^Add/, "Edit trip", "Share trip"])
    expect(screen.queryByRole("button", { name })).toBeNull();
  await openCoffee();
  const details = await dialog("Morning coffee");
  await says(() => details, "When");
  expect(within(details).queryByRole("textbox")).toBeNull();
  await user.keyboard("{Escape}");
  await closed();
  intercept();
  act(() => void window.dispatchEvent(new Event("online")));
  await button("Edit trip");
});

test("an activity detail that a friend changed too keeps what you typed, until you leave it", async () => {
  await open();
  await click("Activities");
  await openRow("Bamboo grove walk");
  await click("Edit name", await panel());
  await fill("Name", "Bamboo by moonlight");
  await write(await renamed("Bamboo grove walk", "Bamboo at dawn"));
  await hear();
  await press(await field("Name", await panel()), "{Tab}");
  await says(() => within(screen.getByRole("main")).queryByRole("alert"), "Someone else changed this too");
  await within(await panel()).findByRole("heading", { name: "Bamboo by moonlight" });
  expect((await read()).activities.map((a) => a.name)).toContain("Bamboo at dawn");
  await reload();
  await row("Bamboo at dawn");
});
