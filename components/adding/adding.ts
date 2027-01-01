import { createContext, type ReactNode } from "react";
import type { ItemId, TravelerId, VisitId, AgendaItem, ItemDraft, Trip } from "@/lib/model";
import type { StayPlan, StayWindowName } from "../stays/stayPlan";
import type { LegDraft } from "../transport/transportDraft";
import type { TransportWindowName } from "../transport/useLegDraft";

export type StartedStay = { entered: boolean; name: string; plan: StayPlan; window?: StayWindowName };
export type StartedTransport = { entered: boolean; legs: LegDraft[]; window?: TransportWindowName };

/** Pasting takes the place of a window, which keeps what was entered in it. */
export type Pasting = { shown: boolean; start: () => void; show: (leave: () => void) => ReactNode };

export type Adding = {
  trip: Trip;
  items: AgendaItem[];
  travelerId: TravelerId;
  plan: (id: ItemId, day: string, time?: string, parentId?: VisitId) => void;
  quick: (day: string, time?: string, name?: string, parentId?: VisitId) => void;
  save: (draft: ItemDraft, base: Trip) => void;
  openDetails: (draft: ItemDraft, base: Trip, entered: boolean) => void;
  pause: (draft: ItemDraft, base: Trip) => void;
};

export const AddingTo = createContext<Adding | undefined>(undefined);
