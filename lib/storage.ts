// Everything the app keeps on the device or in the tab. A browser can block or empty it, so nothing
// may depend on it: a read then finds nothing, and a write says that it failed.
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

export const keepStored = (key: string, value: string, area: StorageArea = "local") =>
  attempt(() => open(area).setItem(key, value));

export const eraseStored = (key: string, area: StorageArea = "local") =>
  attempt(() => open(area).removeItem(key));

export const eraseDevice = () =>
  attempt(() => {
    for (const key of Object.keys(localStorage)) if (key.startsWith("itinit.")) localStorage.removeItem(key);
  });
