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
import {
  changeOf,
  type DamagedPlan,
  type Edit,
  mergeEdit,
  salvageTrip,
  tripNews,
  withNews,
} from "../planning";
import { noteProblem } from "../problems";
import { answerLimit, browserClient, failure, rpc, signedInCall } from "./client";
import { CloudConflictError, ConnectionError, DamagedTripError, TripAccessError } from "./errors";

/** Why a trip can’t be opened. "browser" and "app" mean that the trip itself is fine. */
export type Closed = "damaged" | "browser" | "app";
export type ClosedTrip = { id: string; title: string; reason: Closed };

const membership = workspaceIdentity.extend({
  revision: z.int(),
  role: z.enum(["owner", "editor"]),
  access: travelerAccess,
});
const cloudTrip = membership.extend({ trip: z.unknown().transform(decodeTrip) });
/** A trip that the page has already, in the same version. */
const unchanged = membership.extend({ id: z.string() });
/** A trip that the page has in an older version. */
const changedTrip = membership.extend(tripNews.shape);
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

const workspace = membership.extend({ trip: z.unknown() });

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

function withLatest(known: CloudTrip, { since: _, changed, news, ...member }: z.infer<typeof changedTrip>) {
  return { ...member, trip: withNews(known.trip, { changed, news }) };
}

function updated(known: CloudTrip, answer: unknown) {
  const newer = changedTrip.safeParse(answer).data;
  return decodeCloudTrip(newer ? withLatest(known, newer) : answer);
}

export async function loadTripList(known: CloudTrip[] = []): Promise<TripList> {
  // A damaged trip is shown without some of its plans, so it is always loaded whole.
  const whole = known.filter((c) => !c.trouble);
  const rows = await rpc("itinit_load_trips", z.array(z.unknown()), {
    p_known: Object.fromEntries(whole.map((c) => [c.trip.id, c.revision])),
  });
  const list: TripList = { trips: [], closed: [] };
  const has = (id: string) => whole.find((c) => c.trip.id === id);
  for (const answer of rows) {
    const same = unchanged.safeParse(answer).data;
    const shown = same && has(same.id);
    if (shown) {
      const { id: _, ...member } = same;
      list.trips.push({ ...member, trip: shown.trip });
      continue;
    }
    const newer = changedTrip.safeParse(answer).data;
    const older = newer && has(newer.news.id);
    const row = older ? withLatest(older, newer) : answer;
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

export const createCloudTrip = async (trip: Trip) =>
  decodeCloudTrip(await writeCloud("POST", { trip, revision: null }));

class NewerTripError extends Error {}

/** What to save on top of the latest trip, unless the edit and the trip have to be merged first. */
function onto({ trip }: CloudTrip, { base, next }: Edit, reviewed?: string[]) {
  try {
    return changeOf({ base: trip, next: mergeEdit(base, next, trip, reviewed) });
  } catch {
    return undefined;
  }
}

/** Sends only what changed. The whole edit follows when others changed something it depends on, so that the server can merge both. */
export async function saveCloudTrip(edit: Edit, latest: CloudTrip, reviewed?: string[]): Promise<CloudTrip> {
  const { base, next } = edit;
  const { revision } = latest;
  const change = onto(latest, edit, reviewed);
  if (change)
    try {
      const exact = !!reviewed?.length;
      const saved = { id: next.id, schemaVersion: TRIP_FORMAT, revision, change, exact };
      return updated(latest, await writeCloud("POST", saved));
    } catch (e) {
      if (!(e instanceof NewerTripError)) throw e;
    }
  return decodeCloudTrip(await writeCloud("POST", { trip: next, revision, base, reviewed }));
}

export async function changeCloudTraveler(entry: CloudTrip, change: TravelerAction) {
  const request = { id: entry.trip.id, revision: entry.revision, change };
  return updated(entry, await writeCloud("PATCH", request));
}

/** Deletes the damaged plans that the traveler has seen, so that the trip can be changed again. */
export async function removeDamagedPlans(entry: CloudTrip, plans: DamagedPlan[]) {
  const removal = { id: entry.trip.id, revision: entry.revision, plans: plans.map((plan) => plan.id) };
  return decodeCloudTrip(await writeCloud("DELETE", removal));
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
  if (response.status === 412) throw new NewerTripError();
  if (response.status === 422) throw new DamagedTripError();
  if (!response.ok) throw new Error(problem || "The trip could not be saved.");
  return result;
}

export async function deleteTrip(tripId: string): Promise<void> {
  await rpc("itinit_delete_trip", z.unknown(), { p_id: tripId });
}

export async function leaveTrip(tripId: string): Promise<void> {
  await rpc("itinit_leave_trip", z.unknown(), { p_id: tripId });
}
