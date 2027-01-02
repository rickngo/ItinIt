import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { RefusedCall } from "@/lib/cloud/call";
import { GoogleLimit } from "@/lib/map/google";
import { mapConfigured } from "@/lib/map/key";
import { mapLimitReached } from "@/lib/map/schema";
import { noteProblem } from "@/lib/problems";
import { answering, failed, refuse } from "../answering";

export const answeringMap = <T>(
  asked: z.ZodType<T>,
  answer: (db: SupabaseClient, input: T) => Promise<unknown>,
) =>
  answering(asked, "Check what was asked of the map.", async (db, input) => {
    if (!mapConfigured) return refuse(503, "The map isn’t set up.");
    try {
      return Response.json(await answer(db, input));
    } catch (error) {
      if (error instanceof GoogleLimit) return refuse(429, mapLimitReached);
      if (error instanceof RefusedCall) return failed(error.refused, 502);
      noteProblem("Map", error);
      return refuse(502, "The map can’t be reached right now.");
    }
  });
