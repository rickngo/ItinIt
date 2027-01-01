import { createClient, isAuthRetryableFetchError, type SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { noteProblem } from "../problems";
import { call } from "./call";
import { cloudConfigured, supabaseKey, supabaseUrl } from "./config";
import { limitedFetch } from "./limitedFetch";
import { ConnectionError, databaseMessage, SignInError, TripAccessError } from "./errors";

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

/** A device whose clock is wrong keeps using a sign-in that has ended, so a refused one is renewed once. */
export async function signedInCall<T extends { status: number }>(ask: () => PromiseLike<T>): Promise<T> {
  const answer = await ask();
  if (answer.status !== 401) return answer;
  const { error } = await browserClient().auth.refreshSession();
  if (error)
    throw isAuthRetryableFetchError(error)
      ? new ConnectionError({ cause: error })
      : new SignInError({ cause: error });
  const again = await ask();
  if (again.status === 401) throw new SignInError();
  return again;
}

export const askDatabase = (name: string, args?: Record<string, unknown>) =>
  signedInCall(() => call(browserClient(), name, args));

export async function rpc<Answer extends z.ZodType>(
  name: string,
  answer: Answer,
  args?: Record<string, unknown>,
): Promise<z.output<Answer>> {
  const { data, error, status } = await askDatabase(name, args);
  if (error) throw error.code === "42501" && args?.p_id ? new TripAccessError() : failure(error, status);
  const read = answer.safeParse(data);
  if (!read.success) throw new Error("The answer from the server could not be read.", { cause: read.error });
  return read.data;
}
