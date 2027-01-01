import { type AccountId, idKinds } from "../model";
import { z } from "zod";
import { noteProblem } from "../problems";
import { browserClient } from "./client";

const signal = z.discriminatedUnion("event", [
  z.object({ event: z.literal("trip"), trip: idKinds.trip, revision: z.int().nullable() }),
  z.object({ event: z.literal("interest"), trip: idKinds.trip, activity: idKinds.activity.optional() }),
  z.object({ event: z.literal("photo") }),
]);
export type TripSignal = z.infer<typeof signal>;

export function watchTrips(accountId: AccountId, receive: (signal: TripSignal) => void, missed: () => void) {
  const db = browserClient();
  let stopped = false;
  let channel: ReturnType<typeof db.channel> | undefined;
  async function connect() {
    // Outside: Supabase refuses a channel without its own sign-in, and tries again.
    await db.realtime.setAuth().catch((e: unknown) => noteProblem("Live changes", e));
    if (stopped) return;
    channel = db.channel("itinit:" + accountId, { config: { private: true } });
    for (const event of ["trip", "interest", "photo"] as const)
      channel.on("broadcast", { event }, ({ payload }) => {
        const read = signal.safeParse({ ...payload, event });
        if (read.success) receive(read.data);
        else missed();
      });
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") missed();
    });
  }
  void connect();
  return () => {
    stopped = true;
    if (channel) void db.removeChannel(channel);
  };
}
