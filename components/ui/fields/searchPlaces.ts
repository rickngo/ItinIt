import { z } from "zod";
import type { Place } from "@/lib/model";

const answered = z.array(z.object({ name: z.string(), area: z.string(), zones: z.array(z.string()) }));

/** Answers nothing when the search failed. */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[] | undefined> {
  try {
    const answer = await fetch("/api/places?q=" + encodeURIComponent(query), { signal });
    return answer.ok ? answered.parse(await answer.json()) : undefined;
  } catch {
    return undefined;
  }
}
