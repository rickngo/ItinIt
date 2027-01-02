import { eraseStored, keepStored, readStored } from "./storage";

export type DeviceCopy<Kept> = Kept & { savedAt: string };

export function deviceCopy<Kept extends object>(key: string, decode: (value: unknown) => DeviceCopy<Kept>) {
  const erase = () => void eraseStored(key);
  return {
    keep: (kept: Kept) => {
      const copy: DeviceCopy<Kept> = { ...kept, savedAt: new Date().toISOString() };
      if (!keepStored(key, JSON.stringify(copy))) erase();
    },
    erase,
    read: () => {
      try {
        return decode(JSON.parse(readStored(key) ?? "null"));
      } catch {
        return null;
      }
    },
  };
}
