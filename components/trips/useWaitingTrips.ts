import { useEffect, useEffectEvent } from "react";
import type { CloudTrip } from "@/lib/cloud";

/** Friends' changes wait in `incoming` until showing them disturbs nobody. */
export function useWaitingTrips(
  incoming: CloudTrip[] | undefined,
  waits: boolean,
  show: (incoming: CloudTrip[]) => void,
) {
  const ready = useEffectEvent(show);
  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- The wait ends when typing, dragging or saving does, wherever that is.
    if (incoming && !waits) ready(incoming);
  }, [incoming, waits]);
}
