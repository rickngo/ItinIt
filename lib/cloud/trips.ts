import { z } from "zod";
import {
  decodeTrip,
  hasUnknownZone,
  travelerAccess,
  type TravelerAction,
  type Trip,
  TRIP_FORMAT,
  validTravelerAccess,
  workspaceIdentity,
} from "../model";
import { type DamagedPlan, salvageTrip } from "../planning";
import { noteProblem } from "../problems";
import { answerLimit, browserClient, failure, rpc } from "./client";
import { CloudConflictError, ConnectionError, DamagedTripError, TripAccessError } from "./errors";

/** Why a trip can’t be opened. "browser" and "app" mean that the trip itself is fine. */
export type Closed = "damaged" | "browser" | "app";
export type ClosedTrip = { id: string; title: string; reason: Closed };

const cloudTrip = workspaceIdentity.extend({
  trip: z.unknown().transform(decodeTrip),
  revision: z.int(),
  role: z.enum(["owner", "editor"]),
  access: travelerAccess,
});
export type CloudTrip = z.infer<typeof cloudTrip> & {
  /** The trip can only be read: some plans are left out, or it is the last version that could be read. */
  trouble?: { plans: DamagedPlan[] } | { reason: Closed };
};

const checked = (entry: CloudTrip) =>
  validTravelerAccess(entry.trip, entry.access) &&
  entry.labels.every((l) => entry.access.linkedIds.includes(l.id)) &&
  (entry.role === "owner") === !!entry.members;

export function decodeCloudTrip(value: unknown): CloudTrip {
  const problem = "The shared trip data could not be read.";
  let entry: CloudTrip;
  try {
    entry = cloudTrip.parse(value);
  } catch (cause) {
    throw new Error(problem, { cause });
  }
  if (!checked(entry)) throw new Error(problem);
  return entry;
}

const workspace = cloudTrip.extend({ trip: z.unknown() });

function salvageCloudTrip(value: unknown): CloudTrip | undefined {
  const row = workspace.safeParse(value).data;
  const salvaged = row && salvageTrip(row.trip);
  if (!salvaged) return;
  const { trip, plans } = salvaged;
  const entry: CloudTrip = { ...row, trip, trouble: { plans } };
  return checked(entry) ? entry : undefined;
}

const named = z.object({
  trip: z.looseObject({ id: z.string(), title: z.string(), schemaVersion: z.unknown() }),
});
export type TripList = { trips: CloudTrip[]; closed: ClosedTrip[] };

function closedBecause(trip: z.infer<typeof named>["trip"]): Closed {
  if (typeof trip.schemaVersion === "number" && trip.schemaVersion > TRIP_FORMAT) return "app";
  return hasUnknownZone(trip) ? "browser" : "damaged";
}

export async function loadTripList(known: CloudTrip[] = []): Promise<TripList> {
  const rows = await rpc("itinit_load_trips", z.array(z.unknown()));
  const list: TripList = { trips: [], closed: [] };
  for (const row of rows) {
    try {
      list.trips.push(decodeCloudTrip(row));
    } catch (e) {
      const trip = named.safeParse(row).data?.trip;
      if (!trip) throw e;
      noteProblem("Trip " + trip.id, e);
      const reason = closedBecause(trip);
      const salvaged = reason === "damaged" ? salvageCloudTrip(row) : undefined;
      const kept = known.find((c) => c.trip.id === trip.id);
      if (salvaged) list.trips.push(salvaged);
      else if (kept) list.trips.push({ ...kept, trouble: { reason } });
      else list.closed.push({ id: trip.id, title: trip.title, reason });
    }
  }
  return list;
}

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

/** Deletes the damaged plans that the traveler has seen, so that the trip can be changed again. */
export function removeDamagedPlans(entry: CloudTrip, plans: DamagedPlan[]) {
  return writeCloud("DELETE", {
    id: entry.trip.id,
    revision: entry.revision,
    plans: plans.map((plan) => plan.id),
  });
}

const refusal = z.object({ error: z.string() });

async function writeCloud(method: "POST" | "PATCH" | "DELETE", body: unknown): Promise<CloudTrip> {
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
  if (response.status === 409) throw new CloudConflictError(method !== "POST" ? problem : undefined);
  if (response.status === 422) throw new DamagedTripError();
  if (!response.ok) throw new Error(problem || "The trip could not be saved.");
  return decodeCloudTrip(result);
}

export async function deleteTrip(tripId: string): Promise<void> {
  await rpc("itinit_delete_trip", z.unknown(), { p_id: tripId });
}

export async function leaveTrip(tripId: string): Promise<void> {
  await rpc("itinit_leave_trip", z.unknown(), { p_id: tripId });
}
