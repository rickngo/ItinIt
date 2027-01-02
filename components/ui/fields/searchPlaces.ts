import { z } from "zod";
import type { Place, PlaceKind } from "@/lib/model";

const answered = z.array(
  z.object({
    name: z.string(),
    area: z.string(),
    zones: z.array(z.string()),
    airport: z.literal(true).optional(),
  }),
);

export async function searchPlaces(
  query: string,
  kind: PlaceKind,
  signal?: AbortSignal,
): Promise<Place[] | undefined> {
  try {
    const answer = await fetch("/api/places?" + new URLSearchParams({ q: query, kind }).toString(), {
      signal,
    });
    return answer.ok ? answered.parse(await answer.json()) : undefined;
  } catch {
    return undefined;
  }
}
