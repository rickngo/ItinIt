import type { PostgrestSingleResponse, SupabaseClient } from "@supabase/supabase-js";
import type { DatabaseFunctions } from "./functions";

export type FunctionName = keyof DatabaseFunctions;
export type Takes<Name extends FunctionName> =
  Record<string, never> extends DatabaseFunctions[Name]
    ? [args?: DatabaseFunctions[Name]]
    : [args: DatabaseFunctions[Name]];

// Outside: Supabase types every answer as any.
export const call = async <Name extends FunctionName>(
  db: SupabaseClient,
  name: Name,
  ...[args]: Takes<Name>
): Promise<PostgrestSingleResponse<unknown>> => db.rpc(name, args);
