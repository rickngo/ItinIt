import { createClient } from "@supabase/supabase-js";
import { cloudConfigured, supabaseKey, supabaseUrl } from "@/lib/cloud";
import { decodeTrip, isTrip } from "@/lib/model";
import { EditConflict, mergeEdit } from "@/lib/planning";

export async function POST(request: Request) {
  if (!cloudConfigured)
    return Response.json(
      { error: "Cloud storage is not configured." },
      { status: 503 },
    );
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer "))
    return Response.json(
      { error: "Sign in to save this trip." },
      { status: 401 },
    );
  const input = await request.json().catch(() => null);
  if (
    !input ||
    !isTrip(input.trip) ||
    (input.revision !== null &&
      (!isTrip(input.base) || input.base.id !== input.trip.id))
  ) {
    return Response.json(
      { error: "Invalid edit. Check the trip and activity references." },
      { status: 400 },
    );
  }
  const db = createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: { headers: { Authorization: authorization } },
  });
  for (let attempt = 0; attempt < 3; attempt++) {
    let revision = null;
    let trip = input.trip;
    if (input.revision !== null) {
      const { data: rows, error } = await db.rpc("itinit_load_trips");
      if (error)
        return Response.json({ error: error.message }, { status: 403 });
      const latest = rows.find(
        (row: { trip: { id: string } }) => row.trip.id === trip.id,
      );
      if (!latest)
        return Response.json(
          { error: "Trip access required." },
          { status: 403 },
        );
      try {
        trip = mergeEdit(input.base, trip, decodeTrip(latest.trip));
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
    return Response.json(
      { error: error.message },
      {
        status:
          error.code === "42501" ? 403 : error.code === "40001" ? 409 : 400,
      },
    );
  }
  return Response.json(
    { error: "The trip changed. Retry with the latest plan." },
    { status: 409 },
  );
}
