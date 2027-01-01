import type { PostgrestError, PostgrestSingleResponse } from "@supabase/supabase-js";
import { z } from "zod";
import { cloudConfigured } from "@/lib/cloud/config";
import { databaseMessage, SignInError } from "@/lib/cloud/errors";
import { requestDatabase } from "@/lib/cloud/server";
import { decodeTrip, idKinds } from "@/lib/model";
import { noteProblem } from "@/lib/problems";

export const savedTrip = z
  .object({
    trip: z.unknown().transform(decodeTrip),
    revision: z.int(),
    access: z.object({ linkedIds: z.array(idKinds.traveler) }),
  })
  .nullable();

export const refuse = (status: number, error: string) => Response.json({ error }, { status });

export function damaged(id: string) {
  noteProblem("Trip " + id, "It can’t be read");
  return refuse(422, "This trip is damaged.");
}

export type Refused = Pick<PostgrestSingleResponse<unknown>, "status"> & { error: PostgrestError };
export const unavailable = () => refuse(403, "Trip access required.");

export function failed({ error, status: answered }: Refused, status: number) {
  if (answered === 401) return refuse(401, new SignInError().message);
  noteProblem("Trip request", error);
  return refuse(error.code === "42501" ? 403 : status, databaseMessage(error));
}

export function read<T>(schema: z.ZodType<T>, value: unknown) {
  try {
    return schema.safeParse(value).data;
  } catch {
    return undefined;
  }
}

export function open(request: Request) {
  if (!cloudConfigured) return refuse(503, "Cloud storage is not configured.");
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return refuse(401, "Sign in to save this trip.");
  return requestDatabase(authorization);
}
