import type { useActivityInterest } from "../../library/ActivityInterest";
import type { ActivityEdits } from "../../library/useActivityEdits";
import type { Selection } from "../../selection/selection";
import type { Overlay } from "../dialogs/overlay";
import type { useNotices } from "../header/useNotices";
import type { useVisitPanels } from "../panels/useVisitPanels";
import type { useRecovery } from "./Recovery";
import type { Saving } from "./useSaving";
import type { useWork } from "./useWork";

export type SaveStatus = { problem: string; saving: boolean; words: string };

function saveStatus(saving: boolean, problem: string | false | undefined, editing: boolean): SaveStatus {
  const shown = problem || "";
  return { problem: shown, saving, words: saving ? "Saving…" : shown || (editing ? "Editing" : "Saved") };
}

/** What the page and the open panel say about saving. */
export function plannerStatus({
  edits,
  group,
  interest,
  notices,
  overlay,
  panels,
  recovery,
  saving: { pending, online, failedEdit },
  work,
}: {
  edits: ActivityEdits;
  group: Selection;
  interest: ReturnType<typeof useActivityInterest>;
  notices: ReturnType<typeof useNotices>;
  overlay: Overlay | null;
  panels: ReturnType<typeof useVisitPanels>;
  recovery: ReturnType<typeof useRecovery>;
  saving: Saving["saving"];
  work: ReturnType<typeof useWork>;
}) {
  const sending = pending || interest.writing;
  const unsentEdit = edits.drafts.some((draft) => draft.error);
  const unsent =
    recovery.decision?.error ||
    group.review?.error ||
    unsentEdit ||
    panels.drafts.some((draft) => draft.failed) ||
    (overlay && failedEdit === overlay);
  const offline = !online && "Offline";
  const check = notices.error ? "Check trip status" : interest.error && "Check activity interest";
  return {
    page: saveStatus(sending, unsent ? "Not saved" : offline || check, work.editing),
    panel: saveStatus(
      sending,
      notices.failing || unsentEdit ? "Not saved" : offline,
      work.entered || !!edits.drafts.length,
    ),
  };
}
