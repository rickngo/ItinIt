import { createClient, isAuthRetryableFetchError, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { noteProblem } from "../problems";
import { call, type FunctionName, type Takes } from "./call";
import { cloudConfigured, supabaseKey, supabaseUrl } from "./config";
import { limitedFetch } from "./limitedFetch";
import { ConnectionError, databaseMessage, SignInError, TripAccessError } from "./errors";

const answerLimit = 30_000;

let client: SupabaseClient | undefined;
export function browserClient() {
  if (!cloudConfigured) throw new Error("Connect Supabase to enable Google sign-in and sharing.");
  return (client ??= createClient(supabaseUrl, supabaseKey, {
    auth: { flowType: "pkce" },
    global: { fetch: limitedFetch(answerLimit) },
  }));
}

type Failure = { code?: string; message: string };

// Outside: Supabase reports a request that got no answer with status 0.
export function failure(error: Failure, status?: number) {
  noteProblem("Database", error);
  return status === 0
    ? new ConnectionError({ cause: error })
    : new Error(databaseMessage(error), { cause: error });
}

// Outside: Supabase keeps using a sign-in that has ended on a device whose clock is wrong.
async function signedInCall<T extends { status: number }>(ask: () => PromiseLike<T>): Promise<T> {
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

async function send(path: string, method: "POST" | "PATCH" | "DELETE", body: unknown) {
  const {
    data: { session },
    error,
  } = await browserClient().auth.getSession();
  if (error) throw failure(error, error.status);
  if (!session) throw new SignInError();
  return fetch(path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + session.access_token,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(answerLimit),
  }).catch((cause: unknown) => {
    throw new ConnectionError({ cause });
  });
}

const refusal = z.object({ error: z.string() });

export async function askApp(...request: Parameters<typeof send>) {
  const response = await signedInCall(() => send(...request));
  // Outside: A host that is down answers with a page instead.
  const body: unknown = await response.json().catch((cause: unknown) => {
    if (cause instanceof SyntaxError) return {};
    throw new ConnectionError({ cause });
  });
  if (response.status === 403) throw new TripAccessError();
  return { ok: response.ok, status: response.status, body, problem: refusal.safeParse(body).data?.error };
}

export const askDatabase = <Name extends FunctionName>(name: Name, ...args: Takes<Name>) =>
  signedInCall(() => call(browserClient(), name, ...args));

export async function rpc<Name extends FunctionName, Answer extends z.ZodType>(
  name: Name,
  answer: Answer,
  ...args: Takes<Name>
): Promise<z.output<Answer>> {
  const { data, error, status } = await askDatabase(name, ...args);
  const aboutTrip = !!args[0] && "p_id" in args[0];
  if (error) throw error.code === "42501" && aboutTrip ? new TripAccessError() : failure(error, status);
  const read = answer.safeParse(data);
  if (!read.success) throw new Error("The answer from the server could not be read.", { cause: read.error });
  return read.data;
}
