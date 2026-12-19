import { createContext, useContext } from "react";

// Display labels never become editable trip records, including in form drafts.
export const ItineraryNames = createContext(new Map<string, string>());
export const useItineraryNames = () => useContext(ItineraryNames);
