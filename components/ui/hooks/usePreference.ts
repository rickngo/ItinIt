import { useMemo } from "react";
import type { z } from "zod";
import { parseStored } from "@/lib/storage";
import { useStored } from "./useStored";

export function usePreference<T>(key: string, schema: z.ZodType<T>, initial: T) {
  const stored = useStored(key);
  const value = useMemo(() => {
    const read = schema.safeParse(parseStored(stored.value));
    return read.success ? read.data : initial;
  }, [stored.value, schema, initial]);
  return { value, save: (next: T) => stored.save(JSON.stringify(next)), error: stored.failed };
}
