import { type AccountId, idKinds } from "../model";
import { z } from "zod";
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
  void db.realtime.setAuth().then(() => {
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
  });
  return () => {
    stopped = true;
    if (channel) void db.removeChannel(channel);
  };
}
