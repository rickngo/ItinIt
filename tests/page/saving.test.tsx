import { editableItems } from "../trips";
import { expect, test, vi } from "vitest";
import { agendaItems } from "../../lib/model";
import { applyItem } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import {
  act,
  button,
  card,
  change,
  cleanup,
  click,
  closed,
  dialog,
  done,
  drag,
  failNextSave,
  field,
  fill,
  gone,
  hear,
  intercept,
  line,
  load,
  newActivity,
  noPanel,
  noWindow,
  open,
  openLine,
  panel,
  popup,
  read,
  reload,
  render,
  saved,
  says,
  screen,
  select,
  user,
  visitNotes,
  waitFor,
  within,
  write,
  pickType,
} from "./app";

const [monday, wednesday, thursday, friday] = ["2027-04-05", "2027-04-07", "2027-04-08", "2027-04-09"];
const coffee = editableItems(sampleTrip).find((i) => i.title === "Morning coffee")!;
const state = () => document.querySelector(".save-state");
const alert = () => within(screen.getByRole("main")).queryByRole("alert");
const placed = async () => agendaItems(await read()).find((i) => i.id === coffee.id)!;
const openCoffee = async (day = monday) => user.click(await card(day, "Morning coffee,"));
async function move(from: string, to: string) {
  await openCoffee(from);
  await change("Day and time", { Day: to });
  if (screen.queryByRole("button", { name: "Keep overlap" })) await click("Keep overlap");
  await card(to, "Morning coffee,");
}
const notes = "By the window";
async function note() {
  await openCoffee();
  await change("Notes", { [visitNotes]: notes });
}

function holdSaves() {
  let answer = (_: "save" | "fail") => {};
  const held = new Promise<"save" | "fail">((resolve) => (answer = resolve));
  let sent = 0;
  intercept((path, ask) => {
    if (path !== "/api/trips") return;
    const first = !sent++;
    return held.then((how) =>
      how === "fail" && first ? Response.json({ error: "The server is full." }, { status: 500 }) : ask(),
    );
  });
  return { answer: (how: "save" | "fail") => act(async () => answer(how)), sent: () => sent };
}

test("edits show at once, wait in line while a save is on its way and arrive in order", async () => {
  await open();
  const saves = holdSaves();
  await move(monday, thursday);
  await says(state, /Saving…/);
  await move(thursday, wednesday);
  await click("Undo");
  await card(thursday, "Morning coffee,");
  expect(saves.sent()).toBe(1);
  await saves.answer("save");
  await says(state, /^Saved$/);
  expect(saves.sent()).toBe(3);
  expect((await placed()).date).toBe(thursday);
  await click("Undo");
  await card(monday, "Morning coffee,");
  expect((await placed()).date).toBe(monday);
});

test("when a save fails, it and the edits built on it go back and can be tried again", async () => {
  await open();
  const saves = holdSaves();
  await drag(await card(monday, "Morning coffee,"), thursday, "15:00");
  await drag(await card(thursday, "Morning coffee,"), wednesday, "16:00");
  await card(wednesday, "Morning coffee,");
  await saves.answer("fail");
  await says(alert, /The server is full\./);
  await says(alert, /An earlier change wasn’t saved\./);
  await card(monday, "Morning coffee,");
  expect(await button("Undo")).toHaveProperty("disabled", true);
  expect(saves.sent()).toBe(1);
  expect((await placed()).date).toBe(monday);
  await click("Retry");
  await card(wednesday, "Morning coffee,");
  expect(await placed()).toMatchObject({ date: wednesday, time: "16:00" });
});

test("an unrelated edit is saved when the one before it fails", async () => {
  await open();
  const saves = holdSaves();
  await drag(await card(monday, "Morning coffee,"), thursday, "15:00");
  const title = "Uji tea houses";
  await drag(await card(friday, title + ","), wednesday, "20:00");
  await saves.answer("fail");
  await says(alert, /Couldn’t move Morning coffee\. The server is full\./);
  await card(monday, "Morning coffee,");
  await card(wednesday, title + ",");
  await waitFor(async () =>
    expect(agendaItems(await read()).find((i) => i.title === title)).toMatchObject({
      date: wednesday,
      time: "20:00",
    }),
  );
  expect((await placed()).date).toBe(monday);
  await click("Retry");
  await card(thursday, "Morning coffee,");
  expect((await placed()).date).toBe(thursday);
  await gone(alert);
  await click("Undo");
  await card(monday, "Morning coffee,");
  await click("Undo");
  await card(friday, title + ",");
});

test("a failed drag names what stayed put and can be tried again", async () => {
  await open();
  failNextSave("The server is full");
  await drag(await card(monday, "Morning coffee,"), thursday, "15:00");
  await says(alert, "Couldn’t move Morning coffee. The server is full");
  await card(monday, "Morning coffee,");
  await click("Retry");
  await card(thursday, "Morning coffee,");
  await gone(alert);
});

test("a changed line shows at once, and can be tried again when its save fails", async () => {
  await open();
  const saves = holdSaves();
  await note();
  await noWindow();
  await says(() => line("Notes"), notes);
  await user.click(await card(monday, "Kiyomizu-dera,"));
  await saves.answer("fail");
  await says(alert, "Couldn’t change Morning coffee. The server is full.");
  await says(panel, /Kiyomizu/);
  expect((await placed()).notes).not.toBe(notes);
  await click("Retry");
  await waitFor(async () => expect((await placed()).notes).toBe(notes));
});

test("something new closes at once and comes back as it was when its save fails", async () => {
  await open();
  const saves = holdSaves();
  await draft(monday, "Lantern shop");
  await click(/^Add to /, await panel());
  await noPanel();
  expect(screen.queryByRole("button", { name: "Resume" })).toBeNull();
  await user.click(await card(monday, "Kiyomizu-dera,"));
  await saves.answer("fail");
  await says(panel, /Kiyomizu/);
  await click("Resume");
  await says(() => line("Notes"), "Bring cash for Lantern shop");
  await click(/^Add to /, await panel());
  await noPanel();
  await card(monday, "Lantern shop");
});

test("removing a visit shows at once, and a failure brings it back", async () => {
  await open();
  const saves = holdSaves();
  await openCoffee();
  await click("Remove from itinerary");
  await click("Remove", await dialog("Remove Morning coffee?"));
  const coffeeCard = () => screen.queryByRole("button", { name: /^Morning coffee,/ });
  await gone(coffeeCard);
  expect(document.querySelector("dialog[open]")).toBeNull();
  await saves.answer("fail");
  await card(monday, "Morning coffee,");
  await says(alert, "Couldn’t remove Morning coffee. The server is full.");
});

test("a new name that fails to save stays, and is never called saved", async () => {
  await open();
  await click("New activity");
  await fill("Name", "Kyoto gardens", await popup());
  failNextSave("The server is full");
  await click("Save activity", await popup());
  await screen.findByText("The server is full");
  await says(state, /^Not saved$/);
  expect((await field("Name", await panel())).value).toBe("Kyoto gardens");
  await click("Save activity");
  await noPanel();
  await says(state, /^Saved$/);
  expect((await read()).activities.filter((a) => a.name === "Kyoto gardens")).toHaveLength(1);
});

test("neither a save nor another section loads every trip again", async () => {
  await open();
  await says(state, /^Saved$/);
  await hear();
  const asked: string[] = [];
  intercept((path) => void asked.push(path));
  await move(monday, thursday);
  await says(state, /^Saved$/);
  for (const tab of ["Activities", "Stays", "Transport", "Itinerary"]) await click(tab);
  await hear();
  expect(asked.filter((path) => path === "/api/trips")).toHaveLength(1);
  expect(asked.filter((path) => path.endsWith("load_trips"))).toHaveLength(0);
});

for (const choice of ["Keep mine", "Use theirs"])
  test(`a visit two people changed can be finished with ${choice}`, async () => {
    await open();
    await openCoffee();
    await openLine("Notes");
    await fill(visitNotes, notes);
    const theirs = applyItem(await read(), { ...coffee, time: "08:30", endTime: "09:30" });
    theirs.visits.find((v) => v.id !== coffee.id && v.time.start.instant.startsWith("2027-04-05"))!.notes =
      "From a friend";
    await write(theirs);
    await done();
    const question = () => dialog("Someone else changed this too");
    await says(question, /8:30/);
    await user.keyboard("{Escape}");
    expect((await field(visitNotes)).value).toBe(notes);
    await done();
    await click(choice, await question());
    await noWindow();
    await closed();
    const mine = choice === "Keep mine";
    expect(await placed()).toMatchObject(
      mine ? { time: "08:00", notes } : { time: "08:30", notes: coffee.notes },
    );
    expect((await read()).visits.filter((v) => v.notes === "From a friend")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Resume" })).toBeNull();
  });

test("says Offline in words, and warns before closing with unsaved work", async () => {
  await open();
  const closing = () => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };
  await says(state, /^Saved$/);
  expect(closing()).toBe(false);
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  act(() => void window.dispatchEvent(new Event("offline")));
  await says(state, /^Offline$/);
  online.mockReturnValue(true);
  act(() => void window.dispatchEvent(new Event("online")));
  await says(state, /^Saved$/);
  await openCoffee();
  await openLine("Notes");
  await fill(visitNotes, notes);
  expect(closing()).toBe(true);
});

test("a crash offers a way back to the saved plan, without the technical reason", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await open();
  await saved();
  cleanup();
  const broken = vi.spyOn(window, "matchMedia").mockImplementation(() => {
    throw Error("A broken screen");
  });
  await expect(load()).rejects.toThrow("A broken screen");
  broken.mockRestore();
  const { default: CrashScreen } = await import("../../app/error");
  render(<CrashScreen error={Error("A broken screen")} />);
  await screen.findByRole("heading", { name: "Something went wrong" });
  expect(screen.queryByText(/A broken screen/)).toBeNull();
  await button("Try again");
  await reload();
  await card(monday, "Morning coffee,");
});

const drafts = ["Morning market", "Fan museum", "Picnic lunch"];
async function draft(day: string, name: string) {
  await newActivity(day);
  await fill("Name", name, await panel());
  await pickType();
  await change("Notes", { [visitNotes]: "Bring cash for " + name });
  await change("Day and time", { "Start time": "20:30" });
  await noWindow();
}

test("several drafts wait at once, and each can be resumed or canceled", async () => {
  await open();
  for (const [i, name] of drafts.entries()) {
    await draft([monday, wednesday, thursday][i], name);
  }
  await click("Close panel");
  await click("Transport");
  expect((await button("Resume")).getAttribute("aria-description")).toBe("3 unsaved drafts");
  await click("Resume");
  for (const [resumed, next] of [
    ["Picnic", "Morning"],
    ["Morning", "Fan"],
    ["Fan", "Picnic"],
  ]) {
    await says(() => line("Notes"), "Bring cash for " + resumed);
    const others = (await field("Unsaved drafts", await panel())) as unknown as HTMLSelectElement;
    expect(others.options).toHaveLength(2);
    const option = [...others.options].find((o) => o.text.includes(next))!;
    await select("Unsaved drafts", option.value, await panel());
    await click("Resume");
  }
  await click("Cancel", await panel());
  await waitFor(async () =>
    expect((await button("Resume")).getAttribute("aria-description")).toBe("2 unsaved drafts"),
  );
});

test("a panel in which nobody changed anything leaves no draft", async () => {
  await open();
  const resume = () => screen.queryByRole("button", { name: "Resume" });
  await openCoffee();
  await click("Close panel");
  await noPanel();
  expect(resume()).toBeNull();
  await newActivity(monday);
  await click("Close panel");
  await noPanel();
  expect(resume()).toBeNull();
});

test("a draft survives another theme, and is saved with everything typed", async () => {
  await open();
  await draft(monday, "Lantern shop");
  await click("Profile");
  const profile = await dialog("Profile");
  await select("Theme", (await themes(profile)).at(-1)!, profile);
  await click("Dark", profile);
  await click("Save changes", profile);
  await waitFor(() => expect(document.documentElement.dataset.theme).toBe("dark"));
  await says(() => line("Notes"), "Bring cash");
  await click("Close panel");
  await click("Resume");
  await click(/^Add to /, await panel());
  await noPanel();
  await reload();
  await user.click(await card(monday, "Lantern shop"));
  await says(() => line("Notes"), "Bring cash");
});
async function themes(profile: HTMLElement) {
  const theme = (await field("Theme", profile)) as unknown as HTMLSelectElement;
  return [...theme.options].map((option) => option.text);
}

test("Escape clears the search, then closes the panel, and never the Library", async () => {
  await open();
  const library = screen.getByRole("complementary", { name: "Planning sidebar" });
  const search = within(library).getByRole<HTMLInputElement>("textbox");
  await openCoffee();
  await user.type(search, "river{Escape}");
  expect(search.value).toBe("");
  await panel();
  await user.keyboard("{Escape}");
  await noPanel();
  await user.keyboard("{Escape}");
  within(library).getByRole("textbox");
});

test("a save that never gets an answer gives up and can be tried again", async () => {
  await open();
  const limit = new AbortController();
  vi.spyOn(AbortSignal, "timeout").mockReturnValue(limit.signal);
  const { fetch } = globalThis;
  const saves = vi.fn(
    (signal: AbortSignal) =>
      new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(new DOMException("Too late", "TimeoutError"))),
      ),
  );
  vi.stubGlobal("fetch", (input: string, init?: RequestInit) =>
    input === "/api/trips" ? saves(init!.signal!) : fetch(input, init),
  );
  await drag(await card(monday, "Morning coffee,"), thursday, "15:00");
  await waitFor(() => expect(saves).toHaveBeenCalled());
  await act(async () => limit.abort());
  await says(alert, "Couldn’t move Morning coffee. Check your connection");
  vi.stubGlobal("fetch", fetch);
  await click("Retry");
  await card(thursday, "Morning coffee,");
  await gone(alert);
});
