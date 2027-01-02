import type { ItemId, Trip } from "@/lib/model";
import type { AfterSaving } from "./afterSaving";

type Added = {
  said: string;
  problem: string;
  shown: () => void;
  theirs: () => void;
  reopen: (id?: ItemId) => void;
};

export function addingTogether({
  commitEdit,
  report,
  setResult,
}: Pick<AfterSaving, "commitEdit" | "report" | "setResult">) {
  return async function addTogether(next: Trip, base: Trip, added: Added): Promise<void> {
    let adjusting: ItemId | undefined;
    try {
      const saved = await commitEdit(next, base, {
        background: true,
        adjust: ({ id }) => (adjusting = id),
        afterShown: added.shown,
        theirs: added.theirs,
      });
      if (saved) setResult(added.said, true);
      else if (saved === false) added.reopen(adjusting);
    } catch (e) {
      report(added.problem, e, () => addTogether(next, base, added));
    }
  };
}
export type AddTogether = ReturnType<typeof addingTogether>;
