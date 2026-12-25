"use client";

import type { ReactNode } from "react";
import { DetailWindow } from "../ui/windows/DetailLine";
import type { VisitFormState } from "./useVisitForm";
import { splitInterval } from "./visitLabels";

export function VisitWindow({
  form,
  label,
  prefilled,
  close,
  children,
}: {
  form: VisitFormState;
  label: string;
  prefilled?: boolean;
  close: () => void;
  children: ReactNode;
}) {
  const { dirty, error, errorId, item, outsideSplit, period, restoreVisitTime, submit } = form;
  return (
    <DetailWindow
      label={label}
      dirty={dirty}
      close={close}
      done={(fields, leaving) => (dirty || (prefilled && !leaving) ? submit(fields) : close())}
      errorId={errorId}
      error={
        outsideSplit && period && item.pathId ? (
          <>
            Keep this visit within the separate plan on {splitInterval(period.time)}.{" "}
            <button type="button" className="activity-link" onClick={restoreVisitTime}>
              Restore original time
            </button>
          </>
        ) : (
          error
        )
      }
    >
      {children}
    </DetailWindow>
  );
}
