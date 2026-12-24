import { useCallback, useSyncExternalStore } from "react";
import { phoneQuery } from "../planner/workspaceLayout";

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
/** Whether the page has the phone layout. */
export const usePhone = () => useMedia(phoneQuery);
/** Whether a page still shows beside an open panel. */
export const useWide = () => useMedia("(min-width: 851px)");
