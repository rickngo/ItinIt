"use client";

import { type ReactNode, useCallback, useId, useState } from "react";
import { flushSync } from "react-dom";
import type { useDetailsDraft } from "../../library/activityDetails";
import { DetailWindow } from "./DetailWindow";
import { clearMarks, markField } from "../fields/markField";
import { attempt } from "../attempt";
import { message } from "../message";

export class FieldProblem extends Error {
  constructor(
    readonly field: string | undefined,
    message: string,
  ) {
    super(message);
  }
}

export function EditWindow({
  label,
  dirty,
  prefilled,
  shared,
  wrong,
  close,
  keep,
  children,
}: {
  label: string;
  dirty: boolean;
  prefilled?: boolean;
  shared?: Pick<ReturnType<typeof useDetailsDraft>, "commit" | "dirty">;
  wrong?: { field?: string; error: string };
  close: () => void;
  keep: () => Promise<void> | void;
  children: ReactNode;
}) {
  const [error, setError] = useState(wrong?.error ?? "");
  const errorId = useId();
  const [opened] = useState(wrong);
  const mark = useCallback(
    (start: HTMLElement | null) => {
      if (start) markField(start.closest("form"), opened?.field, errorId);
    },
    [opened, errorId],
  );
  return (
    <DetailWindow
      label={label}
      dirty={dirty || !!shared?.dirty}
      error={error}
      errorId={errorId}
      close={close}
      done={async (form, leaving) => {
        clearMarks(form, errorId);
        setError("");
        const finish = async () => {
          if (dirty || (prefilled && !leaving)) await keep();
          else close();
          shared?.commit(leaving);
        };
        await attempt(finish, {
          failed: (e) => {
            flushSync(() => setError(message(e, "Couldn’t save this. Try again.")));
            if (e instanceof FieldProblem) markField(form, e.field, errorId);
          },
        });
      }}
    >
      {opened && <div ref={mark} hidden />}
      {children}
    </DetailWindow>
  );
}
