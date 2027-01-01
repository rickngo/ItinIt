import { useState } from "react";
import { attempt } from "../../ui/attempt";
import { isFinal } from "@/lib/cloud";
import type { Trip } from "@/lib/model";
import type { Retry, useNotices } from "../header/useNotices";
import type { TripSaves } from "./useTripSaves";

/** Saves a change from an open window: shows it at once, and opens the window again when it fails. */
export function useKeepChange({ commitEdit }: TripSaves, { report }: ReturnType<typeof useNotices>) {
  const [keeping, setKeeping] = useState(false);
  const keepChange = async (
    next: Trip,
    base: Trip,
    {
      name,
      afterShown,
      reveal,
      reopen,
      saved: finish,
    }: {
      name: string;
      afterShown?: () => void;
      reveal?: () => void;
      reopen?: () => void;
      saved?: () => void;
    },
  ): Promise<void> => {
    const progress: { seen: boolean; dropped: boolean } = { seen: false, dropped: false };
    setKeeping(true);
    const keep = async () => {
      const saved = await commitEdit(next, base, {
        background: true,
        afterShown: () => {
          progress.seen = true;
          afterShown?.();
          reveal?.();
        },
        theirs: () => {
          progress.dropped = true;
          afterShown?.();
        },
      });
      if (!saved && progress.seen && !progress.dropped) reopen?.();
      if (saved) finish?.();
    };
    const failed = (e: unknown) => {
      if (!progress.seen) throw e;
      if (isFinal(e)) reopen?.();
      const retry: Retry = () =>
        keepChange(next, base, { name, reveal, saved: finish }).catch((again: unknown) =>
          report("change " + name, again, retry),
        );
      report("change " + name, e, retry);
    };
    await attempt(keep, { failed, done: () => setKeeping(false) });
  };

  return { keeping, keepChange };
}
export type KeepChange = ReturnType<typeof useKeepChange>["keepChange"];
