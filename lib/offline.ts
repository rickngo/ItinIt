import { z } from "zod";
import { idKinds } from "./model";
import { decodeCloudTrip, type Account, type CloudTrip } from "./cloud";
import { deviceCopy, type DeviceCopy } from "./deviceCopy";

const stored = z.object({
  account: z.object({ id: idKinds.account, email: z.string() }),
  savedAt: z.string(),
  cloudTrip: z.unknown().transform(decodeCloudTrip),
});
type Kept = { account: Pick<Account, "id" | "email">; cloudTrip: CloudTrip };
export type OfflineCopy = DeviceCopy<Kept>;

const copy = deviceCopy<Kept>("itinit.offline.v1", (value) => stored.parse(value));

export function keepOffline({ id, email }: Account, cloudTrip: CloudTrip) {
  if (!cloudTrip.trouble) copy.keep({ account: { id, email }, cloudTrip });
}

export const { erase: eraseOffline, read: readOffline } = copy;
