import { createContext } from "react";
import type { AgendaItem, ItemDraft, Trip } from "@/lib/model";

export type Adding = {
  trip: Trip;
  entries: AgendaItem[];
  travelerId: string;
  plan: (id: string, day: string, time?: string, parentId?: string) => void;
  quick: (day: string, time?: string, name?: string, parentId?: string) => void;
  save: (draft: ItemDraft, base: Trip) => void;
  openDetails: (draft: ItemDraft, base: Trip, entered: boolean) => void;
  pause: (draft: ItemDraft, base: Trip) => void;
};

export const AddingTo = createContext<Adding | undefined>(undefined);
