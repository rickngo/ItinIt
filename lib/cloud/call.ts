import type { PostgrestSingleResponse, SupabaseClient } from "@supabase/supabase-js";

/** The client calls every answer "any". Whoever reads one checks it first. */
export const call = async (
  db: SupabaseClient,
  name: string,
  args?: Record<string, unknown>,
): Promise<PostgrestSingleResponse<unknown>> => db.rpc(name, args);
