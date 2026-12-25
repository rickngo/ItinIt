import { useSyncExternalStore } from "react";
import { eraseStored, keepStored, readStored, type StorageArea } from "@/lib/storage";

type Entry = { value: string | null; failed: boolean };
type Update = string | null | ((current: string | null) => string | null);

const empty: Entry = { value: null, failed: false };
// Read once, so another tab's choices don't move this one.
const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function read(area: StorageArea, key: string) {
  const name = area + ":" + key;
  let entry = entries.get(name);
  if (!entry) {
    entry = { value: readStored(key, area), failed: false };
    entries.set(name, entry);
  }
  return entry;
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
    entries.set(area + ":" + key, { value: next, failed });
    for (const listener of listeners) listener();
    return !failed;
  }

  return { value, failed, save };
}
