import { useEffect, useRef, useState } from "react";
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
  | { transport: string | undefined }
  | { card: string }
  | { added: string; night?: string }
  | { activity: string; visit?: string }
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
  const next = useRef<FocusTarget | null>(null);
  const [asked, askAgain] = useState(0);
  const openedStay = useRef<StayTrigger>(undefined);
  useEffect(() => {
    const target = next.current;
    if (!target) return;
    /* eslint-disable react-you-might-not-need-an-effect/no-event-handler -- What gets the focus is switched off until the save is drawn. */
    if (typeof target === "object" && (busy || panels.active || asking)) return;
    if (target === "retry" && busy) return;
    /* eslint-enable react-you-might-not-need-an-effect/no-event-handler */
    next.current = null;
    moveFocus(target);
  }, [panels.active, panels.panel, busy, asking, asked]);
  const beforePanel = useRef<HTMLElement | null>(null);
  const panelWasOpen = useRef(false);
  useListener("document", "focusin", (event) => {
    const target = event.target as HTMLElement;
    if (!target.closest(".activity-panel, dialog, [popover]")) beforePanel.current = target;
  });
  useEffect(() => {
    /* eslint-disable react-you-might-not-need-an-effect/no-event-handler -- The panel must be gone before what was behind it can get the focus. */
    if (sideOpen) {
      panelWasOpen.current = true;
      return;
    }
    if (!panelWasOpen.current || busy) return;
    /* eslint-enable react-you-might-not-need-an-effect/no-event-handler */
    panelWasOpen.current = false;
    focusBefore(beforePanel.current);
  }, [sideOpen, busy]);

  function leave({ initial, fresh }: VisitEditor, activityId?: string) {
    if (tab === "transport" && initial.category === "transport") next.current = { transport: initial.id };
    else if (tab === "agenda" && initial.kind === "visit" && !fresh) next.current = { card: initial.id };
    else if (tab === "stay" && initial.category === "stay") leaveStay();
    else if (activityId) next.current = { activity: activityId, visit: fresh ? undefined : initial.id };
  }
  function focusNext(target: FocusTarget) {
    next.current = target;
    askAgain((times) => times + 1);
  }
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
