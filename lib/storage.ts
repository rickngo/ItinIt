export type StorageArea = "local" | "session";

const open = (area: StorageArea) => (area === "local" ? localStorage : sessionStorage);

function attempt(action: () => void) {
  try {
    action();
    return true;
  } catch {
    return false;
  }
}

export function readStored(key: string, area: StorageArea = "local"): string | null {
  try {
    return open(area).getItem(key);
  } catch {
    return null;
  }
}

export function parseStored(text: string | null): unknown {
  try {
    return JSON.parse(text ?? "null");
  } catch {
    return null;
  }
}

export const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? { ...value } : {};

export const keepStored = (key: string, value: string, area: StorageArea = "local") =>
  attempt(() => open(area).setItem(key, value));

export const eraseStored = (key: string, area: StorageArea = "local") =>
  attempt(() => open(area).removeItem(key));

export function storedKeys(): string[] {
  try {
    return Object.keys(localStorage);
  } catch {
    return [];
  }
}

export const eraseDevice = () =>
  storedKeys()
    .filter((key) => key.startsWith("itinit."))
    .every((key) => eraseStored(key));
