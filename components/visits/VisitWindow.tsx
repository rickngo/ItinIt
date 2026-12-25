"use client";

import type { ReactNode } from "react";
import { DetailWindow } from "../ui/windows/DetailLine";
import type { VisitFormProps, VisitFormState } from "./useVisitForm";
import { addTo, splitInterval } from "./visitLabels";

export function VisitWindow({
  form,
  label,
  prefilled,
  place,
  close,
  children,
}: {
  form: VisitFormState;
  label: string;
  prefilled?: boolean;
  place?: VisitFormProps["onSave"];
  close: () => void;
  children: ReactNode;
}) {
  const { date, dirty, error, errorId, item, outsideSplit, period, restoreVisitTime, submit } = form;
  return (
    <DetailWindow
      label={label}
      dirty={dirty}
      close={close}
      action={place && addTo(date)}
      done={(fields, leaving) => {
        if (place && !leaving) return submit(fields, place);
        return dirty || (prefilled && !leaving) ? submit(fields) : close();
      }}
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
