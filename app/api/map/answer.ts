import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { GoogleLimit } from "@/lib/map/google";
import { mapConfigured } from "@/lib/map/key";
import { mapLimitReached } from "@/lib/map/schema";
import { noteProblem } from "@/lib/problems";
import { open, read, refuse } from "../trips/answers";

const limitReached = () => refuse(429, mapLimitReached);

export const answering =
  <T>(asked: z.ZodType<T>, answer: (db: SupabaseClient, input: T) => Promise<unknown>) =>
  async (request: Request) => {
    if (!mapConfigured) return refuse(503, "The map isn’t set up.");
    const db = open(request);
    if (db instanceof Response) return db;
    const input = read(asked, await request.json().catch(() => null));
    if (!input) return refuse(400, "Check what was asked of the map.");
    try {
      return Response.json(await answer(db, input));
    } catch (error) {
      if (error instanceof GoogleLimit) return limitReached();
      noteProblem("Map", error);
      return refuse(502, "The map can’t be reached right now.");
    }
  };
