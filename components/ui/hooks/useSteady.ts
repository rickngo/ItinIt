import { useLayoutEffect, useState } from "react";
import { useSame } from "./useSame";

type Handlers = Record<string, ((...args: never[]) => unknown) | undefined>;

function steadyCalls<T extends Handlers>(first: T) {
  let latest = first;
  const calls = Object.fromEntries(
    Object.keys(first).map((key) => [key, (...args: never[]) => latest[key]?.(...args)]),
  );
  return {
    follow: (next: T) => {
      latest = next;
    },
    of: (handlers: T) =>
      Object.fromEntries(
        Object.entries(handlers).map(([key, handler]) => [key, handler && (calls[key] ?? handler)]),
      ) as T,
  };
}

/**
 * Handlers that stay the same functions and always do the latest thing.
 * Only for what happens after a click or a drag, never for what is drawn.
 */
export function useSteady<T extends Handlers>(handlers: T): T {
  const [steady] = useState(() => steadyCalls(handlers));
  useLayoutEffect(() => {
    steady.follow(handlers);
  });
  return useSame(steady.of(handlers));
}
