import type { PostgrestSingleResponse, SupabaseClient } from "@supabase/supabase-js";
import type { DatabaseFunctions } from "./functions";

export type FunctionName = keyof DatabaseFunctions;
/** What a function takes. One that takes nothing can go without. */
export type Takes<Name extends FunctionName> =
  Record<string, never> extends DatabaseFunctions[Name]
    ? [args?: DatabaseFunctions[Name]]
    : [args: DatabaseFunctions[Name]];

/** The client calls every answer "any". Whoever reads one checks it first. */
export const call = async <Name extends FunctionName>(
  db: SupabaseClient,
  name: Name,
  ...[args]: Takes<Name>
): Promise<PostgrestSingleResponse<unknown>> => db.rpc(name, args);
