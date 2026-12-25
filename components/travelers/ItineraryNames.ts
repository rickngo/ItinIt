import { createContext, useContext } from "react";

export const ItineraryNames = createContext(new Map<string, string>());
export const useItineraryNames = () => useContext(ItineraryNames);
