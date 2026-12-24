import type { Category, TravelClock, Trip } from "@/lib/model";
import type { Selection } from "../selection/selection";
import type { Palette } from "../ui/CategoryColors";
import type { CardSettings } from "./AgendaCard";
import type { AgendaSettings } from "./AgendaSettings";
import type { DraftKind } from "./agendaDrag";

export type AgendaProps = {
  selection?: Selection;
  trip: Trip;
  colors?: Palette;
  readOnly?: boolean;
  saving?: boolean;
  overview?: boolean;
  focusDay?: string;
  editingDay?: string;
  /** Whether a side panel covers the last days. */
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
  /** The owner’s clock, on a view link that doesn’t say who travels. */
  ownClock?: TravelClock;
  onEdit?: (id: string) => void;
  selfId?: string;
  onEditSplit?: (id: string) => void;
  publicGroups?: Record<string, number>;
  onPublicGroup?: (id: string, group: number) => void;
  onAddDraft?: (kind: DraftKind, day: string, time: string, journeyId?: string) => void;
  onAdd?: (day: string, time?: string, category?: Category, parentId?: string, title?: string) => void;
  /** Adds a quick item with this name, or opens one to be named. */
  onQuick?: (day: string, time?: string, name?: string, parentId?: string) => void;
  onMove?: (id: string, day: string, time?: string, parentId?: string, origin?: "drag") => void;
  onResize?: (id: string, endTime: string) => void;
  onResizeStart?: (id: string, startTime: string) => void;
  /** Opens one day from its heading, where several are too narrow to read. */
  onOpenDay?: (day: string) => void;
  onResizeSplit?: (id: string, endTime: string) => void;
};

/** The same, once what was left out has its usual value. */
export type AgendaOptions = AgendaProps &
  Required<Pick<AgendaProps, "colors" | "readOnly" | "saving" | "overview" | "settings" | "cards">>;
