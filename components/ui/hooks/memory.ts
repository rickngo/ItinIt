import { useSyncExternalStore } from "react";

/** Choices that outlive the part of the page they belong to, until the page is loaded again. */
export function createMemory<T>() {
  const values = new Map<string, T>();
  const listeners = new Set<() => void>();
  return {
    read: (key: string) => values.get(key),
    write: (key: string, value: T) => {
      values.set(key, value);
      for (const changed of listeners) changed();
    },
    subscribe: (changed: () => void) => {
      listeners.add(changed);
      return () => void listeners.delete(changed);
    },
  };
}
export type Memory<T> = ReturnType<typeof createMemory<T>>;

export function useMemory<T>(memory: Memory<T>, key: string, initial: T) {
  const read = () => memory.read(key) ?? initial;
  const value = useSyncExternalStore(memory.subscribe, read, () => initial);
  return [value, (changes: Partial<T>) => memory.write(key, { ...read(), ...changes })] as const;
}
