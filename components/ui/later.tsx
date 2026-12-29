"use client";

import { type ComponentType, type ReactNode, useSyncExternalStore } from "react";
import { usePreload } from "./hooks/usePreload";

export type Problem = { error: unknown; retry: () => void };

/** A part of the page whose code loads by itself. Once loaded, it shows without a pause. */
export function later<Props extends object>(
  load: () => Promise<ComponentType<Props>>,
  { waiting, problem }: { waiting?: ReactNode; problem: (problem: Problem, props: Props) => ReactNode },
) {
  let shown: { Loaded?: ComponentType<Props>; error?: unknown } = {};
  let loading: Promise<void> | undefined;
  const listeners = new Set<() => void>();
  function show(next: typeof shown) {
    shown = next;
    listeners.forEach((listener) => listener());
  }
  const preload = () =>
    (loading ??= load().then(
      (Loaded) => show({ Loaded }),
      (error: unknown) => {
        loading = undefined;
        show({ error });
      },
    ));
  const retry = () => {
    show({});
    void preload();
  };
  const listen = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  const latest = () => shown;

  function Later(props: Props) {
    const { Loaded, error } = useSyncExternalStore(listen, latest, latest);
    usePreload(preload);
    if (Loaded) return <Loaded {...props} />;
    return error ? problem({ error, retry }, props) : waiting;
  }
  return Object.assign(Later, { preload });
}
