import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { noteProblem } from "../problems";
import { call } from "./call";
import { cloudConfigured, supabaseKey, supabaseUrl } from "./config";
import { limitedFetch } from "./limitedFetch";
import { ConnectionError, databaseMessage, TripAccessError } from "./errors";

/** Milliseconds that the server may take before the traveler can try again. */
export const answerLimit = 30_000;

let client: SupabaseClient | undefined;
export function browserClient() {
  if (!cloudConfigured) throw new Error("Connect Supabase to enable Google sign-in and sharing.");
  return (client ??= createClient(supabaseUrl, supabaseKey, {
    auth: { flowType: "pkce" },
    global: { fetch: limitedFetch(answerLimit) },
  }));
}

type Failure = { code?: string; message: string };

/** The client reports a request that got no answer with status 0. */
export function failure(error: Failure, status?: number) {
  noteProblem("Database", error);
  return status === 0
    ? new ConnectionError({ cause: error })
    : new Error(databaseMessage(error), { cause: error });
}

export async function rpc<T>(name: string, answer: z.ZodType<T>, args?: Record<string, unknown>): Promise<T> {
  const { data, error, status } = await call(browserClient(), name, args);
  if (error) throw error.code === "42501" && args ? new TripAccessError() : failure(error, status);
  const read = answer.safeParse(data);
  if (!read.success) throw new Error("The answer from the server could not be read.", { cause: read.error });
  return read.data;
}
