import { expect, test } from "vitest";
import { sampleTrip } from "../../lib/sampleTrip";
import { email, row, rpc } from "../cloudFixture";
import {
  button,
  click,
  copyTrip,
  dialog,
  field,
  fill,
  focused,
  gone,
  load,
  open,
  person,
  read,
  says,
  screen,
  signIn,
  waitFor,
  within,
} from "./app";

const heading = (name: string | RegExp) => screen.findByRole("heading", { level: 1, name });
const share = () => dialog("Share trip");
/** A made-up friend of whoever is signed in. */
const friend = () => person.n + 500_000;

test("the owner gets a message to pass on, and sees who has joined", async () => {
  await open();
  const n = friend();
  await click("Share trip");
  await fill("Editor email address", email(n));
  await click("Invite");
  const invited = () => within(document.body).queryByRole("group", { name: email(n) });
  await says(invited, "Invited, not joined yet");
  await click("Copy message");
  await screen.findByText("Message copied.");
  const message = await navigator.clipboard.readText();
  for (const part of [sampleTrip.title, "Sign in with Google as " + email(n), location.origin])
    expect(message).toContain(part);
  await rpc(n, "load_trips");
  await says(invited, "Joined");
  expect(screen.queryByRole("button", { name: "Copy message" })).toBeNull();
  await rpc(person.n, "change_invite_link", person.id, "create");
  await load();
  await click("Share trip");
  await waitFor(async () => expect((await field("Invite link")).value).not.toBe(""));
  await click("Remove " + email(n));
  // With the link, they could come straight back.
  await screen.findByText(/Reset the invite link too/);
  expect(invited()).toBeNull();
  expect(await row(n, person.id)).toBeUndefined();
});

for (const [name, works] of [
  ["View link", (token: string) => rpc(0, "read_link", token)],
  ["Invite link", (token: string) => rpc(0, "invitation", token)],
] as const)
  test(`the ${name.toLowerCase()} lasts until it is reset or turned off`, async () => {
    await open();
    await click("Share trip");
    const section = async () => within(await share()).getByRole("region", { name });
    const act = async (action: string) => click(action, await section());
    const link = async () => (await field(name)).value;
    const token = (url: string) => url.split("/").at(-1)!;
    await waitFor(async () =>
      expect((await button("Create link", await section())).hasAttribute("disabled")).toBe(false),
    );
    await act("Create link");
    await button("Reset link…", await section());
    const first = await link();
    expect(first).toMatch(/^http.*\/(share|invite)\/[a-f0-9]{64}$/);
    await load();
    await click("Share trip");
    await waitFor(async () => expect(await link()).toBe(first));
    expect(await works(token(first))).toBeTruthy();
    await act("Reset link…");
    await act("Reset link");
    await screen.findByText("New link created.");
    const second = await link();
    expect(await works(token(first))).toBeNull();
    expect(await works(token(second))).toBeTruthy();
    await act("Turn off");
    await button("Create link", await section());
    expect(await works(token(second))).toBeNull();
  });

/** Open the invite link to a friend's trip. */
async function follow() {
  const owner = friend();
  const trip = copyTrip(sampleTrip);
  await rpc(owner, "save_trip", trip, null);
  const token = await rpc(owner, "change_invite_link", trip.id, "create");
  history.replaceState(null, "", "/invite/" + token);
  await load();
  await heading("Join " + sampleTrip.title);
  return { owner, trip, token };
}

test("the invite link joins only when asked, and opens the trip from then on", async () => {
  await signIn();
  const { trip, token } = await follow();
  await screen.findByText(email(person.n));
  expect(await rpc(person.n, "load_trips")).toEqual([]);
  await click("Join trip");
  await heading(sampleTrip.title);
  expect(location.pathname).toBe("/trips/" + trip.id);
  expect(await row(person.n, trip.id)).toMatchObject({ role: "editor" });
  history.replaceState(null, "", "/invite/" + token);
  await load();
  await heading(sampleTrip.title);
  expect(location.pathname).toBe("/trips/" + trip.id);
});

test("an invite link that stops working while it is open says so, and offers a way on", async () => {
  await signIn();
  const { owner, trip } = await follow();
  await rpc(owner, "change_invite_link", trip.id, "off");
  await click("Join trip");
  await says(() => screen.queryByRole("alert"), "no longer works");
  await load();
  await heading("This invite link no longer works");
  await click("Open my trips");
  await heading("No trips yet");
  expect(location.pathname).toBe("/");
});

test("deleting a trip first names everyone who loses access", async () => {
  await open();
  const n = friend();
  for (const address of [email(n), "late@example.test"])
    await rpc(person.n, "invite_editor", person.id, address);
  await rpc(n, "load_trips");
  await rpc(person.n, "enable_link", person.id);
  await click("Edit trip");
  await click("Delete trip");
  const ask = await dialog("Delete trip?");
  await waitFor(() => expect(within(ask).getAllByRole("listitem")).toHaveLength(3));
  for (const who of [email(n), "late@example.test (invited)", "Anyone with the view link"])
    expect(ask.textContent).toContain(who);
  await focused(await button("Cancel", ask));
  await click("Delete permanently", ask);
  await heading("No trips yet");
  for (const who of [person.n, n]) expect(await row(who, person.id)).toBeUndefined();
});

test("an editor can leave but not delete, and the plans stay", async () => {
  await signIn();
  const { owner, trip } = await follow();
  await click("Join trip");
  await heading(sampleTrip.title);
  person.id = trip.id;
  person.trip = trip;
  const before = await read();
  await click("Edit trip");
  expect(screen.queryByRole("button", { name: "Delete trip" })).toBeNull();
  await click("Leave trip");
  await click("Leave trip", await dialog("Leave trip?"));
  await heading("No trips yet");
  const after = await row(owner, trip.id);
  expect(after.trip.travelers).toHaveLength(before.travelers.length);
  await gone(() => screen.queryByRole("heading", { name: sampleTrip.title }));
});
