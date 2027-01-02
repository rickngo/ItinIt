import { createContext, type Dispatch, type ReactNode, type SetStateAction } from "react";
import type { ItemId, LegId, TravelerId, VisitId, AgendaItem, ItemDraft, Trip } from "@/lib/model";
import type { StayPlan, StayWindowName } from "../stays/stayPlan";
import type { LegDraft } from "../transport/transportDraft";
import type { TransportWindowName } from "../transport/useLegDraft";
import type { FoundPlace, MapListImport } from "./mapList/mapListImport";

export type StartedStay = { entered: boolean; name: string; plan: StayPlan; window?: StayWindowName };
export type StartedTransport = {
  entered: boolean;
  legs: LegDraft[];
  legId?: LegId;
  window?: TransportWindowName;
};

export type Pasting = { shown: boolean; start: () => void; show: (leave: () => void) => ReactNode };

export type ImportingMapList = {
  current: MapListImport;
  change: Dispatch<SetStateAction<MapListImport>>;
  add: (places: FoundPlace[], base: Trip) => void;
};

export type Adding = {
  trip: Trip;
  items: AgendaItem[];
  travelerId: TravelerId;
  mapList: ImportingMapList;
  plan: (id: ItemId, day: string, time?: string, parentId?: VisitId) => void;
  quick: (day: string, time?: string, name?: string, parentId?: VisitId) => void;
  save: (draft: ItemDraft, base: Trip) => void;
  openDetails: (draft: ItemDraft, base: Trip, entered: boolean) => void;
  pause: (draft: ItemDraft, base: Trip) => void;
};

export const AddingTo = createContext<Adding | undefined>(undefined);
