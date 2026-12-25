import { z } from "zod";
import { browserClient } from "./client";

const signal = z.discriminatedUnion("event", [
  z.object({ event: z.literal("trip"), trip: z.string(), revision: z.int().nullable() }),
  z.object({ event: z.literal("interest"), trip: z.string() }),
  z.object({ event: z.literal("photo") }),
]);
export type TripSignal = z.infer<typeof signal>;

/**
 * Listen on the account's own private topic. The database addresses signals to
 * current trip members, so a signal only says what to load. `connected` runs on
 * every (re)connection, since anything sent in between was missed.
 */
export function watchTrips(accountId: string, receive: (signal: TripSignal) => void, connected: () => void) {
  const db = browserClient();
  let stopped = false;
  let channel: ReturnType<typeof db.channel> | undefined;
  void db.realtime.setAuth().then(() => {
    if (stopped) return;
    channel = db.channel("itinit:" + accountId, { config: { private: true } });
    for (const event of ["trip", "interest", "photo"] as const)
      channel.on("broadcast", { event }, ({ payload }) => receive(signal.parse({ ...payload, event })));
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") connected();
    });
  });
  return () => {
    stopped = true;
    if (channel) void db.removeChannel(channel);
  };
}
