import { useEffect, useEffectEvent } from "react";

/** Does something once there is a value for it and the page is drawn, such as moving the focus after a save. */
export function useWhenReady<T>(value: T | undefined | null | false | "", run: (value: T) => void) {
  const ready = useEffectEvent(run);
  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- What it waits for can end anywhere, such as on the server.
    if (value) ready(value);
  }, [value]);
}
