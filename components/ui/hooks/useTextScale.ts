import { useSyncExternalStore } from "react";
import { watchPage } from "./useResize";

const normalSize = 16;

export const readTextScale = () =>
  parseFloat(getComputedStyle(document.documentElement).fontSize) / normalSize;

export const useTextScale = () => useSyncExternalStore(watchPage, readTextScale, () => 1);
