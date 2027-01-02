import { createContext } from "react";

export const FeedbackNow = createContext<{ open: () => void; sent: boolean; phone: boolean } | null>(null);
