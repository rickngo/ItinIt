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
  sameTrip,
  tripChange,
  updateTripDetails,
  withChange,
} from "../planning";
import { askApp, rpc } from "./client";
import { CloudConflictError, DamagedTripError, TripAccessError } from "./errors";

export type Closed = "damaged" | "browser" | "app";

export const membership = workspaceIdentity.extend({
  revision: z.int(),
  role: z.enum(["owner", "editor"]),
  access: travelerAccess,
});
const cloudTrip = membership.extend({ trip: z.unknown().transform(decodeTrip) });
export const changedTrip = membership.extend({ id: idKinds.trip, since: z.int(), change: tripChange });
export type CloudTrip = z.infer<typeof cloudTrip> & {
  trouble?: { plans: DamagedPlan[] } | { reason: Closed };
  unopened?: undefined;
};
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

type News = z.infer<typeof changedTrip>;

async function wholeTrip(id: TripId): Promise<unknown> {
  const answer = await rpc("itinit_load_trip", z.unknown(), { p_id: id });
  if (!answer) throw new TripAccessError();
  return answer;
}

export async function withLatest(known: CloudTrip | undefined, news: News): Promise<unknown> {
  const { id, since, change, ...member } = news;
  if (known?.revision !== since) return wholeTrip(id);
  return { ...member, trip: withChange(known.trip, change) };
}

async function updated(known: CloudTrip, answer: unknown) {
  const news = changedTrip.safeParse(answer).data;
  const latest = news ? await withLatest(known, news) : answer;
  try {
    return decodeCloudTrip(latest);
  } catch (cause) {
    throw new DamagedTripError({ cause });
  }
}

export type NewTrip = { trip: Trip; self?: TravelerId };

export async function createCloudTrip(created: NewTrip): Promise<CloudTrip> {
  const made = decodeCloudTrip(await writeCloud("POST", created));
  const next = updateTripDetails(made.trip, created.trip);
  return sameTrip(made.trip, next) ? made : saveCloudTrip({ base: made.trip, next }, made);
}

function onto({ trip }: CloudTrip, { base, next }: Edit, reviewed?: string[]) {
  try {
    return changeOf({ base: trip, next: mergeEdit(base, next, trip, reviewed) });
  } catch (e) {
    throw e instanceof EditConflict ? new CloudConflictError() : e;
  }
}

const aboutTrip = ({ trip, revision }: CloudTrip) => ({ id: trip.id, schemaVersion: TRIP_FORMAT, revision });

const saveAnswer = z.object({ saved: z.boolean() });
const mostTries = 12;

export async function saveCloudTrip(edit: Edit, known: CloudTrip, reviewed?: string[]): Promise<CloudTrip> {
  let latest = known;
  for (let tries = 0; tries < mostTries; tries++) {
    const answer = await writeCloud("POST", {
      ...aboutTrip(latest),
      change: onto(latest, edit, reviewed),
      exact: !!reviewed?.length,
    });
    latest = await updated(latest, answer);
    if (saveAnswer.parse(answer).saved) return latest;
  }
  throw new Error("Too many people are changing this trip right now. Try again in a moment.");
}

export async function changeCloudTraveler(cloudTrip: CloudTrip, change: TravelerAction) {
  return updated(cloudTrip, await writeCloud("PATCH", { ...aboutTrip(cloudTrip), change }));
}

export async function removeDamagedPlans(cloudTrip: CloudTrip, plans: DamagedPlan[]) {
  const removal = { ...aboutTrip(cloudTrip), plans: plans.map((plan) => plan.id) };
  return updated(cloudTrip, await writeCloud("DELETE", removal));
}

async function writeCloud(method: "POST" | "PATCH" | "DELETE", body: unknown): Promise<unknown> {
  const answer = await askApp("/api/trips", method, body);
  if (answer.status === 409) throw new CloudConflictError(method !== "POST" ? answer.problem : undefined);
  if (answer.status === 422) throw new DamagedTripError();
  if (!answer.ok) throw new Error(answer.problem || "The trip could not be saved.");
  return answer.body;
}

export async function deleteTrip(tripId: TripId): Promise<void> {
  await rpc("itinit_delete_trip", z.unknown(), { p_id: tripId });
}

export async function leaveTrip(tripId: TripId): Promise<void> {
  await rpc("itinit_leave_trip", z.unknown(), { p_id: tripId });
}
