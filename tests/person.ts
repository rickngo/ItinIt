import { collections, decodeTrip, type Trip } from "../lib/model";
import { row, rpc, uid } from "./cloudFixture";
import { copyTrip } from "./trips";

/** The traveler that stands for the signed-in person in a fictional trip. */
export const me = "local-traveler";

/** Somebody made up for one test, and the trip they opened. Inside the test the trip keeps its own IDs. */
export type Person = { n: number; id: string; trip?: Trip };

const self = (n: number) => "member-" + uid(n);

/** The trip as the database has it, with IDs that no other test uses. */
export const outside = ({ n, id }: Person, trip: Trip): Trip =>
  JSON.parse(JSON.stringify(copyTrip(trip, id)).replaceAll('"' + me + '"', '"' + self(n) + '"'));

/** The trip as the database has it now, under the test's own IDs and in its order. */
export async function readTrip(person: Person): Promise<Trip> {
  const { trip } = await row(person.n, person.id);
  const copy = decodeTrip(
    JSON.parse(JSON.stringify(trip).replaceAll(person.id, person.trip!.id).replaceAll(self(person.n), me)),
  );
  // The database returns records by ID.
  for (const kind of collections) {
    const order = person.trip![kind].map((r) => r.id);
    const place = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
    copy[kind].sort((a, b) => place(a.id) - place(b.id));
  }
  return copy;
}

/** Save to the same trip from somewhere else. */
export async function writeTrip(person: Person, trip: Trip) {
  await rpc(person.n, "save_trip", outside(person, trip), (await row(person.n, person.id)).revision);
}
