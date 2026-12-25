import { z } from "zod";
import {
  decodeTrip,
  travelerAccess,
  type TravelerAction,
  type Trip,
  validTravelerAccess,
  workspaceIdentity,
} from "../model";
import { browserClient, failure, rpc } from "./client";
import { CloudConflictError, ConnectionError, TripAccessError } from "./errors";

const cloudTrip = workspaceIdentity.extend({
  trip: z.unknown().transform(decodeTrip),
  revision: z.int(),
  role: z.enum(["owner", "editor"]),
  access: travelerAccess,
});
export type CloudTrip = z.infer<typeof cloudTrip>;

/** A trip as its members get it. Only the owner is told who the members are. */
export function decodeCloudTrip(value: unknown): CloudTrip {
  try {
    const entry = cloudTrip.parse(value);
    const { trip, access, labels, members, role } = entry;
    if (
      validTravelerAccess(trip, access) &&
      labels.every((l) => access.linkedIds.includes(l.id)) &&
      (role === "owner") === !!members
    )
      return entry;
  } catch (cause) {
    throw new Error("The shared trip data could not be read.", { cause });
  }
  throw new Error("The shared trip data could not be read.");
}

const damagedTrip = z.object({ trip: z.object({ id: z.string(), title: z.string() }) });
export type DamagedTrip = z.infer<typeof damagedTrip>["trip"];
export type TripList = { trips: CloudTrip[]; unreadable: DamagedTrip[] };

/**
 * One trip that can't be read never keeps the others from opening. It isn't gone, so a
 * trip that is already in `known` stays as it was.
 */
export async function loadTripList(known: CloudTrip[] = []): Promise<TripList> {
  const rows = await rpc("itinit_load_trips", z.array(z.unknown()));
  const list: TripList = { trips: [], unreadable: [] };
  for (const row of rows) {
    try {
      list.trips.push(decodeCloudTrip(row));
    } catch (e) {
      const damaged = damagedTrip.safeParse(row).data?.trip;
      if (!damaged) throw e;
      console.error("Trip " + damaged.id, e);
      const kept = known.find((c) => c.trip.id === damaged.id);
      if (kept) list.trips.push(kept);
      else list.unreadable.push(damaged);
    }
  }
  // An empty list would say that there are no trips.
  if (!list.trips.length && list.unreadable.length)
    throw new Error("The shared trip data could not be read.");
  return list;
}

export const loadCloudTrips = async (known: CloudTrip[]) => (await loadTripList(known)).trips;

export async function saveCloudTrip(
  trip: Trip,
  revision: number | null,
  base?: Trip,
  reviewed?: string[],
): Promise<CloudTrip> {
  return writeCloud("POST", { trip, revision, base, reviewed });
}

export function changeCloudTraveler(entry: CloudTrip, change: TravelerAction) {
  return writeCloud("PATCH", { id: entry.trip.id, revision: entry.revision, change });
}

async function writeCloud(method: "POST" | "PATCH", body: unknown): Promise<CloudTrip> {
  const {
    data: { session },
    error,
  } = await browserClient().auth.getSession();
  if (error) throw failure(error, error.status);
  if (!session) throw new Error("Sign in to save this trip.");
  const response = await fetch("/api/trips", {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + session.access_token,
    },
    body: JSON.stringify(body),
  }).catch((cause) => {
    throw new ConnectionError({ cause });
  });
  // A server that is down answers with a page instead.
  const result = await response.json().catch(() => ({}));
  if (response.status === 403 && method === "POST") throw new TripAccessError();
  if (response.status === 409) throw new CloudConflictError(method === "PATCH" ? result.error : undefined);
  if (!response.ok) throw new Error(result.error || "The trip could not be saved.");
  return decodeCloudTrip(result);
}

export async function deleteTrip(tripId: string): Promise<void> {
  await rpc("itinit_delete_trip", z.unknown(), { p_id: tripId });
}

export async function leaveTrip(tripId: string): Promise<void> {
  await rpc("itinit_leave_trip", z.unknown(), { p_id: tripId });
}
