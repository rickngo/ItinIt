import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { cloudConfigured, supabaseKey, supabaseUrl } from "./config";
import { ConnectionError, databaseMessage, TripAccessError } from "./errors";

let client: SupabaseClient | undefined;
export function browserClient() {
  if (!cloudConfigured) throw new Error("Connect Supabase to enable Google sign-in and sharing.");
  return (client ??= createClient(supabaseUrl, supabaseKey, {
    auth: { flowType: "pkce" },
  }));
}

type Failure = { code?: string; message: string };

/** The client reports a request that got no answer with status 0. */
export function failure(error: Failure, status?: number) {
  console.error(error);
  return status === 0
    ? new ConnectionError({ cause: error })
    : new Error(databaseMessage(error), { cause: error });
}

/** Call a database function. Its answer has to fit `answer`. */
export async function rpc<T>(name: string, answer: z.ZodType<T>, args?: Record<string, unknown>): Promise<T> {
  const { data, error, status } = await browserClient().rpc(name, args);
  if (error) throw error.code === "42501" && args ? new TripAccessError() : failure(error, status);
  const read = answer.safeParse(data);
  if (!read.success) throw new Error("The answer from the server could not be read.", { cause: read.error });
  return read.data;
}
