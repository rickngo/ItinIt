import { useMemo } from "react";
import type { z } from "zod";
import { parseStored } from "@/lib/storage";
import { useStored } from "./useStored";

function readPreference<T>(text: string | null, schema: z.ZodType<T>, initial: T) {
  const read = schema.safeParse(parseStored(text));
  return read.success ? read.data : initial;
}

export function usePreference<T>(key: string, schema: z.ZodType<T>, initial: T) {
  const stored = useStored(key);
  const value = useMemo(() => readPreference(stored.value, schema, initial), [stored.value, schema, initial]);
  return {
    value,
    save: (next: T) => stored.save(JSON.stringify(next)),
    change: (update: (now: T) => T) =>
      stored.change((text) => JSON.stringify(update(readPreference(text, schema, initial)))),
    retry: stored.retry,
    error: stored.failed,
  };
}
