import { useCallback, useSyncExternalStore } from "react";
import { compactWidth } from "../planner/workspaceLayout";

function useMedia(query: string) {
  const subscribe = useCallback(
    (changed: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Whether the screen is worked with a finger alone, whatever its size. */
export const useTouchOnly = () => useMedia("(hover: none)");
/** Whether the page is as narrow as a phone. */
export const usePhone = () => useMedia(`(max-width: ${compactWidth}px)`);
