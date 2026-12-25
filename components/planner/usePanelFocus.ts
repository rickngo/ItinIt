import { useEffect, useRef } from "react";
import {
  closeOpenPanel,
  focusActivity,
  focusBefore,
  focusCard,
  focusJourney,
  focusResume,
  focusSave,
  focusStay,
  focusVisitField,
  stayTrigger,
  type StayTrigger,
} from "./pageFocus";
import type { PlannerTab } from "./usePlanner";
import type { useVisitPanels, VisitEditor } from "./useVisitPanels";

type FocusTarget = "resume" | "visit" | "retry" | { journeyId?: string };

export function usePanelFocus({
  tab,
  busy,
  asking,
  panels,
  sideOpen,
  selecting,
}: {
  tab: PlannerTab;
  busy: boolean;
  asking: boolean;
  panels: ReturnType<typeof useVisitPanels>;
  sideOpen: boolean;
  selecting: boolean;
}) {
  const next = useRef<FocusTarget | null>(null);
  const openedStay = useRef<StayTrigger>(undefined);
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented && !selecting) closeOpenPanel();
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [selecting]);
  useEffect(() => {
    const target = next.current;
    if (!target) return;
    // A question and disabled journey rows can outlive the next animation frame.
    if (typeof target === "object" && (busy || panels.active || asking)) return;
    // Wait for React to re-enable submit after a failed write.
    if (target === "retry" && busy) return;
    next.current = null;
    if (typeof target === "object") focusJourney(target.journeyId);
    else if (target === "resume") focusResume();
    else if (target === "visit") focusVisitField();
    else if (document.activeElement === document.body) focusSave();
  }, [panels.active, busy, asking]);
  const beforePanel = useRef<HTMLElement | null>(null);
  const panelWasOpen = useRef(false);
  useEffect(() => {
    const remember = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest(".activity-panel, dialog, [popover]")) beforePanel.current = target;
    };
    document.addEventListener("focusin", remember);
    return () => document.removeEventListener("focusin", remember);
  }, []);
  useEffect(() => {
    if (sideOpen) {
      panelWasOpen.current = true;
      return;
    }
    if (!panelWasOpen.current || busy) return;
    panelWasOpen.current = false;
    // Two frames, so that a panel's own choice of focus wins.
    requestAnimationFrame(() => requestAnimationFrame(() => focusBefore(beforePanel.current)));
  }, [sideOpen, busy]);

  function leave({ initial, fresh }: VisitEditor, activityId?: string) {
    if (tab === "transport" && initial.category === "transport") next.current = { journeyId: initial.id };
    else if (tab === "agenda" && initial.kind === "visit" && !fresh)
      requestAnimationFrame(() => focusCard(initial.id));
    else if (tab === "hotel" && initial.category === "hotel") leaveStay();
    else if (activityId)
      requestAnimationFrame(() => focusActivity(activityId, fresh ? undefined : initial.id));
  }
  function leaveStay() {
    const trigger = openedStay.current;
    requestAnimationFrame(() => focusStay(trigger));
  }
  return {
    leave,
    leaveStay,
    rememberStay: (target: Element) => {
      openedStay.current = stayTrigger(target) ?? openedStay.current;
    },
    focusNext: (target: FocusTarget) => {
      next.current = target;
    },
  };
}
