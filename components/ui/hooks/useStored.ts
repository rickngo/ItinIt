import { useSyncExternalStore } from "react";
import { eraseStored, keepStored, readStored, type StorageArea } from "@/lib/storage";

type Kept = { value: string | null; failed: boolean };
type Update = string | null | ((current: string | null) => string | null);

const empty: Kept = { value: null, failed: false };
const values = new Map<string, Kept>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function read(area: StorageArea, key: string) {
  const name = area + ":" + key;
  let kept = values.get(name);
  if (!kept) {
    kept = { value: readStored(key, area), failed: false };
    values.set(name, kept);
  }
  return kept;
}

export function useStored(key: string, area: StorageArea = "local") {
  const { value, failed } = useSyncExternalStore(
    subscribe,
    () => read(area, key),
    () => empty,
  );

  function save(update: Update) {
    const next = typeof update === "function" ? update(read(area, key).value) : update;
    const failed = !(next === null ? eraseStored(key, area) : keepStored(key, next, area));
    values.set(area + ":" + key, { value: next, failed });
    for (const listener of listeners) listener();
    return !failed;
  }

  return { value, failed, save };
}
