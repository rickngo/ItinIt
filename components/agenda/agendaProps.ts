import type { TravelClock, Trip } from "@/lib/model";
import type { Selection } from "../selection/selection";
import type { Palette } from "../ui/marks/CategoryColors";
import type { CardSettings } from "./cards/AgendaCard";
import type { AgendaSettings } from "./controls/AgendaSettings";
import type { DraftKind } from "./agendaDrag";
import type { WayThereOrBack } from "./days/suggestedTransport";
import type { OwnEdit } from "./motion/changedPlans";

/** What the board shows or scrolls to. The days themselves don’t depend on it. */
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
};

export type AgendaProps = AgendaView & {
  trip: Trip;
  colors?: Palette;
  readOnly?: boolean;
  overview?: boolean;
  settings?: AgendaSettings;
  cards?: CardSettings;
  interest?: Map<string, { name: string }[]>;
  now?: { day: string; time: string };
  onAnytime?: () => void;
  onStays?: () => void;
  onEarlier?: () => void;
  onTransport?: (day: string, time: string, from: string, to: string) => void;
  workspaceAgenda?: boolean;
  travelerId?: string;
  ownClock?: TravelClock;
  onEdit?: (id: string, day?: string) => void;
  selfId?: string;
  onEditSeparatePlans?: (id: string) => void;
  publicGroups?: Record<string, number>;
  onPublicGroup?: (id: string, group: number) => void;
  onAddDraft?: (kind: DraftKind, day: string, time: string, transportId?: string) => void;
  onCloseWay?: (way: WayThereOrBack) => void;
  onAddStay?: (day: string) => void;
  onQuick?: (day: string, time?: string, name?: string, parentId?: string) => void;
  onMove?: (id: string, day: string, time?: string, parentId?: string, origin?: "drag") => void;
  onResize?: (id: string, endTime: string) => void;
  onResizeStart?: (id: string, startTime: string) => void;
  onPlanSeparately?: (id: string) => void;
  onAddOptions?: (id: string) => void;
  onKeepQuick?: (id: string) => void;
  onRemove?: (id: string) => void;
  onOpenDay?: (day: string) => void;
  onResizeSeparatePlans?: (id: string, time: string, edge: "start" | "end") => void;
  onMoveSeparatePlans?: (id: string, day: string, time: string) => void;
};

export type AgendaOptions = Omit<AgendaProps, keyof AgendaView> &
  Required<Pick<AgendaProps, "colors" | "readOnly" | "overview" | "settings" | "cards">>;
