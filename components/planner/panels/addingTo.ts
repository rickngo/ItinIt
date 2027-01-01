import {
  type ActivityId,
  type ItemId,
  type TravelerId,
  type AgendaItem,
  type Stay,
  type ItemDraft,
  type Trip,
  leadPlaceToStay,
} from "@/lib/model";
import { saveStay } from "@/lib/planning";
import type { Adding, StartedTransport, StartedStay } from "../../adding/adding";
import { message } from "../../ui/message";
import type { useNotices } from "../header/useNotices";
import type { NewPlans } from "../saving/newPlans";
import type { useVisitEdits } from "../saving/useVisitEdits";
import type { PlannerTab } from "../usePage";
import type { panelOpeners } from "./panelOpeners";
import type { usePanelFocus } from "./usePanelFocus";
import type { useVisitPanels, VisitEditor } from "./useVisitPanels";
import { firstOf, sure } from "@/lib/sure";

export function addingTo({
  trip,
  items,
  travelerId,
  tab,
  panels,
  panelFocus,
  openers: { openDraft },
  visits: { addQuick, changeStay, move, saveItem },
  plans: { saveNewStay, saveNewTransport },
  report,
  added,
  paused,
}: {
  trip: Trip;
  items: AgendaItem[];
  travelerId: TravelerId;
  tab: PlannerTab;
  panels: ReturnType<typeof useVisitPanels>;
  panelFocus: ReturnType<typeof usePanelFocus>;
  openers: ReturnType<typeof panelOpeners>;
  visits: ReturnType<typeof useVisitEdits>;
  plans: NewPlans;
  report: ReturnType<typeof useNotices>["report"];
  added: (id: ActivityId) => void;
  paused: (id: ItemId) => void;
}) {
  const editorOf = (initial: ItemDraft, base: Trip): VisitEditor => ({
    kind: "item",
    initial,
    base,
    fresh: true,
    dirty: true,
    travelerId,
    fromAgenda: tab === "agenda",
  });
  async function send(
    draft: VisitEditor,
    noun: string,
    save: (editor: VisitEditor, reopenWith: (changes: Partial<VisitEditor>) => void) => Promise<unknown>,
  ) {
    const editor = panels.keep(draft);
    let reopened = draft;
    try {
      const saved = await save(editor, (changes) => {
        reopened = { ...draft, ...changes };
      });
      if (saved !== false) return;
      panels.sent(editor);
      openDraft(reopened);
    } catch (e) {
      panelFocus.focusNext("retry");
      panels.update(editor, {
        failed: true,
        problem: message(e, `Couldn’t save this ${noun}. Try again.`),
      });
    }
  }
  function pause(draft: VisitEditor) {
    paused(panels.keep(draft).initial.id);
  }
  const nounOf = ({ category, date }: ItemDraft) =>
    category === "stay" ? "place to stay" : date ? "visit" : "activity";
  const adding: Adding = {
    trip,
    items,
    travelerId,
    plan: (id, day, time, parentId) => void move(id, day, time, parentId, "drag"),
    quick: (day, time, name, parentId) => void addQuick(day, time, name, parentId),
    save: (draft, base) =>
      void send(editorOf(draft, base), nounOf(draft), (editor, reopenWith) =>
        saveItem(draft, editor, {
          adjust: () => reopenWith({ open: "when" }),
          shown: draft.category === "stay" ? undefined : added,
        }),
      ),
    openDetails: (draft, base, entered) => openDraft({ ...editorOf(draft, base), dirty: entered }),
    pause: (draft, base) => pause(editorOf(draft, base)),
  };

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
    { entered, legs, window }: StartedTransport,
  ): VisitEditor => ({
    ...editor,
    dirty: entered,
    initial: { ...editor.initial, date: firstOf(legs).start.date || editor.initial.date },
    transport: { legs, open: window },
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
    adding,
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
