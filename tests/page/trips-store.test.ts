import { expect, test } from "vitest";
import { createTrip } from "../saving";
import { lisbon } from "../trips";
import { createTripsStore } from "../../components/trips/store/tripsStore";
import { cleanup, intercept, open, person, read, waitFor, write } from "./app";

function holdAnswers() {
  const held: (() => void)[] = [];
  intercept((path, ask) =>
    path.endsWith("/itinit_load_trips")
      ? ask().then((answer) => new Promise((resolve) => held.push(() => resolve(answer))))
      : undefined,
  );
  return held;
}

const titleIn = (store: ReturnType<typeof createTripsStore>) => store.actions.latest(person.id)?.title;
const settled = () => new Promise((resolve) => setTimeout(resolve, 100));

test("a slow answer never puts an older trip back, whichever comes first", async () => {
  await open();
  cleanup();
  for (const order of [
    [0, 1],
    [1, 0],
  ]) {
    const held = holdAnswers();
    const store = createTripsStore();
    const stop = store.connect();
    await waitFor(() => expect(held).toHaveLength(1));
    store.retry();
    await waitFor(() => expect(held).toHaveLength(2));

    held[order[0]!]!();
    await waitFor(() => expect(titleIn(store)).toBe(person.trip!.title));
    const [row] = store.read().trips!;
    const edited = { ...row!, revision: row!.revision + 1, trip: { ...row!.trip, title: "Just changed" } };
    store.actions.setTrips([edited as typeof row & object]);
    held[order[1]!]!();
    await settled();
    expect(titleIn(store)).toBe("Just changed");
    stop();
  }
});

test("a try that fails late doesn't take away the trips that another one loaded", async () => {
  await open();
  cleanup();
  const answers: ((ok: boolean) => void)[] = [];
  intercept((path, ask) =>
    path.endsWith("/itinit_load_trips")
      ? new Promise<boolean>((resolve) => answers.push(resolve)).then((ok) =>
          ok ? ask() : Response.json({ message: "No" }, { status: 500 }),
        )
      : undefined,
  );
  const store = createTripsStore();
  const stop = store.connect();
  await waitFor(() => expect(answers).toHaveLength(1));
  store.retry();
  await waitFor(() => expect(answers).toHaveLength(2));
  answers[1]!(true);
  await waitFor(() => expect(titleIn(store)).toBe(person.trip!.title));
  answers[0]!(false);
  await settled();
  expect(store.read()).toMatchObject({ offline: null, error: "" });
  stop();
});

test("a list that raced a save is asked for again", async () => {
  await open();
  cleanup();
  const store = createTripsStore();
  const stop = store.connect();
  await waitFor(() => expect(titleIn(store)).toBe(person.trip!.title));
  await write({ ...(await read()), title: "From a friend" });
  const held = holdAnswers();
  void store.actions.refresh();
  await waitFor(() => expect(held).toHaveLength(1));
  store.actions.wrote();
  held[0]!();
  await settled();
  expect(store.read().incoming).toBeUndefined();
  await waitFor(() => expect(held).toHaveLength(2), { timeout: 3000 });
  held[1]!();
  await waitFor(() => expect(store.read().incoming?.[0]?.trip.title).toBe("From a friend"));
  stop();
});

test("a saved trip keeps its place in the list", async () => {
  await open();
  const other = lisbon("Lisbon");
  await createTrip(person.n, other);
  cleanup();
  const store = createTripsStore();
  const stop = store.connect();
  await waitFor(() => expect(store.read().trips).toHaveLength(2));
  const order = store.read().trips!.map((row) => row.trip.id);
  for (const id of order) {
    await store.actions.openTrip(id);
    store.actions.wrote({ ...store.actions.openedTrip(id)!, revision: 9 });
    expect(store.read().trips!.map((row) => row.trip.id)).toEqual(order);
    expect(store.actions.openedTrip(id)!.revision).toBe(9);
  }
  expect(order).toContain(other.id);
  stop();
});

test("a change of whose clock the trip follows arrives without a new version of the trip", async () => {
  await open();
  cleanup();
  const store = createTripsStore();
  const stop = store.connect();
  await waitFor(() => expect(titleIn(store)).toBe(person.trip!.title));
  const [row] = store.read().trips!;
  const clockTraveler = row!.trip.id as string as NonNullable<(typeof row & object)["clockTraveler"]>;
  store.actions.apply([{ ...row!, clockTraveler } as typeof row & object]);
  expect(store.read().trips![0]!.clockTraveler).toBe(clockTraveler);
  const before = store.read().trips![0];
  store.actions.apply([structuredClone(before!)]);
  expect(store.read().trips![0]).toBe(before);
  stop();
});
