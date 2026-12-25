import { z } from "zod";
import { decodeCloudTrip, type Account, type CloudTrip } from "./cloud";
import { eraseStored, keepStored, readStored } from "./storage";

// One trip per device, for reading while traveling. It holds booking details, so
// it is erased on sign-out and as soon as a load shows the trip is gone.
const key = "itinit.offline.v1";
const stored = z.object({
  account: z.object({ id: z.string(), email: z.string() }),
  savedAt: z.string(),
  entry: z.unknown(),
});
export type OfflineCopy = {
  account: Pick<Account, "id" | "email">;
  savedAt: string;
  entry: CloudTrip;
};

export function keepOffline({ id, email }: Account, entry: CloudTrip) {
  const copy = JSON.stringify({ account: { id, email }, savedAt: new Date().toISOString(), entry });
  // When storage is full, never leave another trip's copy in its place.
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
