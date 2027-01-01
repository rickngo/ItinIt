import { createContext, use, useLayoutEffect } from "react";

export const Typing = createContext<(typing: boolean) => void>(() => {});

export function useTyping(dirty: boolean) {
  const tell = use(Typing);
  // Outside: A browser can go back right after a key, before React's other effects run.
  useLayoutEffect(() => {
    if (!dirty) return;
    tell(true);
    return () => tell(false);
  }, [dirty, tell]);
}
