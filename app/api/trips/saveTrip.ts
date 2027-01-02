import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { call } from "@/lib/cloud/call";
import { decodeTrip, idKinds } from "@/lib/model";
import { type TripChange, tripChange } from "@/lib/planning";
import { answering, failed } from "../answering";
import { tripRequest } from "./answers";

const newTrip = z.object({ trip: z.unknown().transform(decodeTrip), self: idKinds.traveler.optional() });
const oneChange = tripRequest.extend({ change: tripChange, exact: z.boolean().optional() });
const edit = z.union([oneChange, newTrip]);

export const saveChange = (
  db: SupabaseClient,
  id: string,
  revision: number,
  change: TripChange,
  exact = false,
) => call(db, "itinit_save_change", { p_id: id, p_revision: revision, p_change: change, p_exact: exact });

export const POST = answering(
  edit,
  "Invalid edit. Check the trip and activity references.",
  async (db, input) => {
    const saved =
      "change" in input
        ? await saveChange(db, input.id, input.revision, input.change, input.exact)
        : await call(db, "itinit_create_trip", { p_trip: input.trip, p_self: input.self });
    return saved.error ? failed(saved, saved.error.code === "40001" ? 409 : 400) : Response.json(saved.data);
  },
);
