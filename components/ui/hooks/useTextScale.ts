import { useSyncExternalStore } from "react";
import { watchPage } from "./useResize";

const normalSize = 16;

/** How many times larger than normal the browser’s text is. */
export const readTextScale = () =>
  parseFloat(getComputedStyle(document.documentElement).fontSize) / normalSize;

export const useTextScale = () => useSyncExternalStore(watchPage, readTextScale, () => 1);
