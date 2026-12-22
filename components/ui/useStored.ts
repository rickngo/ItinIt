import { useSyncExternalStore } from "react";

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

function read(area: "local" | "session", key: string) {
  const name = area + ":" + key;
  let entry = entries.get(name);
  if (!entry) {
    try {
      entry = { value: storage(area).getItem(key), failed: false };
    } catch {
      // Device settings are optional.
      entry = empty;
    }
    entries.set(name, entry);
  }
  return entry;
}

const storage = (area: "local" | "session") => (area === "local" ? localStorage : sessionStorage);

/** A setting kept on this device. One that can't be saved still applies until the page reloads. */
export function useStored(key: string, area: "local" | "session" = "local") {
  const { value, failed } = useSyncExternalStore(
    subscribe,
    () => read(area, key),
    () => empty,
  );

  function save(update: Update) {
    const next = typeof update === "function" ? update(read(area, key).value) : update;
    let failed = false;
    try {
      if (next === null) storage(area).removeItem(key);
      else storage(area).setItem(key, next);
    } catch {
      failed = true;
    }
    entries.set(area + ":" + key, { value: next, failed });
    for (const listener of listeners) listener();
    return !failed;
  }

  return { value, failed, save };
}
