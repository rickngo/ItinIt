import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { answerOf } from "../cloud/call";
import { noteProblem } from "../problems";
import { GoneFromGoogle, GoogleLimit } from "./google";

const atOnce = 8;

type MapRequestKind = "map" | "suggestions" | "search" | "place";

export const allowed = async (db: SupabaseClient, trip: string, kind: MapRequestKind, wanted = 1) =>
  z
    .int()
    .parse(await answerOf(db, "itinit_count_map_requests", { p_id: trip, p_kind: kind, p_wanted: wanted }));

export async function askGoogle<Asked, Answer>(
  db: SupabaseClient,
  trip: string,
  kind: MapRequestKind,
  problem: string,
  wanted: Asked[],
  ask: (one: Asked) => Promise<Answer>,
): Promise<{ answers: [Asked, Answer][]; limited: boolean; failed: boolean }> {
  const granted = wanted.length ? await allowed(db, trip, kind, wanted.length) : 0;
  const asked = wanted.slice(0, granted);
  const answers: [Asked, Answer][] = [];
  let limited = granted < wanted.length;
  let failed = false;
  for (let i = 0; i < asked.length && !limited; i += atOnce) {
    const turn = asked.slice(i, i + atOnce);
    const results = await Promise.allSettled(
      turn.map(async (one): Promise<[Asked, Answer]> => [one, await ask(one)]),
    );
    for (const result of results) {
      if (result.status === "fulfilled") answers.push(result.value);
      else if (result.reason instanceof GoogleLimit) limited = true;
      else {
        noteProblem(problem, result.reason);
        failed ||= !(result.reason instanceof GoneFromGoogle);
      }
    }
  }
  return { answers, limited, failed };
}
