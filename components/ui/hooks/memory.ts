import { useSyncExternalStore } from "react";

export function createMemory<T>() {
  const values = new Map<string, T>();
  const listeners = new Map<string, Set<() => void>>();
  return {
    read: (key: string) => values.get(key),
    write: (key: string, value: T) => {
      values.set(key, value);
      for (const changed of listeners.get(key) ?? []) changed();
    },
    subscribe: (key: string, changed: () => void) => {
      const heard = listeners.get(key) ?? new Set();
      listeners.set(key, heard.add(changed));
      return () => void heard.delete(changed);
    },
  };
}
export type Memory<T> = ReturnType<typeof createMemory<T>>;

export function useMemory<T>(memory: Memory<T>, key: string, initial: T) {
  const read = () => memory.read(key) ?? initial;
  const value = useSyncExternalStore(
    (changed) => memory.subscribe(key, changed),
    read,
    () => initial,
  );
  return [value, (changes: Partial<T>) => memory.write(key, { ...read(), ...changes })] as const;
}
