import { useCallback, useSyncExternalStore } from "react";
import { phoneQuery } from "../../planner/layout/workspaceLayout";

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

export const useTouchOnly = () => useMedia("(hover: none)");
export const usePhone = () => useMedia(phoneQuery);
export const useDarkDevice = () => useMedia("(prefers-color-scheme: dark)");
export const useWide = () => useMedia("(min-width: 851px)");
