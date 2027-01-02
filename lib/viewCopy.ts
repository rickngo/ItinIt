import { z } from "zod";
import { deviceCopy } from "./deviceCopy";

const stored = z.object({ token: z.string(), savedAt: z.string(), itinerary: z.unknown() });
type Kept = { token: string; itinerary: unknown };

const copy = deviceCopy<Kept>("itinit.view.v1", (value) => stored.parse(value));

export const { keep: keepViewCopy, erase: eraseViewCopy } = copy;

export function readViewCopy(token: string | undefined) {
  const kept = copy.read();
  return kept?.token === token ? kept : null;
}
