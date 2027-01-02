import type {
  PlacedActivity,
  SeparatePlansId,
  ItemId,
  TravelerId,
  VisitId,
  TransportId,
  TravelClock,
  Trip,
} from "@/lib/model";
import type { Selection } from "../selection/selection";
import type { Palette } from "../ui/marks/CategoryColors";
import type { CardSettings } from "./cards/AgendaCard";
import type { AgendaSettings } from "./controls/AgendaSettings";
import type { DraftKind } from "./agendaDrag";
import type { placementPreview } from "./agendaPreview";
import type { WayThereOrBack } from "./days/suggestedTransport";
import type { OwnEdit } from "./motion/changedPlans";

export type AgendaView = {
  ownEdit?: OwnEdit;
  selection?: Selection;
  saving?: boolean;
  unsavedDetails?: boolean;
  focusDay?: string;
  editingDay?: string;
  panelOpen?: boolean;
  reveal?: { day: string; item?: string; region?: string };
  onVisibleDay?: (day: string) => void;
  onDaysShown?: (days: string[]) => void;
};

export type AgendaProps = AgendaView & {
  trip: Trip;
  colors?: Palette;
  readOnly?: boolean;
  overview?: boolean;
  settings?: AgendaSettings;
  cards?: CardSettings;
  interest?: Map<string, { name: string }[]>;
  dayColors?: Map<string, string>;
  now?: { day: string; time: string };
  onAnytime?: () => void;
  onStays?: () => void;
  onEarlier?: () => void;
  onTransport?: (day: string, time: string, from: string, to: string) => void;
  workspaceAgenda?: boolean;
  travelerId?: TravelerId;
  ownClock?: TravelClock;
  onEdit?: (id: ItemId, day?: string) => void;
  selfId?: TravelerId;
  onEditSeparatePlans?: (id: SeparatePlansId) => void;
  publicGroups?: Record<string, number>;
  onPublicGroup?: (id: SeparatePlansId, group: number) => void;
  onAddDraft?: (kind: DraftKind, day: string, time: string, transportId?: TransportId) => void;
  onCloseWay?: (way: WayThereOrBack) => void;
  onAddStay?: (day: string) => void;
  onQuick?: (day: string, time?: string, name?: string, parentId?: VisitId) => void;
  onMove?: (id: ItemId, day: string, time?: string, parentId?: VisitId, origin?: "drag") => void;
  onResize?: (id: ItemId, endTime: string) => void;
  onResizeStart?: (id: ItemId, startTime: string) => void;
  onPlanSeparately?: (id: PlacedActivity["id"]) => void;
  onAddOptions?: (id: PlacedActivity["id"]) => void;
  onKeepQuick?: (id: PlacedActivity["id"]) => void;
  onRemove?: (id: ItemId) => void;
  onOpenDay?: (day: string) => void;
  onResizeSeparatePlans?: (id: SeparatePlansId, time: string, edge: "start" | "end") => void;
  previewPlacement?: typeof placementPreview;
  onMoveSeparatePlans?: (id: SeparatePlansId, day: string, time: string) => void;
};

export type AgendaOptions = Omit<AgendaProps, keyof AgendaView> &
  Required<Pick<AgendaProps, "colors" | "readOnly" | "overview" | "settings" | "cards">>;
