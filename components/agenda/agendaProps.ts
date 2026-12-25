import type { Category, TravelClock, Trip } from "@/lib/model";
import type { Selection } from "../selection/selection";
import type { Palette } from "../ui/marks/CategoryColors";
import type { CardSettings } from "./cards/AgendaCard";
import type { AgendaSettings } from "./controls/AgendaSettings";
import type { DraftKind } from "./agendaDrag";
import type { OwnEdit } from "./motion/changedPlans";

export type AgendaProps = {
  selection?: Selection;
  trip: Trip;
  ownEdit?: OwnEdit;
  colors?: Palette;
  readOnly?: boolean;
  saving?: boolean;
  overview?: boolean;
  focusDay?: string;
  editingDay?: string;
  panelOpen?: boolean;
  settings?: AgendaSettings;
  cards?: CardSettings;
  interest?: Map<string, { name: string }[]>;
  now?: { day: string; time: string };
  onAnytime?: () => void;
  onTransport?: (day: string, time: string, from: string, to: string) => void;
  workspaceAgenda?: boolean;
  reveal?: { day: string; entry?: string; region?: string };
  onVisibleDay?: (day: string) => void;
  travelerId?: string;
  ownClock?: TravelClock;
  onEdit?: (id: string, day?: string) => void;
  selfId?: string;
  onEditSplit?: (id: string) => void;
  publicGroups?: Record<string, number>;
  onPublicGroup?: (id: string, group: number) => void;
  onAddDraft?: (kind: DraftKind, day: string, time: string, journeyId?: string) => void;
  onAdd?: (day: string, time?: string, category?: Category, parentId?: string, title?: string) => void;
  onQuick?: (day: string, time?: string, name?: string, parentId?: string) => void;
  onMove?: (id: string, day: string, time?: string, parentId?: string, origin?: "drag") => void;
  onResize?: (id: string, endTime: string) => void;
  onResizeStart?: (id: string, startTime: string) => void;
  onOpenDay?: (day: string) => void;
  onResizeSplit?: (id: string, time: string, edge: "start" | "end") => void;
  onMoveSplit?: (id: string, day: string, time: string) => void;
};

export type AgendaOptions = AgendaProps &
  Required<Pick<AgendaProps, "colors" | "readOnly" | "saving" | "overview" | "settings" | "cards">>;
