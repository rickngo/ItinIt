import { type ItemDraft, type AgendaItem, type Trip, type SavedMode, dayOf } from "@/lib/model";
import { agendaItems } from "@/lib/model";
import { commitmentName } from "@/lib/editQuestions";
import { applyItem, deleteItem, deleteMode, saveMode, shareOutside } from "@/lib/planning";
import type { EditContext } from "./editContext";

export function savedVisits({
  trip,
  names: { travelerId },
  page: { jump, tab },
  agenda,
  panels,
  saves: { persist, settle },
  notices: { forget, report, setResult },
  keepChange,
  words: { attendanceNotice, placement },
}: EditContext) {
  const changeVisit = async (
    item: ItemDraft,
    base: Trip,
    { afterShown, reopen }: { afterShown?: () => void; reopen?: () => void } = {},
  ): Promise<void> => {
    const next = applyItem(base, item, travelerId);
    shareOutside(next, item.id);
    const before = agendaItems(base).find((row) => row.id === item.id);
    const after = agendaItems(next).find((row) => row.id === item.id);
    const moved =
      !!after &&
      (after.date !== before?.date || after.time !== before.time || after.endTime !== before.endTime);
    await keepChange(next, base, {
      name: before ? commitmentName(before) : item.title,
      afterShown,
      reveal: () => {
        if (!moved || tab !== "agenda") return;
        if (after.kind === "idea" && !after.parentId && !agenda.anytime) agenda.change({ anytime: true });
        jump(dayOf(after), after.id, after.kind === "idea" ? after.parentId : undefined);
      },
      reopen,
      saved: () => {
        if (after && (moved || attendanceNotice(after))) setResult(placement(after), moved);
      },
    });
  };
  const removeVisit = async (item: AgendaItem) => {
    const subject = "remove/" + item.id;
    forget(subject);
    try {
      await settle(deleteItem(trip, item.id), trip, {
        background: true,
        afterShown: () => panels.closeItem(item.id),
      });
    } catch (e) {
      report("remove " + commitmentName(item), e, () => removeVisit(item), subject);
    }
  };
  const keepMode = async (mode: SavedMode, remove: boolean, base: Trip): Promise<Trip> => {
    const saved = await persist(remove ? deleteMode(base, mode.id) : saveMode(base, mode), base);
    return {
      ...base,
      modes: [...base.modes.filter((m) => m.id !== mode.id), ...saved.modes.filter((m) => m.id === mode.id)],
    };
  };

  return { changeVisit, removeVisit, keepMode };
}
