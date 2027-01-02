import { z } from "zod";
import { accountId, travelerId } from "./ids";
import { text } from "./schema";

export const accountName = z.object({
  first: z.string().min(1),
  last: z.string(),
  preferred: z.string(),
  name: z.string().min(1),
  revision: z.number().int().nonnegative(),
});

export type AccountName = z.infer<typeof accountName>;

const label = z.object({ id: travelerId, name: z.string().min(1), initial: z.string() });

const member = z.object({
  id: accountId,
  name: z.string().min(1),
  email: z.string(),
  travelerId: travelerId.nullable(),
});

export const workspaceIdentity = z.object({
  automatic: z.boolean(),
  labels: z.array(label),
  members: z.array(member).optional(),
  clockTraveler: travelerId.nullish(),
});

export type WorkspaceIdentity = z.infer<typeof workspaceIdentity>;

export const travelerAccess = z.object({
  selfId: travelerId.nullable(),
  linkedIds: z.array(travelerId),
  prompt: z.boolean(),
});

export type TravelerAccess = z.infer<typeof travelerAccess>;

export const travelerAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("dismiss") }),
  z.object({ action: z.literal("assign"), id: travelerId, account: accountId }),
  z.object({ action: z.literal("claim"), id: travelerId }),
  z.object({ action: z.literal("switch"), id: travelerId, from: travelerId }),
  z.object({ action: z.literal("unlink"), id: travelerId }),
  z.object({ action: z.literal("create"), name: text.trim().min(1) }),
  z.object({ action: z.literal("delete"), id: travelerId, confirmBookings: z.boolean() }),
]);

export type TravelerAction = z.infer<typeof travelerAction>;
