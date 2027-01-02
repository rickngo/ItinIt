import { expect, test } from "vitest";
import { createCloudTrip, isOpened, loadTripList, type TripList } from "../../lib/cloud";
import { changedTrip, withLatest } from "../../lib/cloud/trips";
import { newRow } from "../../lib/model";
import { saveMode } from "../../lib/planning";
import { row, rpc } from "../cloudFixture";
import { createFor, outside, writeTrip } from "../person";
import { saveTrip } from "../saving";
import { lisbon } from "../trips";
import { intercept, person, signIn } from "./app";

async function start() {
  await signIn();
  await createFor(person, lisbon("Together"));
  const known = await row(person.n, person.id);
  const ferry = { ...newRow(known.trip), name: "Night boat", type: "Ferry" as const };
  await writeTrip(person, saveMode(known.trip, ferry));
  return known;
}

test("a trip opened while the list was loading is brought up to date", async () => {
  const known = await start();
  const lists: TripList[] = [{ trips: [], closed: [] }];
  const opened = { trips: [known], closed: [] };
  const other = lisbon("Another");
  await createFor(person, other);
  const { trips } = await loadTripList(() => lists.shift() ?? opened, { open: [other.id] });
  const found = trips.filter(isOpened).find((c) => c.trip.id === known.trip.id);
  expect(found?.trip.modes.map((mode) => mode.name)).toEqual(["Night boat"]);
});

test("news that starts from another version loads the whole trip", async () => {
  const known = await start();
  const id = known.trip.id;
  const [answer] = (await rpc(person.n, "load_trips", { [id]: known.revision }, [], [id])) as unknown[];
  const news = changedTrip.parse(answer);
  expect(await withLatest({ ...known, revision: known.revision - 1 }, news)).toMatchObject({
    trip: { modes: [{ name: "Night boat" }] },
  });
});

test("creating a trip again after its answer got lost takes the new name and keeps a friend’s change", async () => {
  await signIn();
  const trip = outside(person, lisbon("Lisbon"));
  await createCloudTrip({ trip });
  const renamed = { ...trip, title: "Lisbon in spring" };
  const friend = async () => {
    const { trip: latest, revision } = await row(person.n, trip.id);
    const ferry = { ...newRow(latest), name: "Night boat", type: "Ferry" as const };
    await saveTrip(person.n, saveMode(latest, ferry), revision);
  };
  let sent = 0;
  intercept((path, ask) => (path === "/api/trips" && ++sent === 2 ? friend().then(ask) : undefined));
  const made = await createCloudTrip({ trip: renamed });
  intercept();
  expect(made.trip).toMatchObject({ title: "Lisbon in spring", modes: [{ name: "Night boat" }] });
  expect(await row(person.n, trip.id)).toMatchObject({ trip: { title: "Lisbon in spring" } });
});
