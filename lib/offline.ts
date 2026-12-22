import { z } from "zod";
import { decodeCloudTrip, type Account, type CloudTrip } from "./cloud";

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
  try {
    localStorage.setItem(
      key,
      JSON.stringify({ account: { id, email }, savedAt: new Date().toISOString(), entry }),
    );
  } catch {
    // Storage is full or blocked. Never leave another trip's copy in its place.
    eraseOffline();
  }
}

export function eraseOffline() {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing can have been stored either.
  }
}

export function readOffline(): OfflineCopy | null {
  try {
    const copy = stored.parse(JSON.parse(localStorage.getItem(key) ?? "null"));
    return { ...copy, entry: decodeCloudTrip(copy.entry) };
  } catch {
    return null;
  }
}
