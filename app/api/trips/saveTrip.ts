import { setTimeout as pause } from "node:timers/promises";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { call } from "@/lib/cloud/call";
import { decodeTrip, type Trip, TRIP_FORMAT } from "@/lib/model";
import {
  changeOf,
  EditConflict,
  mergeEdit,
  sameTrip,
  tripChange,
  tripNews,
  updateTripDetails,
  withNews,
} from "@/lib/planning";
import { damaged, failed, open, read, refuse, type Refused, savedTrip, unavailable } from "./answers";

const trip = z.unknown().transform(decodeTrip);
const newTrip = z.object({ trip, revision: z.null() });
const oneChange = z.object({
  id: z.string(),
  revision: z.int(),
  change: tripChange,
  exact: z.boolean().optional(),
});
const wholeEdit = z
  .object({ trip, revision: z.int(), base: trip, reviewed: z.array(z.string()).optional() })
  .refine((e) => e.base.id === e.trip.id);
const edit = z.union([oneChange, newTrip, wholeEdit]);

const invalid = "Invalid edit. Check the trip and activity references.";
const updated = "ItinIt was updated. Reload the page, then make this change again.";
const older = z.object({ schemaVersion: z.number().lt(TRIP_FORMAT) });
const olderApp = z.union([older, z.object({ trip: older })]);
const tooLarge = "This trip is too large to save. Shorten its notes or delete saved activities.";
const fits = (next: Trip) => JSON.stringify(next).length <= 2_000_000;

const kept = tripNews.loose().extend({ saved: z.literal(true) });
const saveChange = (db: SupabaseClient, id: string, revision: number, change: object, exact = false) =>
  call(db, "itinit_save_change", { p_id: id, p_revision: revision, p_change: change, p_exact: exact });

/** The trip is there when an earlier answer got lost. The traveler may have changed the form since. */
async function finishCreating(db: SupabaseClient, trip: Trip, refused: Refused) {
  const { data: found } = await call(db, "itinit_load_trip", { p_id: trip.id, p_format: TRIP_FORMAT });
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

async function create(db: SupabaseClient, { trip }: z.infer<typeof newTrip>) {
  if (!fits(trip)) return refuse(400, tooLarge);
  const saved = await call(db, "itinit_save_trip", { p_trip: trip, p_revision: null });
  if (!saved.error) return Response.json(saved.data);
  return saved.error.code === "40001" ? finishCreating(db, trip, saved) : failed(saved, 400);
}

async function saveOneChange(db: SupabaseClient, input: z.infer<typeof oneChange>) {
  const saved = await saveChange(db, input.id, input.revision, input.change, input.exact);
  if (saved.error && saved.error.code !== "40001") return failed(saved, 400);
  const news = read(kept, saved.data);
  return news ? Response.json(news) : refuse(412, "Send the whole edit.");
}

async function mergeAndSave(db: SupabaseClient, input: z.infer<typeof wholeEdit>) {
  for (let attempt = 0; attempt < 12; attempt++) {
    if (attempt) await pause(Math.random() * Math.min(1000, 50 * 2 ** attempt));
    const { id } = input.trip;
    const found = await call(db, "itinit_load_trip", { p_id: id, p_format: TRIP_FORMAT });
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

export async function POST(request: Request) {
  const db = open(request);
  if (db instanceof Response) return db;
  const body: unknown = await request.json().catch(() => null);
  if (olderApp.safeParse(body).success) return refuse(400, updated);
  const input = read(edit, body);
  if (!input) return refuse(400, invalid);
  if ("change" in input) return saveOneChange(db, input);
  return "base" in input ? mergeAndSave(db, input) : create(db, input);
}
