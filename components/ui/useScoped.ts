import { type SetStateAction, useCallback, useState } from "react";

/** State that starts over when `scope` changes, before anything is drawn with the old value. */
export function useScoped<T>(scope: string, initial: T) {
  const [state, setState] = useState({ scope, value: initial });
  if (state.scope !== scope) setState({ scope, value: initial });
  const set = useCallback((next: SetStateAction<T>) => {
    setState((current) => ({
      ...current,
      value: typeof next === "function" ? (next as (value: T) => T)(current.value) : next,
    }));
  }, []);
  return [state.scope === scope ? state.value : initial, set] as const;
}
