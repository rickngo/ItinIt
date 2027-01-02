import type { PostgrestError, PostgrestSingleResponse, SupabaseClient } from "@supabase/supabase-js";
import type { DatabaseFunctions } from "./functions";

export type FunctionName = keyof DatabaseFunctions;
export type Takes<Name extends FunctionName> =
  Record<string, never> extends DatabaseFunctions[Name]
    ? [args?: DatabaseFunctions[Name]]
    : [args: DatabaseFunctions[Name]];
export type Refused = Pick<PostgrestSingleResponse<unknown>, "status"> & { error: PostgrestError };

export class RefusedCall extends Error {
  constructor(readonly refused: Refused) {
    super(refused.error.message);
    this.name = "RefusedCall";
  }
}

// Outside: Supabase types every answer as any.
export const call = async <Name extends FunctionName>(
  db: SupabaseClient,
  name: Name,
  ...[args]: Takes<Name>
): Promise<PostgrestSingleResponse<unknown>> => db.rpc(name, args);

export async function answerOf<Name extends FunctionName>(
  db: SupabaseClient,
  name: Name,
  ...args: Takes<Name>
): Promise<unknown> {
  const answer = await call(db, name, ...args);
  if (answer.error) throw new RefusedCall(answer);
  return answer.data;
}
