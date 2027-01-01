import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { call } from "@/lib/cloud/call";
import { decodeTrip, type Trip, TRIP_FORMAT, idKinds } from "@/lib/model";
import { changeOf, sameTrip, type TripChange, tripChange, updateTripDetails } from "@/lib/planning";
import { failed, open, read, refuse, type Refused, savedTrip } from "./answers";

const newTrip = z.object({ trip: z.unknown().transform(decodeTrip), self: idKinds.traveler.optional() });
const oneChange = z.object({
  id: idKinds.trip,
  revision: z.int(),
  change: tripChange,
  exact: z.boolean().optional(),
});
const edit = z.union([oneChange, newTrip]);

const invalid = "Invalid edit. Check the trip and activity references.";
const updated = "ItinIt was updated. Reload the page, then make this change again.";
const older = z.object({ schemaVersion: z.number().lt(TRIP_FORMAT) });
const olderApp = z.union([older, z.object({ trip: older })]);

export const saveChange = (
  db: SupabaseClient,
  id: string,
  revision: number,
  change: TripChange,
  exact = false,
) => call(db, "itinit_save_change", { p_id: id, p_revision: revision, p_change: change, p_exact: exact });

/** The trip is there when an earlier answer got lost. The traveler may have changed the form since. */
async function finishCreating(db: SupabaseClient, trip: Trip, refused: Refused) {
  const found = await call(db, "itinit_load_trip", { p_id: trip.id });
  const made = read(savedTrip, found.data);
  if (!made) return failed(refused, 409);
  let next: Trip;
  try {
    next = updateTripDetails(made.trip, trip);
  } catch (e) {
    return refuse(400, e instanceof Error ? e.message : invalid);
  }
  if (sameTrip(next, made.trip)) return Response.json(found.data);
  const saved = await saveChange(db, trip.id, made.revision, changeOf({ base: made.trip, next }));
  if (saved.error) return failed(saved, 409);
  const latest = await call(db, "itinit_load_trip", { p_id: trip.id });
  return latest.error ? failed(latest, 502) : Response.json(latest.data);
}

async function create(db: SupabaseClient, { trip, self }: z.infer<typeof newTrip>) {
  const saved = await call(db, "itinit_create_trip", { p_trip: trip, p_self: self });
  if (!saved.error) return Response.json(saved.data);
  return saved.error.code === "40001" ? finishCreating(db, trip, saved) : failed(saved, 400);
}

export async function POST(request: Request) {
  const db = open(request);
  if (db instanceof Response) return db;
  const body: unknown = await request.json().catch(() => null);
  if (olderApp.safeParse(body).success) return refuse(400, updated);
  const input = read(edit, body);
  if (!input) return refuse(400, invalid);
  if (!("change" in input)) return create(db, input);
  const saved = await saveChange(db, input.id, input.revision, input.change, input.exact);
  return saved.error ? failed(saved, saved.error.code === "40001" ? 409 : 400) : Response.json(saved.data);
}
