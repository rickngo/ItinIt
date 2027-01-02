import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { call } from "../cloud/call";
import { noteProblem } from "../problems";
import { GoogleLimit } from "./google";

const atOnce = 8;

type MapRequestKind = "map" | "suggestions" | "search" | "place";

export async function allowed(db: SupabaseClient, kind: MapRequestKind, wanted = 1): Promise<number> {
  const { data, error } = await call(db, "itinit_count_map_requests", { p_kind: kind, p_wanted: wanted });
  if (error) throw error;
  return z.int().parse(data);
}

export async function askGoogle<Asked, Answer>(
  db: SupabaseClient,
  kind: MapRequestKind,
  problem: string,
  wanted: Asked[],
  ask: (one: Asked) => Promise<Answer>,
): Promise<{ answers: [Asked, Answer][]; limited: boolean }> {
  const granted = wanted.length ? await allowed(db, kind, wanted.length) : 0;
  const asked = wanted.slice(0, granted);
  const answers: [Asked, Answer][] = [];
  let limited = granted < wanted.length;
  for (let i = 0; i < asked.length && !limited; i += atOnce) {
    const turn = asked.slice(i, i + atOnce);
    const results = await Promise.allSettled(
      turn.map(async (one): Promise<[Asked, Answer]> => [one, await ask(one)]),
    );
    for (const result of results) {
      if (result.status === "fulfilled") answers.push(result.value);
      else if (result.reason instanceof GoogleLimit) limited = true;
      else noteProblem(problem, result.reason);
    }
  }
  return { answers, limited };
}
