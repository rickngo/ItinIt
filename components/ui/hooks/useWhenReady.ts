import { useEffect, useEffectEvent } from "react";

export function useWhenReady<T>(value: T | undefined | null | false | "", run: (value: T) => void) {
  const ready = useEffectEvent(run);
  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- What it waits for can end anywhere, such as on the server.
    if (value) ready(value);
  }, [value]);
}
