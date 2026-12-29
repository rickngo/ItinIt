import { useEffect, useEffectEvent } from "react";
import type { ListedTrip } from "@/lib/cloud";

export function useWaitingTrips(
  incoming: ListedTrip[] | undefined,
  waits: boolean,
  show: (incoming: ListedTrip[]) => void,
) {
  const ready = useEffectEvent(show);
  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- The wait ends when typing, dragging or saving does, wherever that is.
    if (incoming && !waits) ready(incoming);
  }, [incoming, waits]);
}
