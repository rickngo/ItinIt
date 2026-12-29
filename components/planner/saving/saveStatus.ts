export type SaveStatus = { problem: string; saving: boolean; words: string };

export function saveStatus(
  saving: boolean,
  problem: string | false | undefined,
  editing: boolean,
): SaveStatus {
  const shown = problem || "";
  return { problem: shown, saving, words: saving ? "Saving…" : shown || (editing ? "Editing" : "Saved") };
}
