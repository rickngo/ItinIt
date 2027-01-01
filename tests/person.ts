import { recordKinds, decodeTrip, type TravelerId, type Trip, type TripId, asId } from "../lib/model";
import { row } from "./cloudFixture";
import { me } from "./ids";
import { createTrip, saveTrip } from "./saving";
import { copyTrip } from "./trips";

/** Somebody made up for one test, and the trip they opened. Inside the test the trip keeps its own IDs. */
export type Person = { n: number; id: TripId; trip?: Trip; self?: TravelerId };

const renamed = (value: unknown, from: string, to: string): Trip =>
  JSON.parse(JSON.stringify(value).replaceAll(from, to));

export const outside = ({ id, self = me }: Person, trip: Trip): Trip =>
  renamed(copyTrip(trip, asId(id)), me, self);

export async function createFor(person: Person, trip: Trip) {
  person.trip = trip;
  person.self = (await createTrip(person.n, outside(person, trip))).access.selfId!;
}

export async function readTrip(person: Person): Promise<Trip> {
  const { trip } = await row(person.n, person.id);
  const copy = decodeTrip(renamed(renamed(trip, person.id, person.trip!.id), person.self ?? me, me));
  // The database returns records by ID.
  for (const kind of recordKinds) {
    const order = person.trip![kind].map((r): string => r.id);
    const place = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
    copy[kind].sort((a, b) => place(a.id) - place(b.id));
  }
  return copy;
}

export async function writeTrip(person: Person, trip: Trip) {
  await saveTrip(person.n, outside(person, trip), (await row(person.n, person.id)).revision);
}
