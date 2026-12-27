import { expect, test, vi } from "vitest";
import { sampleTrip } from "../../lib/sampleTrip";
import { email, invite, row, rpc, uid } from "../cloudFixture";
import {
  act,
  card,
  button,
  change,
  click,
  closed,
  copyTrip,
  dialog,
  done,
  field,
  fill,
  gone,
  hear,
  intercept,
  load,
  noWindow,
  open,
  moreDetails,
  openLine,
  person,
  reload,
  saved,
  says,
  screen,
  select,
  signIn,
  user,
  waitFor,
  within,
} from "./app";

const heading = (name: string) => screen.findByRole("heading", { level: 1, name });
const alert = async () => within(await dialog()).queryByRole("alert");
const address = () => location.pathname;
const settings = () => rpc(person.n, "account_settings");
const comeBack = () => act(async () => void window.dispatchEvent(new Event("focus")));
const kept = () => Object.keys(localStorage).filter((key) => key.startsWith("itinit."));
const failNext = (method: string) =>
  intercept((path) => {
    if (!path.endsWith("/itinit_" + method)) return;
    intercept();
    return Promise.resolve(Response.json({ code: "XX000", message: "too many slots" }, { status: 500 }));
  });

test("a visitor sees only the sign-in page, and a new account creates its first trip", async () => {
  await load();
  await button("Continue with Google");
  expect(document.body.textContent).not.toContain("Kyoto");
  await signIn();
  await load();
  await heading("No trips yet");
  await screen.findByText(email(person.n));
  await click("Create trip");
  await fill("Trip name", "Lisbon weekend");
  await user.type(await field("Destination"), "Lisbon");
  await fill("Start date", "2027-05-01");
  await fill("End date", "2027-05-03");
  await click("Next");
  await waitFor(async () => expect((await field("Main time zone")).value).toBe("Europe/Lisbon"));
  await click("Create trip", await dialog("Create a trip"));
  await heading("Lisbon weekend");
  const [created] = await rpc(person.n, "load_trips");
  expect(address()).toBe("/trips/" + created!.trip.id);
  await load();
  await heading("Lisbon weekend");
});

test("beta offers a separate sample trip each time", async () => {
  vi.stubEnv("SAMPLE_TRIP", "1");
  await signIn();
  await load();
  for (const how of ["Create trip", /My trips$/]) {
    await click(how);
    if (how !== "Create trip") await click("Create trip");
    await click("Use sample trip");
    await closed();
    await card(sampleTrip.startDate, "Morning coffee");
  }
  const made = await rpc(person.n, "load_trips");
  expect(made).toHaveLength(2);
  for (const { trip, access } of made) {
    expect(trip.travelers).toHaveLength(2);
    expect(access.selfId).toBe(trip.travelers[0]!.id);
    expect(trip.splits[0]!.paths.map((path) => path.travelerIds)).toEqual(trip.travelers.map((t) => [t.id]));
  }
  await click("Edit trip");
  expect(screen.queryByRole("button", { name: "Use sample trip" })).toBeNull();
  vi.unstubAllEnvs();
});

test("trips that don't load say so, and can be tried again", async () => {
  await open();
  localStorage.removeItem("itinit.offline.v1");
  failNext("load_trips");
  await load();
  await heading("Your trips didn’t load");
  await click("Try again");
  await heading(sampleTrip.title);
});

test("a trip that isn't shared with you says so, and opens as soon as it is", async () => {
  await open();
  const owner = person.n + 500_000;
  const trip = { ...copyTrip(sampleTrip), title: "Olive’s trip" };
  await rpc(owner, "save_trip", trip, null);
  const visit = async () => {
    history.replaceState(null, "", `/trips/${trip.id}/stays`);
    await load();
    await heading("You can’t open this trip");
  };
  await visit();
  await screen.findByText(email(person.n));
  expect(document.body.textContent).not.toContain("Olive");
  await click("Open my trips");
  await heading(sampleTrip.title);
  expect(address()).toBe("/trips/" + person.id);
  await visit();
  await invite(owner, trip.id, person.n);
  await comeBack();
  await heading("Olive’s trip");
  expect(address()).toBe(`/trips/${trip.id}/stays`);
});

test("an invitation shows up by itself, on the empty page and while planning", async () => {
  await signIn();
  await load();
  await heading("No trips yet");
  const owner = person.n + 500_000;
  const joined = async (title: string) => {
    const trip = { ...copyTrip(sampleTrip), title };
    await rpc(owner, "save_trip", trip, null);
    await invite(owner, trip.id, person.n);
    await comeBack();
  };
  await joined("Porto");
  await click("Open Porto");
  await heading("Porto");
  await joined("Seville");
  await screen.findByText("“Seville” is now in My trips");
  await heading("Porto");
});

test("a changed name keeps its draft through a failure, and never replaces a newer one unasked", async () => {
  await open();
  const before = await row(person.n, person.id);
  await click("Profile");
  expect((await field("First name")).value).toBe("Alex");
  expect((await field("Last name (optional)")).value).toBe("Morgan");
  const preferred = /^Preferred display name/;
  await fill("First name", "   ");
  expect((await button("Save changes")).hasAttribute("disabled")).toBe(true);
  await fill("First name", "Noa");
  await fill("Last name (optional)", "");
  await fill(preferred, "Nori");
  failNext("save_name");
  await click("Save changes");
  await says(alert, /^Something went wrong. Please try again.$/);
  await rpc(person.n, "save_name", "Newer", "Morgan", "Sam", 0);
  await click("Save changes");
  await says(alert, "Newer Morgan (shown as Sam)");
  expect((await field(preferred)).value).toBe("Nori");
  await click("Save changes");
  await closed();
  await reload();
  await click("Profile");
  expect((await field("First name")).value).toBe("Noa");
  expect((await field("Last name (optional)")).value).toBe("");
  expect((await field(preferred)).value).toBe("Nori");
  expect((await row(person.n, person.id)).trip).toEqual(before.trip);
});

test("somebody without trips can change their profile", async () => {
  await signIn();
  await load();
  await click("Profile");
  await fill(/^Preferred display name/, "Sam");
  await click("Save changes");
  await closed();
  expect((await rpc(person.n, "account_name")).name).toBe("Sam");
});

test("the home airport starts new flights, but never replaces something typed", async () => {
  await open();
  const airport = /^Home airport/;
  await click("Profile");
  await fill(airport, "yv");
  await click("Save changes");
  await says(alert, "three-letter airport code");
  await fill(airport, "yvr");
  await click("Save changes");
  await closed();
  await reload();
  await click("Add transport");
  await moreDetails();
  await openLine("Kind of transport");
  await select("Mode", "Flight");
  expect((await field("From airport")).value).toBe("YVR");
  await select("Mode", "Train");
  await done();
  await noWindow();
  await button("Add from and to");
  await change("From and to", { From: "Kyoto" });
  await noWindow();
  await openLine("Kind of transport");
  await select("Mode", "Flight");
  expect((await field("From airport")).value).toBe("Kyoto");
});

test("the look is saved with the account, and the last of several quick choices is kept", async () => {
  await open();
  await click("Profile");
  await select("Theme", "Rosewood");
  for (const mode of ["Dark", "Light", "Dark", "Light", "Dark"]) await click(mode);
  await waitFor(async () => expect(await settings()).toMatchObject({ design: "rosewood", dark: true }));
  await hear();
  expect(await settings()).toMatchObject({ design: "rosewood", dark: true });
  for (const key of kept()) localStorage.removeItem(key);
  await load();
  await heading(sampleTrip.title);
  await waitFor(() =>
    expect(document.documentElement.dataset).toMatchObject({ design: "rosewood", theme: "dark" }),
  );
});

test("deleting an account passes shared trips on, and starts over if somebody left meanwhile", async () => {
  await open();
  await rpc(person.n, "save_trip", { ...copyTrip(sampleTrip), title: "Only mine" }, null);
  const [first, second] = [person.n + 600_000, person.n + 700_000];
  for (const n of [first, second]) {
    await invite(person.n, person.id, n);
    await rpc(n, "load_trips");
  }
  await reload();
  await saved();
  await click("Profile");
  await click("Delete account");
  const ask = () => dialog("Delete account?");
  expect(
    within(await ask())
      .getAllByRole("listitem")
      .map((li) => li.textContent),
  ).toEqual(["Only mine"]);
  const heir = "New owner of " + sampleTrip.title;
  await select(heir, uid(second), await ask());
  // Signals would say so by themselves, so leave at the last moment.
  await rpc(second, "leave_trip", person.id);
  await click("Delete permanently");
  await says(alert, "joined or left");
  await waitFor(async () => expect((await field(heir)).value).toBe(uid(first)));
  await click("Delete permanently");
  await gone(() => (kept().length ? document.body : null));
  await load();
  await button("Continue with Google");
  expect(await row(first, person.id)).toMatchObject({ role: "owner", trip: { title: sampleTrip.title } });
});

test("signing out in another tab keeps a trip that is still loading from coming back", async () => {
  await open();
  await saved();
  const path = "/rest/v1/rpc/itinit_load_trips";
  let asked = () => {};
  const waiting = new Promise<void>((resolve) => (asked = resolve));
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  intercept((to, ask) => {
    if (to !== path) return;
    asked();
    return held.then(ask);
  });
  await load();
  await waiting;
  const { browserClient } = await import("../../lib/cloud/client");
  await act(() => browserClient().auth.signOut({ scope: "local" }));
  localStorage.removeItem("itinit.offline.v1");
  release();
  await hear();
  await button("Continue with Google");
  expect(document.body.textContent).not.toContain(sampleTrip.title);
  expect(localStorage.getItem("itinit.offline.v1")).toBeNull();
});

test("signing out returns to the sign-in page, and leaves no plans or address behind", async () => {
  await open();
  await saved();
  await click("Profile");
  await click("Sign out");
  await waitFor(() => expect(localStorage.getItem("sb-127-auth-token")).toBeNull());
  await button("Continue with Google");
  expect(localStorage.getItem("itinit.offline.v1")).toBeNull();
});
