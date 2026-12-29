import type { useNotices } from "../header/useNotices";
import type { usePanelFocus } from "../panels/usePanelFocus";
import type { PlannerTab } from "../usePlanner";
import type { TripSaves } from "./useTripSaves";

/** What it takes to save something new, show where it went and say so. */
export type AfterSaving = {
  tab: PlannerTab;
  travelerId: string;
  panelFocus: ReturnType<typeof usePanelFocus>;
  commitEdit: TripSaves["commitEdit"];
  jump: (day: string, entry?: string) => void;
  report: ReturnType<typeof useNotices>["report"];
  setResult: (text: string, undoable?: boolean) => void;
};
