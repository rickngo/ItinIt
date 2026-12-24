import { useMemo } from "react";
import type { z } from "zod";
import { useStored } from "./useStored";

/** Settings kept on this device. Until there are any, or when they can't be read, `initial` applies. */
export function usePreference<T>(key: string, schema: z.ZodType<T>, initial: T) {
  const stored = useStored(key);
  const value = useMemo(() => {
    try {
      return schema.parse(JSON.parse(stored.value ?? "null"));
    } catch {
      return initial;
    }
  }, [stored.value, schema, initial]);
  return { value, save: (next: T) => stored.save(JSON.stringify(next)), error: stored.failed };
}
