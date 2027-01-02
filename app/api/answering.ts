import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Refused } from "@/lib/cloud/call";
import { cloudConfigured } from "@/lib/cloud/config";
import { databaseMessage, SignInError } from "@/lib/cloud/errors";
import { requestDatabase } from "@/lib/cloud/server";
import { TRIP_FORMAT } from "@/lib/model";
import { noteProblem } from "@/lib/problems";

const older = z.object({ schemaVersion: z.number().lt(TRIP_FORMAT) });
const olderApp = z.union([older, z.object({ trip: older })]);

export const refuse = (status: number, error: string) => Response.json({ error }, { status });

export function failed({ error, status: answered }: Refused, status: number) {
  if (answered === 401) return refuse(401, new SignInError().message);
  noteProblem("Request", error);
  return refuse(error.code === "42501" ? 403 : status, databaseMessage(error));
}

export function read<T>(schema: z.ZodType<T>, value: unknown) {
  try {
    return schema.safeParse(value).data;
  } catch {
    return undefined;
  }
}

export const answering =
  <T>(asked: z.ZodType<T>, invalid: string, answer: (db: SupabaseClient, input: T) => Promise<Response>) =>
  async (request: Request) => {
    if (!cloudConfigured) return refuse(503, "Cloud storage is not configured.");
    const authorization = request.headers.get("authorization");
    if (!authorization?.startsWith("Bearer ")) return refuse(401, new SignInError().message);
    const body: unknown = await request.json().catch(() => null);
    if (olderApp.safeParse(body).success)
      return refuse(400, "ItinIt was updated. Reload the page, then make this change again.");
    const input = read(asked, body);
    return input ? answer(requestDatabase(authorization), input) : refuse(400, invalid);
  };
