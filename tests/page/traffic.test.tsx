import { expect, test } from "vitest";
import { sampleTrip } from "../../lib/sampleTrip";
import { agendaItems, newRow } from "../../lib/model";
import { addTravelers, changeOf } from "../../lib/planning";
import { rpc, session } from "../cloudFixture";
import { writeTrip } from "../person";
import {
  act,
  button,
  card,
  change,
  copyTrip,
  hear,
  intercept,
  noWindow,
  open,
  person,
  read,
  says,
  screen,
  user,
  visitNotes,
  waitFor,
  within,
  write,
} from "./app";

const loads = "/rest/v1/rpc/itinit_load_trips";
const real = globalThis.fetch;

/** What the page asks for, and how much goes each way. */
function listen(path: string) {
  const seen: { sent: string; got: string }[] = [];
  globalThis.fetch = async (input, init) => {
    const answer = await real(input, init);
    // The tests ask the made-up cloud too, but never say what they know.
    const own = path === "/api/trips" || String(init?.body).includes("p_known");
    if (own && String(input instanceof Request ? input.url : input).endsWith(path))
      seen.push({ sent: String(init?.body), got: await answer.clone().text() });
    return answer;
  };
  return Object.assign(seen, { stop: () => (globalThis.fetch = real) });
}

async function note(text: string) {
  await user.click(await card("2027-04-05", "Morning coffee,"));
  await change("Notes", { [visitNotes]: text });
  await noWindow();
}
const coffee = async () =>
  agendaItems(await read()).find((item) => item.title === "Morning coffee" && item.kind === "visit")!;

test("coming back to the tab asks once, and gets no plans that are already there", async () => {
  await open();
  await rpc(person.n, "save_trip", { ...copyTrip(sampleTrip), title: "Porto" }, null);
  await hear();
  const seen = listen(loads);
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
  });
  await waitFor(() => expect(seen).toHaveLength(1));
  await hear();
  seen.stop();
  expect(seen).toHaveLength(1);
  expect(seen[0]!.got).not.toContain("Morning coffee");
});

test("a friend’s change brings only the trip they changed", async () => {
  await open();
  await rpc(person.n, "save_trip", { ...copyTrip(sampleTrip), title: "Porto" }, null);
  await hear();
  const seen = listen(loads);
  const trip = await read();
  await write({ ...trip, title: "Kyoto again" });
  await screen.findByRole("heading", { name: "Kyoto again" });
  seen.stop();
  const news = seen.flatMap(({ got }) =>
    (JSON.parse(got) as { news?: { title: string } }[]).flatMap((answer) => answer.news ?? []),
  );
  expect(news.map((trip) => trip.title)).toEqual(["Kyoto again"]);
  expect(seen.some(({ got }) => got.includes("Morning coffee"))).toBe(false);
});

test("a friend’s change to one activity brings only that activity", async () => {
  await open();
  const { trip, revision } = (await rpc(person.n, "load_trips")).find((c) => c.trip.id === person.id)!;
  const activities = trip.activities.map((a) =>
    a.name === "Bamboo grove walk" ? { ...a, name: "Bamboo at dawn", revision: a.revision + 1 } : a,
  );
  const seen = listen(loads);
  const edit = changeOf({ base: trip, next: { ...trip, activities } });
  await act(() => rpc(person.n, "save_change", trip.id, revision, edit));
  await card("2027-04-06", "Bamboo at dawn,");
  await card("2027-04-05", "Morning coffee,");
  seen.stop();
  expect(seen).toHaveLength(1);
  expect(seen[0]!.got).toContain("Bamboo at dawn");
  expect(seen[0]!.got).not.toContain("Morning coffee");
});

test("a note is sent alone, and with the whole edit when a friend added a traveler just before", async () => {
  await open();
  const seen = listen("/api/trips");
  await note("By the window");
  await waitFor(async () => expect((await coffee()).notes).toBe("By the window"));
  expect(seen).toHaveLength(1);
  expect(seen[0]!.sent.length).toBeLessThan(1500);

  const trip = await read();
  intercept((path, ask) => {
    if (path !== "/api/trips") return;
    intercept();
    return writeTrip(person, addTravelers(trip, [{ ...newRow(trip), name: "Robin" }])).then(ask);
  });
  await note("Upstairs");
  await waitFor(async () => expect((await coffee()).notes).toBe("Upstairs"));
  expect((await read()).travelers.map((t) => t.name)).toContain("Robin");
  expect(document.querySelector("dialog[open]")).toBeNull();
  seen.stop();
  expect(seen).toHaveLength(3);
});

const refuseOnce = (renew: () => Response) => {
  let refused = false;
  intercept((path) => {
    if (path === "/auth/v1/token") return Promise.resolve(renew());
    if (path !== "/api/trips" || refused) return;
    refused = true;
    return Promise.resolve(Response.json({ error: "Sign in again." }, { status: 401 }));
  });
};

test("a refused sign-in is renewed, and the change is saved", async () => {
  await open();
  refuseOnce(() => Response.json({ ...session(person.n), expires_in: 3600 }));
  await note("By the window");
  await waitFor(async () => expect((await coffee()).notes).toBe("By the window"));
});

test("a sign-in that has ended says so, and keeps the change until then", async () => {
  await open();
  refuseOnce(() => Response.json({ code: 400, error_code: "refresh_token_not_found" }, { status: 400 }));
  await note("By the window");
  const alert = () => within(screen.getByRole("main")).queryByRole("alert");
  await says(alert, "Your sign-in has ended. Reload the page to sign in again.");
  await button("Retry");
});

test("changes that come close together are loaded together", async () => {
  await open();
  await hear();
  const seen = listen(loads);
  let trip = await read();
  for (const title of ["One", "Two", "Three", "Four", "Five"]) {
    trip = { ...trip, title };
    await write(trip);
  }
  await screen.findByRole("heading", { name: "Five" });
  seen.stop();
  expect(seen.length).toBeLessThanOrEqual(2);
});
