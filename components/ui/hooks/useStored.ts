import { useSyncExternalStore } from "react";
import { eraseStored, keepStored, readStored, type StorageArea } from "@/lib/storage";

type Change = (current: string | null) => string | null;
type Kept = { value: string | null; unsaved: Change[] };

const empty: Kept = { value: null, unsaved: [] };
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
    kept = { value: readStored(key, area), unsaved: [] };
    values.set(name, kept);
  }
  return kept;
}

export function useStored(key: string, area: StorageArea = "local") {
  const { value, unsaved } = useSyncExternalStore(
    subscribe,
    () => read(area, key),
    () => empty,
  );

  function keep(value: string | null, unsaved: Change[]) {
    const next = unsaved.reduce((stored, change) => change(stored), readStored(key, area));
    const saved = next === null ? eraseStored(key, area) : keepStored(key, next, area);
    values.set(area + ":" + key, { value, unsaved: saved ? [] : unsaved });
    for (const listener of listeners) listener();
    return saved;
  }
  function change(update: Change) {
    const now = read(area, key);
    return keep(update(now.value), [...now.unsaved, update]);
  }

  return {
    value,
    failed: unsaved.length > 0,
    change,
    save: (next: string | null) => keep(next, [() => next]),
    retry: () => {
      const now = read(area, key);
      return keep(now.value, now.unsaved);
    },
  };
}
