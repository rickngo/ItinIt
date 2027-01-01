import { z } from "zod";
import {
  type TripId,
  type TravelerId,
  decodeTrip,
  travelerAccess,
  type TravelerAction,
  type Trip,
  TRIP_FORMAT,
  validTravelerAccess,
  workspaceIdentity,
  idKinds,
} from "../model";
import { tripSchema } from "../model/schema";
import {
  changeOf,
  type DamagedPlan,
  type Edit,
  EditConflict,
  mergeEdit,
  tripChange,
  withChange,
} from "../planning";
import { answerLimit, browserClient, failure, rpc, signedInCall } from "./client";
import { CloudConflictError, ConnectionError, DamagedTripError, TripAccessError } from "./errors";

/** Why a trip can’t be opened. "browser" and "app" mean that the trip itself is fine. */
export type Closed = "damaged" | "browser" | "app";

export const membership = workspaceIdentity.extend({
  revision: z.int(),
  role: z.enum(["owner", "editor"]),
  access: travelerAccess,
});
const cloudTrip = membership.extend({ trip: z.unknown().transform(decodeTrip) });
/** A trip that the page has in an older version. */
export const changedTrip = membership.extend({ id: idKinds.trip, since: z.int(), change: tripChange });
export type CloudTrip = z.infer<typeof cloudTrip> & {
  /** The trip can only be read: some plans are left out, or it is the last version that could be read. */
  trouble?: { plans: DamagedPlan[] } | { reason: Closed };
  unopened?: undefined;
};
/** A trip that wasn’t opened yet, with only what a list of trips shows. */
export const unopenedTrip = membership.extend({
  unopened: z.literal(true),
  trip: tripSchema.pick({ id: true, title: true, destination: true, startDate: true, endDate: true }),
});
export type ListedTrip = CloudTrip | (z.infer<typeof unopenedTrip> & { trouble?: undefined });
export const isOpened = (cloudTrip: ListedTrip): cloudTrip is CloudTrip => !cloudTrip.unopened;

export const checked = (cloudTrip: CloudTrip) =>
  validTravelerAccess(cloudTrip.trip, cloudTrip.access) &&
  cloudTrip.labels.every((l) => cloudTrip.access.linkedIds.includes(l.id)) &&
  (cloudTrip.role === "owner") === !!cloudTrip.members;

export function decodeCloudTrip(value: unknown): CloudTrip {
  const problem = "The shared trip data could not be read.";
  let found: CloudTrip;
  try {
    found = cloudTrip.parse(value);
  } catch (cause) {
    throw new Error(problem, { cause });
  }
  if (!checked(found)) throw new Error(problem);
  return found;
}

export function withLatest(
  known: CloudTrip,
  { id: _, since: __, change, ...member }: z.infer<typeof changedTrip>,
) {
  return { ...member, trip: withChange(known.trip, change) };
}

function updated(known: CloudTrip, answer: unknown) {
  const newer = changedTrip.safeParse(answer).data;
  try {
    return decodeCloudTrip(newer ? withLatest(known, newer) : answer);
  } catch (cause) {
    throw new DamagedTripError({ cause });
  }
}

/** A trip to save, and who of its travelers is creating it. Without one, the database adds them. */
export type NewTrip = { trip: Trip; self?: TravelerId };

export const createCloudTrip = async (created: NewTrip) => decodeCloudTrip(await writeCloud("POST", created));

function onto({ trip }: CloudTrip, { base, next }: Edit, reviewed?: string[]) {
  try {
    return changeOf({ base: trip, next: mergeEdit(base, next, trip, reviewed) });
  } catch (e) {
    throw e instanceof EditConflict ? new CloudConflictError() : e;
  }
}

const saveAnswer = z.object({ saved: z.boolean() });
const mostTries = 12;

/** Sends only what changed. When a friend was faster, the answer holds their changes, and the edit goes on top of those. */
export async function saveCloudTrip(edit: Edit, known: CloudTrip, reviewed?: string[]): Promise<CloudTrip> {
  let latest = known;
  for (let tries = 0; tries < mostTries; tries++) {
    const answer = await writeCloud("POST", {
      id: latest.trip.id,
      schemaVersion: TRIP_FORMAT,
      revision: latest.revision,
      change: onto(latest, edit, reviewed),
      exact: !!reviewed?.length,
    });
    latest = updated(latest, answer);
    if (saveAnswer.parse(answer).saved) return latest;
  }
  throw new Error("Too many people are changing this trip right now. Try again in a moment.");
}

export async function changeCloudTraveler(cloudTrip: CloudTrip, change: TravelerAction) {
  const request = { id: cloudTrip.trip.id, revision: cloudTrip.revision, change };
  return updated(cloudTrip, await writeCloud("PATCH", request));
}

/** Deletes the damaged plans that the traveler has seen, so that the trip can be changed again. */
export async function removeDamagedPlans(cloudTrip: CloudTrip, plans: DamagedPlan[]) {
  const removal = {
    id: cloudTrip.trip.id,
    revision: cloudTrip.revision,
    plans: plans.map((plan) => plan.id),
  };
  return updated(cloudTrip, await writeCloud("DELETE", removal));
}

const refusal = z.object({ error: z.string() });

async function send(method: "POST" | "PATCH" | "DELETE", body: unknown) {
  const {
    data: { session },
    error,
  } = await browserClient().auth.getSession();
  if (error) throw failure(error, error.status);
  if (!session) throw new Error("Sign in to save this trip.");
  return fetch("/api/trips", {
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
}

async function writeCloud(...request: Parameters<typeof send>): Promise<unknown> {
  const [method] = request;
  const response = await signedInCall(() => send(...request));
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
  return result;
}

export async function deleteTrip(tripId: TripId): Promise<void> {
  await rpc("itinit_delete_trip", z.unknown(), { p_id: tripId });
}

export async function leaveTrip(tripId: TripId): Promise<void> {
  await rpc("itinit_leave_trip", z.unknown(), { p_id: tripId });
}
