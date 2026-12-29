import { z } from "zod";
import { decodeCloudTrip, type Account, type CloudTrip } from "./cloud";
import { eraseStored, keepStored, readStored } from "./storage";

const key = "itinit.offline.v1";
const stored = z.object({
  account: z.object({ id: z.string(), email: z.string() }),
  savedAt: z.string(),
  entry: z.unknown(),
});
export type OfflineCopy = {
  account: Pick<Account, "id" | "email">;
  savedAt: string;
  // eslint-disable-next-line no-restricted-syntax -- Copies already on devices use this name.
  entry: CloudTrip;
};

export function keepOffline({ id, email }: Account, cloudTrip: CloudTrip) {
  if (cloudTrip.trouble) return;
  const copy = JSON.stringify({
    account: { id, email },
    savedAt: new Date().toISOString(),
    entry: cloudTrip,
  });
  if (!keepStored(key, copy)) eraseOffline();
}

export const eraseOffline = () => void eraseStored(key);

export function readOffline(): OfflineCopy | null {
  try {
    const copy = stored.parse(JSON.parse(readStored(key) ?? "null"));
    return { ...copy, entry: decodeCloudTrip(copy.entry) };
  } catch {
    return null;
  }
}
