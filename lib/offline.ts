import { z } from "zod";
import { idKinds } from "./model";
import { decodeCloudTrip, type Account, type CloudTrip } from "./cloud";
import { eraseStored, keepStored, readStored } from "./storage";

const key = "itinit.offline.v1";
const stored = z.object({
  account: z.object({ id: idKinds.account, email: z.string() }),
  savedAt: z.string(),
  cloudTrip: z.unknown(),
});
export type OfflineCopy = {
  account: Pick<Account, "id" | "email">;
  savedAt: string;
  cloudTrip: CloudTrip;
};

export function keepOffline({ id, email }: Account, cloudTrip: CloudTrip) {
  if (cloudTrip.trouble) return;
  const copy = JSON.stringify({
    account: { id, email },
    savedAt: new Date().toISOString(),
    cloudTrip,
  });
  if (!keepStored(key, copy)) eraseOffline();
}

export const eraseOffline = () => void eraseStored(key);

export function readOffline(): OfflineCopy | null {
  try {
    const copy = stored.parse(JSON.parse(readStored(key) ?? "null"));
    return { ...copy, cloudTrip: decodeCloudTrip(copy.cloudTrip) };
  } catch {
    return null;
  }
}
