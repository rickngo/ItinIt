import { expect, test } from "vitest";
import { type Trip, makeRange } from "../../lib/model";
import { addTravelers, planSeparately } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { email, invite, row as stored, rpc, uid } from "../cloudFixture";
import { writeTrip } from "../person";
import {
  button,
  click,
  closed,
  copyTrip,
  dialog,
  failNextSave,
  field,
  fill,
  focused,
  gone,
  intercept,
  load,
  open,
  person,
  read,
  saved,
  says,
  screen,
  select,
  signIn,
  tick,
  user,
  viewAs,
  visitLink,
  waitFor,
  within,
} from "./app";
import { idFor, me, traveler } from "../ids";
import { createTrip, changeTraveler } from "../saving";

let owner: number;

async function invited(
  names = ["Alexis", "Alex", "Amy"],
  change = (trip: Trip) => trip,
  before = async () => {},
) {
  await signIn();
  owner = person.n + 500_000;
  const trip = copyTrip(sampleTrip);
  person.id = trip.id;
  person.trip = change(
    addTravelers(trip, [traveler(trip, "Kai", me), ...names.map((name) => traveler(trip, name))]),
  );
  await rpc(owner, "save_name", "Kai", "", "", 0);
  await createTrip(owner, person.trip);
  await before();
  await invite(owner, trip.id, person.n);
}
const arrive = async () => {
  await load();
  await screen.findByRole("heading", { name: person.trip!.title });
};
const mine = () => stored(person.n, person.id);
const self = async () => (await mine()).access.selfId;
const joining = () => screen.queryByRole("dialog", { name: "Which traveler are you?" });
const viewing = (name: string) =>
  waitFor(() => screen.getByRole("button", { name: `Viewing itinerary: ${name}` }));
const manage = () => click("Manage travelers");
const group = (name: string) => screen.findByRole("group", { name });
const alert = async () => within(await dialog()).queryByRole("alert");

test("joining suggests your own name and offers only free travelers, and Decide later is remembered", async () => {
  await invited();
  const before = await mine();
  await arrive();
  const ask = await dialog("Which traveler are you?");
  const choices = [...ask.querySelectorAll(".traveler-choices button")].map((b) => b.textContent);
  expect(choices[0]).toMatch(/^Alex\s*Suggested/);
  expect(choices.join()).not.toContain("Kai");
  await click("Decide later");
  await gone(joining);
  await saved();
  await arrive();
  await viewAs("Alexis");
  expect(joining()).toBeNull();
  expect(await self()).toBeNull();
  await manage();
  await click("This is me", await group("Alex"));
  await viewing("Alex");
  expect(await self()).toBe(idFor("Alex"));
  expect((await mine()).trip).toEqual(before.trip);
});

test("switching to another traveler asks first, moves no plan and can be undone by unlinking", async () => {
  await invited();
  await stored(person.n, person.id);
  await changeTraveler(person.n, person.id, 1, "claim", idFor("Alex"));
  const before = await mine();
  await arrive();
  await viewAs("Amy");
  await manage();
  expect(within(await group("Kai")).queryByRole("button", { name: "Unlink account" })).toBeNull();
  expect(within(await group("Alex")).queryByRole("button", { name: "Delete traveler" })).toBeNull();
  await click("Switch to Alexis", await group("Alexis"));
  await click("Cancel");
  expect(await self()).toBe(idFor("Alex"));
  await click("Switch to Alexis", await group("Alexis"));
  await click("Switch to Alexis");
  await viewing("Alex M.");
  expect((await button("Undo")).hasAttribute("disabled")).toBe(true);
  expect((await mine()).trip).toEqual(before.trip);
  expect(await self()).toBe(idFor("Alexis"));
  await manage();
  await click("Unlink account", await group("Alexis"));
  await click("Unlink account", await dialog("Unlink account?"));
  await closed();
  expect(await self()).toBeNull();
});

test("a switch that a friend beat you to keeps your link and shows theirs", async () => {
  await invited();
  await stored(person.n, person.id);
  await changeTraveler(person.n, person.id, 1, "claim", idFor("Alex"));
  await arrive();
  await manage();
  await click("Switch to Alexis", await group("Alexis"));
  const friend = person.n + 600_000;
  await invite(owner, person.id, friend);
  await stored(friend, person.id);
  await changeTraveler(friend, person.id, 2, "claim", idFor("Alexis"));
  await click("Switch to Alexis");
  await says(alert, "changed");
  await says(() => group("Alexis"), "Account linked");
  await says(() => group("Alex"), "Your account");
  expect(await self()).toBe(idFor("Alex"));
});

test("a new traveler joins once, and keeps their name through a failed save", async () => {
  await invited();
  await arrive();
  await click("I’m a new traveler");
  await fill("Your name", "River");
  failNextSave("Save failed");
  await click("Join trip");
  await click("Confirm attendance");
  await says(alert, "Save failed");
  expect((await field("Your name")).value).toBe("River");
  await click("Join trip");
  await click("Confirm attendance");
  await viewing("River");
  await arrive();
  await viewing("River");
  const { trip, access } = await mine();
  expect(trip.travelers.filter((t) => t.name === "River").map((t) => t.id)).toEqual([access.selfId]);
});

test("a name that has an account can't join as somebody new", async () => {
  await invited();
  const friend = person.n + 600_000;
  await invite(owner, person.id, friend);
  await stored(friend, person.id);
  await changeTraveler(friend, person.id, 1, "claim", idFor("Alexis"));
  await arrive();
  await click("I’m a new traveler");
  await fill("Your name", "Alexis");
  await says(alert, "linked");
  expect((await button("Join trip")).hasAttribute("disabled")).toBe(true);
});

test("a choice that fails to save can be tried again, and isn't asked twice", async () => {
  await invited();
  failNextSave("Save failed");
  await arrive();
  await dialog("Which traveler are you?");
  await user.keyboard("{Escape}");
  await gone(joining);
  await arrive();
  await click("Retry saving choice");
  await gone(() => screen.queryByRole("button", { name: "Retry saving choice" }));
  expect(joining()).toBeNull();
  expect((await mine()).access).toMatchObject({ prompt: false, selfId: null });
});

test("without free travelers you join at once, and can choose to only help", async () => {
  await invited([]);
  await arrive();
  const joined = () => document.querySelector(".joined-trip");
  await says(joined, "Alex");
  expect(joining()).toBeNull();
  const before = await mine();
  expect(before.trip.travelers).toHaveLength(2);
  await click("I’m just helping plan");
  await click("Cancel");
  expect((await mine()).access).toEqual(before.access);
  await click("I’m just helping plan");
  await click("Help plan only");
  await closed();
  await arrive();
  await saved();
  expect(joined()).toBeNull();
  expect(joining()).toBeNull();
  const after = await mine();
  expect(after.trip).toEqual(before.trip);
  expect(after).toMatchObject({ role: "editor", access: { selfId: null, prompt: false } });
  await manage();
  expect(screen.queryByRole("button", { name: "Link an account" })).toBeNull();
  await button("This is me", await group("Alex"));
});

const planApart = (trip: Trip) =>
  planSeparately(trip, {
    time: makeRange(trip.startDate, "10:00", "14:00", trip.timeZone),
    forId: me,
    joining: [me],
    guests: [],
    action: "fresh",
    choices: {},
    keepBookings: true,
  });
const company = () => dialog("Who are you going with?");
const goingWith = async () => {
  const { trip, access } = await mine();
  const path = trip.separatePlans[0]!.paths.find((p) => p.travelerIds.includes(access.selfId!))!;
  return path.travelerIds.filter((id) => id !== access.selfId);
};

test("somebody added at once is asked who they go with, and a failed save keeps the choice", async () => {
  await invited(["Amy"], planApart, async () => {
    const amy = person.n + 600_000;
    await invite(owner, person.id, amy);
    await stored(amy, person.id);
    await changeTraveler(amy, person.id, 1, "claim", idFor("Amy"));
  });
  await arrive();
  await company();
  expect(document.querySelector(".joined-trip")).toBeNull();
  await click("I’m just helping plan");
  await click("Cancel");
  await company();
  await tick(/^Kai/);
  let writes = 0;
  intercept((path) => {
    if (path !== "/api/trips" || ++writes < 2) return;
    intercept();
    return Promise.resolve(Response.json({ error: "Not saved" }, { status: 500 }));
  });
  await click("Done");
  await says(alert, "Not saved");
  expect(((await field(/^Kai/)) as HTMLInputElement).checked).toBe(true);
  await click("Done");
  await closed();
  expect(await goingWith()).toEqual([me]);
  await arrive();
  await saved();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.querySelector(".joined-trip")).toBeNull();
});

test("a new traveler is asked who they go with, and closing keeps the original plan", async () => {
  await invited(["Amy"], planApart);
  await arrive();
  await click("I’m a new traveler");
  await fill("Your name", "River");
  await click("Join trip");
  await click("Confirm attendance");
  await company();
  await user.keyboard("{Escape}");
  await closed();
  expect(await goingWith()).toEqual([idFor("Amy")]);
});

test("the owner reviews both sides of a corrected link, and a stale review changes nothing", async () => {
  await open(
    addTravelers(sampleTrip, [
      traveler(sampleTrip, "Kai", me),
      ...["Alexis", "Alex", "Amy"].map((name) => traveler(sampleTrip, name)),
    ]),
  );
  const [first, second] = [person.n + 500_000, person.n + 600_000];
  for (const n of [first, second]) {
    await invite(person.n, person.id, n);
    await stored(n, person.id);
  }
  const revision = async () => (await mine()).revision;
  await changeTraveler(first, person.id, await revision(), "claim", idFor("Alex"));
  await changeTraveler(second, person.id, await revision(), "claim", idFor("Alexis"));
  const linked = async (n: number) => (await stored(n, person.id)).access.selfId;
  const before = await read();
  await manage();
  await click("Link an account");
  await select("Traveler", "Alexis");
  await select("Trip member", uid(first));
  for (const text of [email(first), email(second), "Alexis", "Alex"])
    await says(() => document.querySelector(".link-review"), text);
  intercept((path) => {
    if (path !== "/api/trips") return;
    intercept();
    return Promise.resolve(Response.json({ error: "Not saved" }, { status: 500 }));
  });
  await click("Confirm changes");
  await says(alert, "Not saved");
  await focused(await button("Confirm changes"));
  expect([await linked(first), await linked(second)]).toEqual([idFor("Alex"), idFor("Alexis")]);
  await click("Confirm changes");
  await closed();
  expect([await linked(first), await linked(second)]).toEqual([idFor("Alexis"), null]);
  expect(await read()).toEqual(before);
  expect((await button("Undo")).hasAttribute("disabled")).toBe(true);

  await manage();
  await click("Link an account");
  await select("Traveler", "Amy");
  await select("Trip member", uid(second));
  await changeTraveler(first, person.id, await revision(), "unlink", idFor("Alexis"));
  await click("Link account");
  await says(alert, "changed");
  expect([await linked(first), await linked(second)]).toEqual([null, null]);
});

test("the owner can unlink somebody, who stays an editor", async () => {
  await open(addTravelers(sampleTrip, [traveler(sampleTrip, "Kai", me), traveler(sampleTrip, "Sam")]));
  const friend = person.n + 500_000;
  await invite(person.n, person.id, friend);
  await stored(friend, person.id);
  await changeTraveler(friend, person.id, (await mine()).revision, "claim", idFor("Sam"));
  await waitFor(() => screen.getByRole("button", { name: /^Viewing/ }));
  await load();
  await manage();
  const row = await waitFor(() => {
    const found = [...document.querySelectorAll<HTMLElement>(".traveler-row")].find((r) =>
      r.textContent!.includes("Account linked"),
    );
    if (!found) throw Error("Nobody else has an account");
    return found;
  });
  await click("Unlink account", row);
  await click("Unlink account", await dialog("Unlink account?"));
  await closed();
  expect(await stored(friend, person.id)).toMatchObject({ role: "editor", access: { selfId: null } });
});

test("deleting a traveler names their bookings, and a stale review starts over", async () => {
  const people = ["Amy", "Rin"].map((name) => traveler(sampleTrip, name));
  const trip = structuredClone(addTravelers(sampleTrip, [traveler(sampleTrip, "Kai", me), ...people]));
  trip.stays[0]!.travelerIds = [idFor("Amy")];
  trip.stays[0]!.bookings[0]!.reference = "HOTEL";
  await open(trip);
  const review = async () => {
    await manage();
    await click("Delete traveler", await group("Amy"));
    await says(() => dialog(), "HOTEL");
    expect((await button("Delete permanently")).hasAttribute("disabled")).toBe(true);
    await tick("Delete despite confirmed bookings");
  };
  await review();
  const renamed = { ...(await read()), title: "Kyoto again" };
  intercept((path, ask) => {
    if (path !== "/api/trips") return;
    intercept();
    return writeTrip(person, renamed).then(ask);
  });
  await click("Delete permanently");
  await says(alert, "changed");
  expect((await read()).travelers).toHaveLength(3);
  await click("Delete traveler", await group("Amy"));
  await tick("Delete despite confirmed bookings");
  await click("Delete permanently");
  await closed();
  await gone(() => screen.queryByRole("button", { name: "Viewing itinerary: Amy" }));
  expect((await read()).travelers.map((t) => t.name)).not.toContain("Amy");
  expect((await button("Undo")).hasAttribute("disabled")).toBe(true);
});

test("a view link calls separate groups A and B, and shows each its own day", async () => {
  await open(
    planSeparately(addTravelers(sampleTrip, [traveler(sampleTrip, "Kai", me), traveler(sampleTrip, "Amy")]), {
      time: makeRange(sampleTrip.startDate, "10:00", "14:00", sampleTrip.timeZone),
      joining: [idFor("Amy")],
      forId: idFor("Amy"),
      guests: [],
      choices: {},
      action: "fresh",
      keepBookings: true,
    }),
  );
  await visitLink((await rpc(person.n, "change_view_link", person.id, "create"))!);
  const temple = () => screen.queryAllByText("Kiyomizu-dera").length;
  await click(/^Separate plans for Group A/);
  await click("Group B");
  await waitFor(() => expect(temple()).toBe(0));
  expect(screen.getAllByText("Morning coffee")).toHaveLength(1);
  await click("Group A");
  await waitFor(() => expect(temple()).toBe(1));
  expect(document.body.textContent).not.toMatch(/Kai|Amy/);
  expect(screen.queryByRole("button", { name: "Manage travelers" })).toBeNull();
});

test("a choice without a connection says so at once, without waiting for the trip to load again", async () => {
  await invited();
  await stored(person.n, person.id);
  await arrive();
  await manage();
  intercept((path) => {
    if (path === "/api/trips") return Promise.reject(new TypeError("Failed to fetch"));
    if (path.endsWith("/itinit_load_trips")) return new Promise(() => {});
  });
  await click("This is me", await group("Alex"));
  await says(alert, "Check your connection");
  intercept();
});
