import { useLayoutEffect, useMemo, useRef } from "react";

type Handlers = Record<string, ((...args: never[]) => unknown) | undefined>;

export function useSteady<T extends Handlers>(handlers: T): T {
  const latest = useRef(handlers);
  useLayoutEffect(() => {
    latest.current = handlers;
  });
  const present = JSON.stringify(Object.keys(handlers).filter((key) => handlers[key]));
  return useMemo(() => {
    const call = (key: string) => [key, (...args: never[]) => latest.current[key]?.(...args)];
    return Object.fromEntries((JSON.parse(present) as string[]).map(call)) as T;
  }, [present]);
}
