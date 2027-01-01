import { asId, type TransportId, type ItemId, type ActivityId } from "@/lib/model";
import { useRef, useState } from "react";
import { useWhenReady } from "../../ui/hooks/useWhenReady";
import { useListener } from "../../ui/hooks/useListener";
import {
  focusActivity,
  focusBefore,
  focusCard,
  focusIsLost,
  focusTransport,
  focusResume,
  focusSave,
  focusStay,
  focusVisitField,
  stayTrigger,
  type StayTrigger,
} from "../pageFocus";
import type { PlannerTab } from "../usePage";
import type { useVisitPanels, VisitEditor } from "./useVisitPanels";

type FocusTarget =
  | "resume"
  | "visit"
  | "retry"
  | { transport: TransportId | undefined }
  | { card: ItemId }
  | { added: ItemId; night?: string }
  | { activity: ActivityId; visit?: ItemId }
  | { stay: StayTrigger | undefined };

function moveFocus(target: FocusTarget) {
  if (target === "resume") focusResume();
  else if (target === "visit") focusVisitField();
  else if (target === "retry") {
    if (focusIsLost()) focusSave();
  } else if ("transport" in target) focusTransport(target.transport);
  else if ("card" in target) focusCard(target.card);
  else if ("added" in target) {
    if (focusIsLost()) focusCard(target.added, target.night);
  } else if ("activity" in target) focusActivity(target.activity, target.visit);
  else focusStay(target.stay);
}

export function usePanelFocus({
  tab,
  busy,
  asking,
  panels,
  sideOpen,
}: {
  tab: PlannerTab;
  busy: boolean;
  asking: boolean;
  panels: ReturnType<typeof useVisitPanels>;
  sideOpen: boolean;
}) {
  const [next, setNext] = useState<{ target: FocusTarget }>();
  const moved = useRef(next);
  const openedStay = useRef<StayTrigger>(undefined);
  const canMove = (target: FocusTarget) => {
    if (target === "retry") return !busy;
    return typeof target === "string" || !(busy || panels.active || asking);
  };
  useWhenReady(next && canMove(next.target) && next, (asked) => {
    if (moved.current === asked) return;
    moved.current = asked;
    moveFocus(asked.target);
  });
  const beforePanel = useRef<HTMLElement | null>(null);
  const panelWasOpen = useRef(false);
  useListener("document", "focusin", (event) => {
    const target = event.target as HTMLElement;
    if (!target.closest(".activity-panel, dialog, [popover]")) beforePanel.current = target;
  });
  useWhenReady(sideOpen, () => {
    panelWasOpen.current = true;
  });
  useWhenReady(!sideOpen && !busy, () => {
    if (!panelWasOpen.current) return;
    panelWasOpen.current = false;
    focusBefore(beforePanel.current);
  });

  function leave({ initial, fresh }: VisitEditor, activityId?: ActivityId) {
    if (tab === "transport" && initial.category === "transport") focusNext({ transport: asId(initial.id) });
    else if (tab === "agenda" && initial.kind === "visit" && !fresh) focusNext({ card: initial.id });
    else if (tab === "stay" && initial.category === "stay") leaveStay();
    else if (activityId) focusNext({ activity: activityId, visit: fresh ? undefined : initial.id });
  }
  const focusNext = (target: FocusTarget) => setNext({ target });
  const leaveStay = () => focusNext({ stay: openedStay.current });
  return {
    leave,
    leaveStay,
    rememberStay: (target: Element) => {
      openedStay.current = stayTrigger(target) ?? openedStay.current;
    },
    focusNext,
  };
}
