import { useSyncExternalStore } from "react";

const never = () => () => {};

export const useOnDevice = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
