import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { message } from "../message";

/** What a part of the page needs when it opens. An answer that comes after a newer one is ignored. */
export function useLoaded<T>(load: () => Promise<T>, active = true) {
  const [state, show] = useState<{ value?: T; error?: string }>({});
  const latest = useRef(0);
  async function ask() {
    const request = ++latest.current;
    const answer = await load().then(
      (value) => ({ value }),
      (e: unknown) => ({ error: message(e) }),
    );
    if (request === latest.current) show(answer);
  }
  const start = useEffectEvent(ask);
  const drop = useCallback(() => void latest.current++, []);
  useEffect(() => {
    if (!active) return;
    void start();
    return drop;
  }, [active, drop]);
  return {
    ...state,
    set: (value: T) => {
      drop();
      show({ value });
    },
    again: () => {
      show({});
      void ask();
    },
  };
}
