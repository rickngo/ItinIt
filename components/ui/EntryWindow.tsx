"use client";

import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import type { useDetailsDraft } from "../library/activityDetails";
import { DetailWindow } from "./DetailLine";
import { clearMarks, markField } from "./markField";
import { message } from "./message";

export class FieldProblem extends Error {
  constructor(
    readonly field: string | undefined,
    message: string,
  ) {
    super(message);
  }
}

export function EntryWindow({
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
  shared?: ReturnType<typeof useDetailsDraft>;
  wrong?: { field?: string; error: string };
  close: () => void;
  keep: () => Promise<void> | void;
  children: ReactNode;
}) {
  const [error, setError] = useState(wrong?.error ?? "");
  const errorId = useId();
  const [opened] = useState(wrong);
  const start = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (opened) markField(start.current?.closest("form"), opened.field, errorId);
  }, [opened, errorId]);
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
        try {
          if (dirty || (prefilled && !leaving)) await keep();
          else close();
          shared?.commit(leaving);
        } catch (e) {
          setError(message(e, "Couldn’t save this. Try again."));
          if (e instanceof FieldProblem) markField(form, e.field, errorId);
        }
      }}
    >
      {opened && <div ref={start} hidden />}
      {children}
    </DetailWindow>
  );
}
