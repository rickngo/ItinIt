import { createContext } from "react";

export type MapLook = "light" | "dark";
export const MapLookNow = createContext<MapLook>("light");
