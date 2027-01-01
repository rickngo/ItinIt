import type { AccountId, TravelerAction, TravelerId, Trip, TripId } from "../lib/model";
import { changeOf, withChange } from "../lib/planning";
import { rpc } from "./cloudFixture";
import { me } from "./ids";

type Ask = typeof rpc;

const find = async (n: number, id: TripId, ask: Ask) =>
  (await ask(n, "load_trips")).find(({ trip }) => trip.id === id)!;

/** Whoever creates the trip is its traveler `me`, or somebody new when the trip has none. */
export const createTrip = (n: number, trip: Trip, ask = rpc) =>
  ask(n, "create_trip", trip, trip.travelers.some(({ id }) => id === me) ? me : null);

/** Saves everything that differs from the trip as it is now, and refuses when the trip has moved on. */
export async function saveTrip(n: number, next: Trip, revision: number, ask = rpc) {
  const base = (await find(n, next.id, ask)).trip;
  const answer = await ask(n, "save_change", next.id, revision, changeOf({ base, next }), true);
  if (!answer.saved) throw Error("Trip changed");
  return { ...answer, trip: withChange(base, answer.change) };
}

export type Action = Exclude<TravelerAction["action"], "assign" | "create" | "dismiss">;
type More = { from?: TravelerId; next?: Trip; confirm?: boolean };

export async function changeTraveler(
  n: number,
  id: TripId,
  revision: number,
  action: Action,
  traveler: TravelerId,
  { from, next, confirm }: More = {},
  ask = rpc,
) {
  const change = next && changeOf({ base: (await find(n, id, ask)).trip, next });
  await ask(n, "change_traveler", id, revision, action, traveler, from ?? null, change ?? null, confirm);
  return find(n, id, ask);
}

export async function assignTraveler(
  n: number,
  id: TripId,
  revision: number,
  traveler: TravelerId,
  account: AccountId | string,
) {
  await rpc(n, "assign_traveler", id, revision, traveler, account);
  return find(n, id, rpc);
}
