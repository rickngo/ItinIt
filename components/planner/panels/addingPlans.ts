import { leadPlaceToStay, type Stay, type Trip } from "@/lib/model";
import { saveStay } from "@/lib/planning";
import { firstOf, sure } from "@/lib/sure";
import type { StartedStay, StartedTransport } from "../../adding/adding";
import type { useNotices } from "../header/useNotices";
import type { NewPlans } from "../saving/newPlans";
import type { useVisitEdits } from "../saving/useVisitEdits";
import type { PlannerTab } from "../usePage";
import type { DraftSender } from "./draftSender";
import type { panelOpeners } from "./panelOpeners";
import type { usePanelFocus } from "./usePanelFocus";
import type { VisitEditor } from "./useVisitPanels";

export function addingPlans({
  tab,
  panelFocus,
  openDraft,
  changeStay,
  plans: { saveNewStay, saveNewTransport },
  report,
  sender: { send, pause },
}: {
  tab: PlannerTab;
  panelFocus: ReturnType<typeof usePanelFocus>;
  openDraft: ReturnType<typeof panelOpeners>["openDraft"];
  changeStay: ReturnType<typeof useVisitEdits>["changeStay"];
  plans: NewPlans;
  report: ReturnType<typeof useNotices>["report"];
  sender: DraftSender;
}) {
  const stayEditor = (editor: VisitEditor, { entered, name, plan, window }: StartedStay): VisitEditor => ({
    ...editor,
    dirty: entered,
    initial: {
      ...editor.initial,
      title: name,
      date: plan.stay.checkIn || editor.initial.date,
      activityId: plan.added.length ? undefined : leadPlaceToStay(plan.stay),
    },
    stay: { plan, open: window },
  });
  const transportEditor = (
    editor: VisitEditor,
    { entered, legs, legId, window }: StartedTransport,
  ): VisitEditor => ({
    ...editor,
    dirty: entered,
    initial: { ...editor.initial, date: firstOf(legs).start.date || editor.initial.date },
    transport: { legs, legId, open: window },
  });
  async function extend(stay: Stay, base: Trip, day: string): Promise<void> {
    try {
      await changeStay(saveStay(base, stay), base, stay.id, {
        day,
        afterShown: () => {
          if (tab === "stay") panelFocus.focusNext({ stay: { stay: stay.id, day } });
          else panelFocus.focusNext({ added: stay.id, night: day });
        },
      });
    } catch (e) {
      report("extend this stay", e, () => extend(stay, base, day));
    }
  }
  return {
    addingStay: (editor: VisitEditor) => ({
      extend: (stay: Stay) => void extend(stay, editor.base, sure(editor.initial.date)),
      save: (stay: StartedStay) =>
        void send(stayEditor(editor, stay), "stay", (kept) => saveNewStay(kept, stay.plan)),
      openDetails: (stay: StartedStay) => openDraft(stayEditor(editor, stay)),
      pause: (stay: StartedStay) => pause(stayEditor(editor, stay)),
    }),
    addingTransport: (editor: VisitEditor) => ({
      save: (transport: StartedTransport) =>
        void send(transportEditor(editor, transport), "transport", (kept, reopenWith) =>
          saveNewTransport(kept, transport.legs, (legId) =>
            reopenWith({ transport: { legs: transport.legs, legId, open: "when" } }),
          ),
        ),
      openDetails: (transport: StartedTransport) => openDraft(transportEditor(editor, transport)),
      pause: (transport: StartedTransport) => pause(transportEditor(editor, transport)),
    }),
  };
}
