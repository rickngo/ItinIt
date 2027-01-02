import { type ActivityId, type TravelerId, type AgendaItem, type ItemDraft, type Trip } from "@/lib/model";
import type { Adding, ImportingMapList } from "../../adding/adding";
import type { useVisitEdits } from "../saving/useVisitEdits";
import type { DraftSender } from "./draftSender";
import type { panelOpeners } from "./panelOpeners";
import type { VisitEditor } from "./useVisitPanels";

export function addingTo({
  trip,
  items,
  travelerId,
  openers: { editorOf, openDraft },
  visits: { addQuick, move, saveItem },
  added,
  sender,
  mapList,
}: {
  trip: Trip;
  items: AgendaItem[];
  travelerId: TravelerId;
  openers: ReturnType<typeof panelOpeners>;
  visits: ReturnType<typeof useVisitEdits>;
  added: (ids: ActivityId[]) => void;
  sender: DraftSender;
  mapList: ImportingMapList;
}) {
  const entered = (initial: ItemDraft, base: Trip): VisitEditor => ({
    ...editorOf(initial, base),
    dirty: true,
  });
  const { send, pause } = sender;
  const nounOf = ({ category, date }: ItemDraft) =>
    category === "stay" ? "place to stay" : date ? "visit" : "activity";
  const adding: Adding = {
    trip,
    items,
    travelerId,
    mapList,
    plan: (id, day, time, parentId) => void move(id, day, time, parentId, "drag"),
    quick: (day, time, name, parentId) => void addQuick(day, time, name, parentId),
    save: (draft, base) =>
      void send(entered(draft, base), nounOf(draft), (editor, reopenWith) =>
        saveItem(draft, editor, {
          adjust: () => reopenWith({ open: "when" }),
          shown: draft.category === "stay" ? undefined : (id) => added([id]),
        }),
      ),
    openDetails: (draft, base, entered) => openDraft({ ...editorOf(draft, base), dirty: entered }),
    pause: (draft, base) => pause(entered(draft, base)),
  };

  return adding;
}
