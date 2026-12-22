import { createClient } from "@supabase/supabase-js";
import { cloudConfigured, databaseMessage, supabaseKey, supabaseUrl } from "@/lib/cloud";
import { decodeTrip, newRow, travelerAction, validTravelerAccess, type Trip } from "@/lib/model";
import { addTravelers, deleteTraveler, EditConflict, mergeEdit } from "@/lib/planning";

function database(authorization: string) {
  return createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: { headers: { Authorization: authorization } },
  });
}

function failed(error: { code?: string; message: string }, status: number) {
  console.error(error);
  return Response.json({ error: databaseMessage(error) }, { status });
}

export async function POST(request: Request) {
  if (!cloudConfigured) return Response.json({ error: "Cloud storage is not configured." }, { status: 503 });
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer "))
    return Response.json({ error: "Sign in to save this trip." }, { status: 401 });
  const input = await request.json().catch(() => null);
  if (request.method === "PATCH") return changeTraveler(database(authorization), input);
  let next: Trip;
  let base: Trip | undefined;
  try {
    if (input?.trip?.schemaVersion !== 2) throw Error();
    next = decodeTrip(input.trip);
    if (
      input.reviewed !== undefined &&
      (!Array.isArray(input.reviewed) || !input.reviewed.every((id: unknown) => typeof id === "string"))
    )
      throw Error();
    if (input.revision !== null) {
      if (input.base?.schemaVersion !== 2) throw Error();
      base = decodeTrip(input.base);
      if (base.id !== next.id) throw Error();
    }
  } catch {
    return Response.json({ error: "Invalid edit. Check the trip and activity references." }, { status: 400 });
  }
  const db = database(authorization);
  for (let attempt = 0; attempt < 3; attempt++) {
    let revision = null;
    let trip = next;
    if (base) {
      const { data: rows, error } = await db.rpc("itinit_load_trips");
      if (error) return failed(error, error.code === "42501" ? 403 : 502);
      const latest = rows.find((row: { trip: { id: string } }) => row.trip.id === trip.id);
      if (!latest) return Response.json({ error: "Trip access required." }, { status: 403 });
      try {
        trip = mergeEdit(base, trip, decodeTrip(latest.trip), input.reviewed);
        revision = latest.revision;
      } catch (e) {
        return Response.json(
          { error: e instanceof Error ? e.message : "Invalid edit." },
          { status: e instanceof EditConflict ? 409 : 400 },
        );
      }
    }
    const { data, error } = await db.rpc("itinit_save_trip", {
      p_trip: trip,
      p_revision: revision,
    });
    if (!error) return Response.json(data);
    if (error.code === "40001" && revision !== null) continue;
    return failed(error, error.code === "42501" ? 403 : error.code === "40001" ? 409 : 400);
  }
  return Response.json({ error: "The trip changed. Retry with the latest plan." }, { status: 409 });
}

export const PATCH = POST;

// A deletion is recomputed from the exact snapshot the editor reviewed. Never
// accept a client-supplied replacement trip or silently rebase a decision.
async function changeTraveler(
  db: ReturnType<typeof database>,
  input: { id?: unknown; revision?: unknown; change?: unknown } | null,
) {
  const change = travelerAction.safeParse(input?.change).data;
  if (!input || typeof input.id !== "string" || !Number.isSafeInteger(input.revision) || !change)
    return Response.json({ error: "Check the traveler request." }, { status: 400 });
  const conflict = () =>
    Response.json(
      {
        error: "The trip or traveler link changed. Review the latest travelers before trying again.",
      },
      { status: 409 },
    );
  let id = "id" in change ? change.id : null;
  let trip: Trip | undefined;
  if (change.action === "delete" || change.action === "create") {
    const { data, error } = await db.rpc("itinit_load_trips");
    const row = !error && data.find((r: { trip: Trip }) => r.trip.id === input.id);
    if (!row) return Response.json({ error: "Trip edit access required." }, { status: 403 });
    if (row.revision !== input.revision) return conflict();
    try {
      const current = decodeTrip(row.trip);
      if (!validTravelerAccess(current, row.access)) return conflict();
      if (change.action === "delete") {
        if (row.access.linkedIds.includes(change.id))
          return Response.json({ error: "Unlink this traveler first." }, { status: 403 });
        trip = deleteTraveler(current, change.id, change.confirmBookings, row.access.linkedIds);
      } else {
        const guest = { ...newRow(current), name: change.name };
        id = guest.id;
        trip = mergeEdit(current, addTravelers(current, [guest]), current);
      }
    } catch (e) {
      return Response.json(
        { error: e instanceof Error ? e.message : "Check the traveler details." },
        { status: 400 },
      );
    }
  }
  const { data, error } =
    change.action === "assign"
      ? await db.rpc("itinit_assign_traveler", {
          p_id: input.id,
          p_revision: input.revision,
          p_traveler: change.id,
          p_account: change.account,
        })
      : await db.rpc("itinit_change_traveler", {
          p_id: input.id,
          p_revision: input.revision,
          p_action: change.action,
          p_traveler: id,
          p_from: change.action === "switch" ? change.from : null,
          p_trip: trip ?? null,
          p_confirm_bookings: change.action === "delete" && change.confirmBookings,
        });
  if (!error) return Response.json(data);
  if (error.code === "40001") return conflict();
  return failed(error, error.code === "42501" ? 403 : 400);
}
