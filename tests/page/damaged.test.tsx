import { afterEach, expect, test, vi } from "vitest";
import { sampleTrip } from "../../lib/sampleTrip";
import { damage, invite, rpc } from "../cloudFixture";
import {
  act,
  button,
  card,
  click,
  copyTrip,
  dialog,
  fill,
  hear,
  intercept,
  load,
  open,
  openLine,
  person,
  read,
  reload,
  screen,
  signIn,
  user,
  visitNotes,
  within,
} from "./app";

const monday = "2027-04-05";
const heading = (name: string | RegExp) => screen.findByRole("heading", { name });
const coffee = "Morning coffee";

afterEach(() => {
  vi.doUnmock("../../components/agenda/Agenda");
  vi.doUnmock("../../components/planner/panels/PlacedPanel");
  vi.doUnmock("../../components/planner/dialogs/OverlayDialog");
});

/** The device gets this answer in place of the trips as they are saved. */
function loadAs(change: (text: string) => string) {
  intercept((path, ask) =>
    path.endsWith("itinit_load_trips")
      ? ask().then(async (r) => new Response(change(await r.text()), { headers: r.headers }))
      : undefined,
  );
}

test("a damaged plan makes the trip read-only until it is removed, and nothing else is lost", async () => {
  await open();
  const before = await read();
  await act(() => damage(person.id, coffee));
  await reload();
  await screen.findByText(/“Morning coffee” is damaged/);
  await card(monday, "Kiyomizu-dera,");
  expect(document.querySelector(`[data-ag-day="${monday}"]`)!.textContent).not.toContain(coffee);
  expect(screen.queryByRole("button", { name: "Edit trip" })).toBeNull();
  await click("Remove…");
  const question = await dialog("Remove Morning coffee?");
  within(question).getByText(/Apr 5, 2028 · 8:00–9:00 AM/);
  await click("Cancel", question);
  await click("Remove…");
  await click("Remove", await dialog("Remove Morning coffee?"));
  await button("Edit trip");
  const after = await read();
  const lost = before.visits.filter((v) => !after.visits.some((left) => left.id === v.id));
  expect(lost).toHaveLength(1);
  expect({ ...after, visits: [] }).toEqual({ ...before, visits: [] });
});

test("somebody else’s change while a damaged plan is being removed isn’t overwritten", async () => {
  await open();
  await act(() => damage(person.id, coffee));
  await reload();
  await click("Remove…");
  const question = await dialog("Remove Morning coffee?");
  intercept((path, ask) => {
    if (path !== "/api/trips") return;
    intercept();
    return damage(person.id, "Kiyomizu-dera").then(ask);
  });
  await click("Remove", question);
  await dialog("Remove 2 damaged plans?");
  await screen.findByText(/The trip changed/);
});

test("a trip that is damaged while something is typed lets it be copied first", async () => {
  await open();
  await user.click(await card(monday, coffee));
  await openLine("Notes");
  await fill(visitNotes, "Copy me first");
  await act(() => damage(person.id, coffee));
  await hear();
  expect(screen.getByLabelText<HTMLTextAreaElement>(visitNotes).value).toBe("Copy me first");
  await click("Done");
  await screen.findByText(/This trip can only be read now. Copy anything you need/);
  expect((await screen.findByLabelText<HTMLTextAreaElement>(visitNotes)).value).toBe("Copy me first");
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
});

test("an edit of a saved activity in a damaged trip can only be discarded, and then the trip is read-only", async () => {
  await open();
  await user.click(await card(monday, coffee));
  await openLine("Notes");
  await fill("Notes", "Copy me first");
  await act(() => damage(person.id, coffee));
  await click("Done");
  const discard = await button("Discard edits");
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  await user.click(discard);
  await screen.findByText(/“Morning coffee” is damaged/);
});

test("with only a damaged trip, somebody can still start a new one", async () => {
  await signIn();
  const trip = { ...copyTrip(sampleTrip), title: "Broken trip" };
  await rpc(person.n, "save_trip", trip, null);
  await damage(trip.id);
  await load();
  await heading("“Broken trip” is damaged");
  await button("Try again");
  await button("Use another account");
  await click("Create trip");
  await dialog("Create a trip");
});

test("a damaged trip stays in My trips and leads back", async () => {
  await open();
  const friend = person.n + 500_000;
  const broken = { ...copyTrip(sampleTrip), title: "Broken trip" };
  await rpc(friend, "save_trip", broken, null);
  await invite(friend, broken.id, person.n);
  await damage(broken.id);
  await reload();
  await click(/My trips$/);
  await click(/^Broken trip/, await dialog("My trips"));
  await heading("“Broken trip” is damaged");
  await click("Try again");
  await hear();
  await heading("“Broken trip” is damaged");
  await click("Open " + sampleTrip.title);
  await card(monday, coffee);
});

test("a time zone that this browser doesn’t know isn’t called damage", async () => {
  await open();
  loadAs((text) => text.replaceAll("Asia/Tokyo", "Asia/Newtown"));
  await load();
  await heading("Update your browser");
  expect(document.body.textContent).not.toMatch(/damaged/);
});

test("a trip saved by a newer ItinIt asks for a reload", async () => {
  await open();
  loadAs((text) => text.replaceAll(/"schemaVersion":\d+/g, '"schemaVersion":99'));
  await load();
  await heading("ItinIt was updated");
  await button("Reload");
});

test("a crash stays in the part that broke", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await open();
  let breaks = true;
  vi.doMock("../../components/agenda/Agenda", () => ({
    default: () => {
      if (breaks) throw Error("A broken day");
      return <p>The days</p>;
    },
  }));
  await load();
  await screen.findByText("The itinerary couldn’t be shown");
  expect(screen.queryByText(/A broken day/)).toBeNull();
  await click("Activities");
  await heading(/Activities/);
  await click("Itinerary");
  breaks = false;
  await click("Try again");
  await screen.findByText("The days");
});

test("a panel or window that crashes can be closed", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const crash = () => {
    throw Error("A broken part");
  };
  await open();
  vi.doMock("../../components/planner/panels/PlacedPanel", () => ({ PlacedPanel: crash }));
  vi.doMock("../../components/planner/dialogs/OverlayDialog", () => ({ OverlayDialog: crash }));
  await load();
  await user.click(await card(monday, coffee));
  const panel = await screen.findByRole("dialog", { name: "Details" });
  within(panel).getByText("These details couldn’t be shown");
  await click("Close panel", panel);
  expect(screen.queryByText("These details couldn’t be shown")).toBeNull();
  await click("Edit trip");
  await click("Close dialog", await dialog("Something went wrong"));
  expect(screen.queryByText("This window couldn’t be shown")).toBeNull();
  await card(monday, coffee);
});

test("a trip that crashes the planner still leads to the others", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await open();
  await rpc(person.n, "save_trip", { ...copyTrip(sampleTrip), title: "Another trip" }, null);
  vi.doMock("../../components/planner/useTripView", async (original) => {
    const real = await original<typeof import("../../components/planner/useTripView")>();
    return {
      useTripView: (...args: Parameters<typeof real.useTripView>) => {
        if (args[0].title === sampleTrip.title) throw Error("A broken trip");
        return real.useTripView(...args);
      },
    };
  });
  await load();
  await heading("Something went wrong");
  await click("Open Another trip");
  await heading("Another trip");
  vi.doUnmock("../../components/planner/useTripView");
});
