import type { AgendaItem, Trip } from "@/lib/model";
import type { useAgendaSettings } from "../../agenda/controls/AgendaSettings";
import type { Overlay } from "../dialogs/overlay";
import type { useNotices } from "../header/useNotices";
import type { panelOpeners } from "../panels/panelOpeners";
import type { useVisitPanels } from "../panels/useVisitPanels";
import type { Page } from "../usePage";
import type { useTripView } from "../useTripView";
import type { placementNotice } from "./placementNotice";
import type { KeepChange } from "./useKeepChange";
import type { TripSaves } from "./useTripSaves";

export type EditParts = {
  trip: Trip;
  items: AgendaItem[];
  names: ReturnType<typeof useTripView>;
  page: Page;
  agenda: ReturnType<typeof useAgendaSettings>;
  panels: ReturnType<typeof useVisitPanels>;
  saves: TripSaves;
  notices: ReturnType<typeof useNotices>;
  open: (overlay: Overlay | null) => void;
  openers: ReturnType<typeof panelOpeners>;
};

export type EditContext = EditParts & { keepChange: KeepChange; words: ReturnType<typeof placementNotice> };
