import { expect, test, vi } from "vitest";
import { sampleTrip } from "../../lib/sampleTrip";
import { agendaItems, newRow } from "../../lib/model";
import { addTravelers, changeOf } from "../../lib/planning";
import { row, rpc, session } from "../cloudFixture";
import { writeTrip } from "../person";
import {
  act,
  button,
  card,
  change,
  click,
  copyTrip,
  dialog,
  hear,
  intercept,
  noWindow,
  open,
  person,
  read,
  reload,
  says,
  screen,
  user,
  visitNotes,
  waitFor,
  within,
  write,
} from "./app";
import { createTrip, saveTrip } from "../saving";

const loads = "/rest/v1/rpc/itinit_load_trips";
const real = globalThis.fetch;

function listen(path: string) {
  const seen: { sent: string; got: string }[] = [];
  globalThis.fetch = async (input, init) => {
    const answer = await real(input, init);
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
  await createTrip(person.n, { ...copyTrip(sampleTrip), title: "Porto" });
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
  await createTrip(person.n, { ...copyTrip(sampleTrip), title: "Porto" });
  await hear();
  const seen = listen(loads);
  const trip = await read();
  await write({ ...trip, title: "Kyoto again" });
  await screen.findByRole("heading", { name: "Kyoto again" });
  seen.stop();
  const news = seen.flatMap(({ got }) =>
    (JSON.parse(got) as { change?: { details: { title: string } } }[]).flatMap(({ change }) => change ?? []),
  );
  expect(news.map(({ details }) => details.title)).toEqual(["Kyoto again"]);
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

const porto = async () => {
  const trip = { ...copyTrip(sampleTrip), title: "Porto" };
  await createTrip(person.n, trip);
  return (await row(person.n, trip.id)).trip;
};
const heading = (name: string) => screen.findByRole("heading", { level: 1, name });

test("opening the app loads one trip, and another when it is opened", async () => {
  await open();
  await porto();
  const seen = listen(loads);
  await reload();
  await hear();
  expect(
    seen
      .map(({ got }) => got)
      .join()
      .split("Morning coffee"),
  ).toHaveLength(2);
  await click(/My trips$/);
  await click(/^Porto/, await dialog("My trips"));
  await heading("Porto");
  await card("2027-04-05", "Morning coffee,");
  const asked = seen.length;
  await click(/My trips$/);
  await click(RegExp("^" + sampleTrip.title), await dialog("My trips"));
  await heading(sampleTrip.title);
  seen.stop();
  expect(seen).toHaveLength(asked);
});

test("a trip that can’t be loaded says so in My trips, and can be tried again", async () => {
  await open();
  await porto();
  await reload();
  await hear();
  await click(/My trips$/);
  intercept((path) => {
    if (!path.endsWith("load_trips")) return;
    intercept();
    return Promise.reject(new TypeError("Failed to fetch"));
  });
  await click(/^Porto/, await dialog("My trips"));
  await says(async () => within(await dialog("My trips")).queryByRole("alert"), "Couldn’t connect");
  await click(/^Porto/, await dialog("My trips"));
  await heading("Porto");
});

test("deleting the open trip opens one that wasn’t loaded yet", async () => {
  await open();
  await porto();
  await reload();
  await click("Edit trip");
  await click("Delete trip", await dialog("Edit trip"));
  await click("Delete permanently", await dialog("Delete trip?"));
  await heading("Porto");
  await card("2027-04-05", "Morning coffee,");
});

test("a friend’s change asks about that trip only", async () => {
  await open();
  const other = await porto();
  await reload();
  await hear();
  const seen = listen(loads);
  await write({ ...(await read()), title: "Kyoto again" });
  await heading("Kyoto again");
  await act(() => saveTrip(person.n, { ...other, title: "Porto again" }, 1));
  await click(/My trips$/);
  await button(/^Porto again/, await dialog("My trips"));
  seen.stop();
  expect(seen.map(({ got }) => (JSON.parse(got) as unknown[]).length)).toEqual([1, 1]);
  expect(seen.some(({ got }) => got.includes("Morning coffee"))).toBe(false);
});

test("a heart that couldn’t be saved keeps its message when a friend adds another", async () => {
  await open();
  const { activities } = await read();
  const museum = activities.find((a) => a.name === "Kyoto Railway Museum")!;
  await click("Activities");
  await hear();
  vi.spyOn(console, "error").mockImplementation(() => {});
  intercept((path) =>
    path.endsWith("set_activity_interest")
      ? Promise.resolve(Response.json({ message: "Full" }, { status: 500 }))
      : undefined,
  );
  const other = activities.find((a) => a.kind !== "stay" && !a.itineraryOnly && a.id !== museum.id)!;
  await click("Interested in " + other.name);
  const alert = () => within(screen.getByRole("main")).queryByRole("alert");
  await says(alert, /Something went wrong. Please try again./);
  intercept();
  await act(() => rpc(person.n, "set_activity_interest", person.id, museum.id, true));
  await waitFor(async () =>
    expect((await button("Interested in Kyoto Railway Museum")).getAttribute("aria-pressed")).toBe("true"),
  );
  await says(alert, /Something went wrong. Please try again./);
});

test("a friend’s heart brings only that activity’s hearts", async () => {
  await open();
  const { activities } = await read();
  const museum = activities.find((a) => a.name === "Kyoto Railway Museum")!;
  await click("Activities");
  await hear();
  const seen: string[] = [];
  intercept((path, ask) => {
    if (!path.endsWith("activity_interests")) return;
    return ask().then(async (answer) => {
      seen.push(await answer.clone().text());
      return answer;
    });
  });
  const others = activities.filter((a) => a.id !== museum.id).slice(0, 2);
  for (const { id } of others) await act(() => rpc(person.n, "set_activity_interest", person.id, id, true));
  await act(() => rpc(person.n, "set_activity_interest", person.id, museum.id, true));
  await waitFor(async () =>
    expect((await button("Interested in Kyoto Railway Museum")).getAttribute("aria-pressed")).toBe("true"),
  );
  for (const { name } of others)
    expect((await button("Interested in " + name)).getAttribute("aria-pressed")).toBe("true");
  expect(seen.length).toBeGreaterThan(0);
  expect(seen.some((got) => (JSON.parse(got) as unknown[]).length > 2)).toBe(false);
  expect(seen.flatMap((got) => JSON.parse(got) as unknown[])).toHaveLength(3);
});
