import { expect, test, vi } from "vitest";
import { readOffline } from "../../lib/offline";
import { sampleTrip } from "../../lib/sampleTrip";
import { rpc } from "../cloudFixture";
import { createTrip } from "../saving";
import { copyTrip } from "../trips";
import { click, hear, intercept, load, open, person, reload, saved, screen, waitFor } from "./app";

const heading = (name: string) => screen.findByRole("heading", { level: 1, name });
const deleted = "“Kyoto in Spring” was deleted or is no longer shared with you";
const addLisbon = async () => {
  const lisbon = { ...copyTrip(sampleTrip), title: "Lisbon" };
  await createTrip(person.n, lisbon);
  return lisbon;
};

async function openWithoutServer() {
  await saved();
  intercept(() => Promise.reject(new TypeError("Failed to fetch")));
  await load();
}
const serverBack = () => {
  intercept();
  window.dispatchEvent(new Event("online"));
};

test("a trip deleted while nobody was connected is named on coming back, and its copy goes", async () => {
  await open();
  await openWithoutServer();
  await screen.findByText(/Read-only copy from/);
  intercept();
  await rpc(person.n, "delete_trip", person.id);
  serverBack();
  await heading("No trips yet");
  await screen.findByText(deleted + ".");
  expect(readOffline()).toBeNull();
});

test("the last trip deleted while it is open is named too", async () => {
  await open();
  await saved();
  await rpc(person.n, "delete_trip", person.id);
  await heading("No trips yet");
  await screen.findByText(deleted + ".");
});

test("opening ItinIt after the last trip was deleted says so, and opens another", async () => {
  await open();
  await saved();
  await addLisbon();
  intercept(() => Promise.reject(new TypeError("Failed to fetch")));
  await load();
  await screen.findByText(/Read-only copy from/);
  intercept();
  await rpc(person.n, "delete_trip", person.id);
  window.history.replaceState(null, "", "/");
  await load();
  await heading("Lisbon");
  await screen.findByText(deleted + ".");
});

test("another trip’s address says that it can’t be read offline, and opens once there is a connection", async () => {
  await open();
  const lisbon = await addLisbon();
  await hear();
  const ask = async () => {
    await openWithoutServer();
    await heading("You can’t open this trip offline");
  };
  window.history.replaceState(null, "", "/trips/" + lisbon.id);
  await ask();
  await click("Open Kyoto in Spring");
  await heading("Kyoto in Spring");
  expect(window.location.pathname).toBe("/trips/" + person.id);
  window.history.replaceState(null, "", "/trips/" + lisbon.id);
  await ask();
  serverBack();
  await heading("Lisbon");
});

test("a device that is full keeps no copy, rather than an older one", async () => {
  await open();
  await waitFor(() => expect(readOffline()?.cloudTrip.trip.title).toBe(person.trip!.title));
  const keep = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Full", "QuotaExceededError");
  });
  await reload();
  await waitFor(() => expect(readOffline()).toBeNull());
  keep.mockRestore();
});
