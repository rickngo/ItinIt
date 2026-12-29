import { useSyncExternalStore } from "react";

const never = () => () => {};

/** The server can't read this device, so the first render goes without. */
export const useOnDevice = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
