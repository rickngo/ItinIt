import { setTimeout as pause } from "node:timers/promises";
import type { PostgrestError, PostgrestSingleResponse, SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { call } from "@/lib/cloud/call";
import { cloudConfigured } from "@/lib/cloud/config";
import { databaseMessage, SignInError } from "@/lib/cloud/errors";
import { requestDatabase } from "@/lib/cloud/server";
import { noteProblem } from "@/lib/problems";
import { decodeTrip, newRow, travelerAction, type TravelerAction, type Trip, TRIP_FORMAT } from "@/lib/model";
import {
  addTravelers,
  changeOf,
  deleteTraveler,
  EditConflict,
  mergeEdit,
  newsBetween,
  salvageTrip,
  sameTrip,
  tripChange,
  tripNews,
  updateTripDetails,
  withNews,
} from "@/lib/planning";

const trip = z.unknown().transform(decodeTrip);
const edit = z.union([
  z.object({
    id: z.string(),
    revision: z.int(),
    change: tripChange,
    exact: z.boolean().optional(),
  }),
  z.object({ trip, revision: z.null() }),
  z
    .object({ trip, revision: z.int(), base: trip, reviewed: z.array(z.string()).optional() })
    .refine((e) => e.base.id === e.trip.id),
]);
const damagedPlans = z.object({ id: z.string(), revision: z.int(), plans: z.array(z.string()).min(1) });
const travelerEdit = z.object({ id: z.string(), revision: z.int(), change: travelerAction });

const invalid = "Invalid edit. Check the trip and activity references.";
const updated = "ItinIt was updated. Reload the page, then make this change again.";
const older = z.object({ schemaVersion: z.number().lt(TRIP_FORMAT) });
const olderApp = z.union([older, z.object({ trip: older })]);
const tooLarge = "This trip is too large to save. Shorten its notes or delete saved activities.";
const fits = (next: Trip) => JSON.stringify(next).length <= 2_000_000;

const savedDocument = z.object({ trip: z.unknown(), revision: z.int() }).nullable();
const savedTrip = z
  .object({
    trip: z.unknown().transform(decodeTrip),
    revision: z.int(),
    access: z.object({ linkedIds: z.array(z.string()) }),
  })
  .nullable();

const kept = tripNews.loose().extend({ saved: z.literal(true) });
const saveChange = (db: SupabaseClient, id: string, revision: number, change: object, exact = false) =>
  call(db, "itinit_save_change", { p_id: id, p_revision: revision, p_change: change, p_exact: exact });

const refuse = (status: number, error: string) => Response.json({ error }, { status });
function damaged(id: string) {
  noteProblem("Trip " + id, "It can’t be read");
  return refuse(422, "This trip is damaged.");
}
type Refused = Pick<PostgrestSingleResponse<unknown>, "status"> & { error: PostgrestError };
const unavailable = () => refuse(403, "Trip access required.");

function failed({ error, status: answered }: Refused, status: number) {
  if (answered === 401) return refuse(401, new SignInError().message);
  noteProblem("Trip request", error);
  return refuse(error.code === "42501" ? 403 : status, databaseMessage(error));
}

function read<T>(schema: z.ZodType<T>, value: unknown) {
  try {
    return schema.safeParse(value).data;
  } catch {
    return undefined;
  }
}

function open(request: Request) {
  if (!cloudConfigured) return refuse(503, "Cloud storage is not configured.");
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return refuse(401, "Sign in to save this trip.");
  return requestDatabase(authorization);
}

/** The trip is there when an earlier answer got lost. The traveler may have changed the form since. */
async function finishCreating(db: SupabaseClient, trip: Trip, refused: Refused) {
  const { data: found } = await call(db, "itinit_load_trip", { p_id: trip.id });
  const made = read(savedTrip, found);
  if (!made) return failed(refused, 409);
  try {
    const next = updateTripDetails(made.trip, trip);
    if (sameTrip(next, made.trip)) return Response.json(found);
    const saved = await call(db, "itinit_save_trip", { p_trip: next, p_revision: made.revision });
    return saved.error ? failed(saved, 409) : Response.json(saved.data);
  } catch (e) {
    return refuse(400, e instanceof Error ? e.message : "Invalid edit.");
  }
}

export async function POST(request: Request) {
  const db = open(request);
  if (db instanceof Response) return db;
  const body: unknown = await request.json().catch(() => null);
  if (olderApp.safeParse(body).success) return refuse(400, updated);
  const input = read(edit, body);
  if (!input) return refuse(400, invalid);
  if (input.revision === null) {
    if (!fits(input.trip)) return refuse(400, tooLarge);
    const saved = await call(db, "itinit_save_trip", { p_trip: input.trip, p_revision: null });
    if (!saved.error) return Response.json(saved.data);
    return saved.error.code === "40001" ? finishCreating(db, input.trip, saved) : failed(saved, 400);
  }
  if ("change" in input) {
    const { id, revision, change, exact } = input;
    const saved = await saveChange(db, id, revision, change, exact);
    if (saved.error && saved.error.code !== "40001") return failed(saved, 400);
    const news = read(kept, saved.data);
    return news ? Response.json(news) : refuse(412, "Send the whole edit.");
  }
  for (let attempt = 0; attempt < 12; attempt++) {
    if (attempt) await pause(Math.random() * Math.min(1000, 50 * 2 ** attempt));
    const { id } = input.trip;
    const found = await call(db, "itinit_load_trip", { p_id: id });
    if (found.error) return failed(found, 502);
    const latest = read(savedTrip, found.data);
    if (latest === undefined) return damaged(id);
    if (!latest) return unavailable();
    let merged: Trip;
    try {
      merged = mergeEdit(input.base, input.trip, latest.trip, input.reviewed);
    } catch (e) {
      return refuse(e instanceof EditConflict ? 409 : 400, e instanceof Error ? e.message : "Invalid edit.");
    }
    if (!fits(merged)) return refuse(400, tooLarge);
    const change = changeOf({ base: latest.trip, next: merged });
    const saved = await saveChange(db, id, latest.revision, change, !!input.reviewed?.length);
    if (saved.error) return failed(saved, saved.error.code === "40001" ? 409 : 400);
    const news = read(kept, saved.data);
    if (news) return Response.json({ ...news, trip: withNews(latest.trip, news) });
  }
  return refuse(503, "Too many people are changing this trip right now. Try again in a moment.");
}

type Change = { traveler: string | null; trip?: Trip };

function applyChange(current: Trip, change: TravelerAction, linkedIds: string[]): Change {
  if (change.action === "delete")
    return {
      traveler: change.id,
      trip: deleteTraveler(current, change.id, change.confirmBookings, linkedIds),
    };
  if (change.action === "create") {
    const guest = { ...newRow(current), name: change.name };
    return { traveler: guest.id, trip: mergeEdit(current, addTravelers(current, [guest]), current) };
  }
  return { traveler: "id" in change ? change.id : null };
}

export async function PATCH(request: Request) {
  const db = open(request);
  if (db instanceof Response) return db;
  const input = read(travelerEdit, await request.json().catch(() => null));
  if (!input) return refuse(400, "Check the traveler request.");
  const { id, revision, change } = input;
  const conflict = () =>
    refuse(409, "The trip or traveler link changed. Review the latest travelers before trying again.");
  const found = await call(db, "itinit_load_trip", { p_id: id });
  if (found.error) return failed(found, 502);
  const row = read(savedTrip, found.data);
  if (row === undefined) return damaged(id);
  if (!row) return unavailable();
  if (row.revision !== revision) return conflict();
  const { linkedIds } = row.access;
  if (change.action === "delete" && linkedIds.includes(change.id))
    return refuse(403, "Unlink this traveler first.");
  let next: Change;
  try {
    next = applyChange(row.trip, change, linkedIds);
  } catch (e) {
    return refuse(400, e instanceof Error ? e.message : "Check the traveler details.");
  }
  const saved =
    change.action === "assign"
      ? await call(db, "itinit_assign_traveler", {
          p_id: id,
          p_revision: revision,
          p_traveler: change.id,
          p_account: change.account,
        })
      : await call(db, "itinit_change_traveler", {
          p_id: id,
          p_revision: revision,
          p_action: change.action,
          p_traveler: next.traveler,
          p_from: change.action === "switch" ? change.from : null,
          p_trip: next.trip ?? null,
          p_confirm_bookings: change.action === "delete" && change.confirmBookings,
        });
  if (saved.error) return saved.error.code === "40001" ? conflict() : failed(saved, 400);
  const after = read(savedTrip, saved.data);
  if (!after) return damaged(id);
  const news = { since: revision, ...newsBetween(row.trip, after.trip) };
  return Response.json({ ...Object(saved.data), trip: undefined, ...news });
}

export async function DELETE(request: Request) {
  const db = open(request);
  if (db instanceof Response) return db;
  const input = read(damagedPlans, await request.json().catch(() => null));
  if (!input) return refuse(400, "Check the plans to remove.");
  const found = await call(db, "itinit_load_trip", { p_id: input.id });
  if (found.error) return failed(found, 502);
  const row = read(savedDocument, found.data);
  if (row === undefined) return damaged(input.id);
  if (!row) return unavailable();
  const salvaged = salvageTrip(row.trip);
  const changed = () => refuse(409, "The trip changed. Check what is damaged again.");
  const broken = new Set(salvaged?.plans.map((plan) => plan.id));
  const seen = new Set(input.plans).symmetricDifference(broken).size === 0;
  if (!salvaged || !seen || row.revision !== input.revision) return changed();
  const saved = await call(db, "itinit_save_trip", {
    p_trip: salvaged.trip,
    p_revision: row.revision,
  });
  if (!saved.error) return Response.json(saved.data);
  return saved.error.code === "40001" ? changed() : failed(saved, 400);
}
