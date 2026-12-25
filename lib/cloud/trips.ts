import { z } from "zod";
import {
  decodeTrip,
  travelerAccess,
  type TravelerAction,
  type Trip,
  validTravelerAccess,
  workspaceIdentity,
} from "../model";
import { answerLimit, browserClient, failure, rpc } from "./client";
import { CloudConflictError, ConnectionError, TripAccessError } from "./errors";

const cloudTrip = workspaceIdentity.extend({
  trip: z.unknown().transform(decodeTrip),
  revision: z.int(),
  role: z.enum(["owner", "editor"]),
  access: travelerAccess,
});
export type CloudTrip = z.infer<typeof cloudTrip>;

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

const refusal = z.object({ error: z.string() });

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
    signal: AbortSignal.timeout(answerLimit),
  }).catch((cause: unknown) => {
    throw new ConnectionError({ cause });
  });
  // A server that is down answers with a page instead.
  const result: unknown = await response.json().catch((cause: unknown) => {
    if (cause instanceof SyntaxError) return {};
    throw new ConnectionError({ cause });
  });
  const problem = refusal.safeParse(result).data?.error;
  if (response.status === 403 && method === "POST") throw new TripAccessError();
  if (response.status === 409) throw new CloudConflictError(method === "PATCH" ? problem : undefined);
  if (!response.ok) throw new Error(problem || "The trip could not be saved.");
  return decodeCloudTrip(result);
}

export async function deleteTrip(tripId: string): Promise<void> {
  await rpc("itinit_delete_trip", z.unknown(), { p_id: tripId });
}

export async function leaveTrip(tripId: string): Promise<void> {
  await rpc("itinit_leave_trip", z.unknown(), { p_id: tripId });
}
